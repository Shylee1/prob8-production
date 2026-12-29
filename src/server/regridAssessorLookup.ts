import { createHash } from 'node:crypto';
import { isPostgresConfigured, queryPg } from './postgresPool.ts';
import {
  extractParcelIdentifier,
  extractParcelOwnerName,
  isActiveProbateStatus,
  loadActiveProbateOwnerIndex,
  normalizeOwnerNameForMatch,
  normalizeCountyNameForMatch,
  persistAssessorMatch,
  sanitizePublicRecord,
  type CollectionResult,
} from './nationwideSourceDiscovery.ts';

const API_HOST = 'app.regrid.com';
const API_URL = 'https://app.regrid.com/api/v2/parcels/owner';
const USER_AGENT = 'Prob8 Public Records Research/1.0 (+https://prob8.app/data-methodology)';
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let verseCache: { expiresAt: number; features: any[] } | null = null;

export function formatRegridOwnerQuery(value: string): string {
  const clean = value.trim()
    .replace(/^(?:IN RE\s+)?ESTATE OF[:\s]*/i, '')
    .replace(/\b(?:ESTATE|DECEASED)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.includes(',')) return clean;
  const parts = clean.split(' ').filter(Boolean);
  if (parts.length < 2) throw new Error('Regrid owner lookup requires a first and last name.');
  return parts.length === 2
    ? parts[1] + ', ' + parts[0]
    : parts[parts.length - 1] + ', ' + parts.slice(0, -1).join(' ');
}

export function buildRegridOwnerLookupUrl(
  apiUrl: string,
  ownerName: string,
  countyPath: string,
  limit = 25
): string {
  if (!/^\/us\/[a-z]{2}\/[a-z0-9-]+$/i.test(countyPath)) {
    throw new Error('Regrid county path must identify one US state and county.');
  }
  const url = new URL(apiUrl);
  if (url.protocol !== 'https:' || url.hostname !== API_HOST || url.pathname !== '/api/v2/parcels/owner') {
    throw new Error('Regrid lookup requires the documented parcel owner endpoint.');
  }
  if (ownerName.trim().length < 4) throw new Error('Regrid owner lookup requires at least four characters.');
  url.searchParams.set('owner', ownerName);
  url.searchParams.set('path', countyPath);
  url.searchParams.set('limit', String(Math.min(25, Math.max(1, Math.trunc(limit)))));
  url.searchParams.set('return_geometry', 'false');
  return url.toString();
}

export function normalizeRegridParcelFeature(
  feature: any,
  countyMetadata?: RegridCountyMetadata,
  now = new Date()
): Record<string, unknown> | null {
  const properties = feature?.properties;
  if (!properties || typeof properties !== 'object') return null;
  const fields = properties.fields && typeof properties.fields === 'object' ? properties.fields : properties;
  const record: Record<string, unknown> = { ...fields };
  if (typeof fields.address === 'string' && fields.address.trim()) record.property_address = fields.address;
  if (fields.parcelnumb != null && fields.parcel_id == null) record.parcel_id = String(fields.parcelnumb);
  if (properties.ll_uuid != null) record.ll_uuid = properties.ll_uuid;
  else if (fields.ll_uuid != null) record.ll_uuid = fields.ll_uuid;

  // Preserve assessor owner mailing fields: they are part of the public parcel record
  // and useful for property-owner outreach. Probate-party addresses remain filtered.
  const sourceRefresh = String(fields.ll_last_refresh || fields.last_refresh || countyMetadata?.lastRefresh || '').trim();
  const assessorDataDate = String(fields.assessor_data_date || countyMetadata?.assessorDataDate || '').trim() || null;
  const regridRecordUpdatedAt = String(fields.ll_updated_at || '').trim() || null;
  if (sourceRefresh) record.ll_last_refresh = sourceRefresh;
  const ageBasisDate = assessorDataDate || sourceRefresh;
  if (ageBasisDate) {
    const refreshMs = Date.parse(ageBasisDate);
    const ageDays = Number.isFinite(refreshMs)
      ? Math.max(0, Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - refreshMs) / 86_400_000))
      : null;
    record.prob8_source_freshness = {
      source: 'Regrid county-source lineage',
      county_last_refresh: countyMetadata?.lastRefresh || sourceRefresh || null,
      parcel_last_refresh: fields.ll_last_refresh || null,
      assessor_data_date: assessorDataDate,
      regrid_record_updated_at: regridRecordUpdatedAt,
      age_basis: assessorDataDate ? 'assessor_data_date' : 'last_refresh_fallback',
      age_days: ageDays,
      status: ageDays === null ? 'unknown' : ageDays > 365 ? 'stale' : ageDays > 180 ? 'aging' : 'recent',
    };
  }
  if (countyMetadata?.geoid) record.prob8_county_geoid = countyMetadata.geoid;
  if (assessorDataDate) record.prob8_assessor_data_date = assessorDataDate;
  if (regridRecordUpdatedAt) record.ll_updated_at = regridRecordUpdatedAt;
  return sanitizePublicRecord(record, { preserveAssessorOwnerMailing: true });
}

async function fetchRegridOwnerRecords(url: string, token: string): Promise<any> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== API_HOST || !parsed.pathname.startsWith('/api/v2/')) {
    throw new Error('Blocked invalid Regrid API URL.');
  }
  // Regrid's documented API contract requires the token query parameter.
  parsed.searchParams.set('token', token);
  const response = await fetch(parsed.toString(), {
    headers: {
      Accept: 'application/geo+json, application/json',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(25_000),
    redirect: 'error',
  });
  if ([401, 403, 429, 503].includes(response.status)) {
    throw new Error('SOURCE_PAUSE:' + response.status + ':' + (response.headers.get('retry-after') || '') + ':Regrid API');
  }
  if (!response.ok) throw new Error('Regrid API returned HTTP ' + response.status);
  const payload = await response.json();
  if (payload?.error) throw new Error('Regrid API error: ' + String(payload.error.message || payload.error));
  return payload;
}


export interface RegridCountyMetadata {
  path: string;
  lastRefresh: string | null;
  assessorDataDate: string | null;
  geoid: string | null;
}

export function findRegridCountyMetadata(
  features: any[],
  stateCode: string,
  countyName: string
): RegridCountyMetadata {
  const normalize = (value: unknown) => {
    const clean = String(value || '').trim().toLowerCase();
    return clean.endsWith(' county') ? clean.slice(0, -7) : clean;
  };
  const matches = features.filter(feature => {
    const properties = feature?.properties || feature || {};
    const state = String(properties.state || properties.state2 || properties.admin1 || '').toUpperCase();
    const county = properties.county || properties.admin2 || '';
    const city = properties.city || properties.admin3 || '';
    return state === stateCode.toUpperCase() && normalize(county) === normalize(countyName) && !String(city || '').trim();
  });
  if (matches.length !== 1) {
    throw new Error('Regrid Verse did not return one unambiguous county path for ' + stateCode + ' / ' + countyName + '.');
  }
  const properties = matches[0]?.properties || matches[0];
  const path = String(properties.path || properties.canonical_path || '');
  const pathParts = path.split('/');
  if (pathParts.length !== 4 || pathParts[1] !== 'us' ||
      !/^[a-z]{2}$/i.test(pathParts[2]) || !/^[a-z0-9-]+$/i.test(pathParts[3])) {
    throw new Error('Regrid Verse returned an invalid county path.');
  }
  return {
    path,
    lastRefresh: properties.last_refresh ? String(properties.last_refresh) : null,
    assessorDataDate: properties.assessor_data_date ? String(properties.assessor_data_date) : null,
    geoid: properties.geoid ? String(properties.geoid) : null,
  };
}

export function findRegridCountyPath(features: any[], stateCode: string, countyName: string): string {
  return findRegridCountyMetadata(features, stateCode, countyName).path;
}


async function getRegridVerseFeatures(token: string): Promise<any[]> {
  if (verseCache && verseCache.expiresAt > Date.now()) return verseCache.features;
  const payload = await fetchRegridOwnerRecords('https://app.regrid.com/api/v2/verse?return_geometry=false', token);
  const features = Array.isArray(payload.verse?.features) ? payload.verse.features
    : Array.isArray(payload.features) ? payload.features
    : Array.isArray(payload.verse) ? payload.verse : null;
  if (!features) throw new Error('Regrid Verse returned no county metadata feature array.');
  verseCache = { expiresAt: Date.now() + 6 * 60 * 60 * 1000, features };
  return features;
}

async function resolveRegridCountyMetadata(token: string, stateCode: string, countyName: string): Promise<RegridCountyMetadata> {
  return findRegridCountyMetadata(await getRegridVerseFeatures(token), stateCode, countyName);
}

/**
 * Uses Regrid's licensed national parcel API for one selected active probate candidate.
 * The API prefix-searches owner names; Prob8 rejects every result that is not an exact
 * normalized owner match. The source must have an approved national scope and explicit
 * commercial API permission before this worker can run. County paths are resolved from Verse.
 */
export async function lookupProbateCandidateOnRegridAssessor(
  sourceId: string,
  candidateId: string
): Promise<CollectionResult> {
  if (!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const token = process.env.REGRID_API_TOKEN?.trim();
  if (!token) throw new Error('REGRID_API_TOKEN is required for the Regrid parcel API.');

  const sourceResult = await queryPg('SELECT * FROM public.data_sources WHERE id=$1', [sourceId]);
  if (!sourceResult) throw new Error('Database query did not return a source row.');
  const source: any = sourceResult.rows[0];
  if (!source || source.provider !== 'other' || source.adapter_key !== 'regrid_api' || source.source_kind !== 'assessor_parcel') {
    throw new Error('Targeted lookup requires a registered Regrid assessor source.');
  }
  if (source.authorization_status !== 'approved_contract') {
    throw new Error('Regrid API access requires an approved commercial agreement.');
  }
  if (source.paused_reason) throw new Error('Regrid source is paused pending operator review: ' + String(source.paused_reason));
  const metadata = source.source_metadata?.targeted_lookup;
  if (
    !metadata ||
    metadata.enabled !== true ||
    metadata.reviewed !== true ||
    metadata.automation_permitted !== true ||
    !String(metadata.permission_evidence || '').startsWith('https://')
  ) {
    throw new Error('Regrid lookup requires reviewed API permission evidence and an enabled national source configuration.');
  }

  const candidateResult = await queryPg(
    'SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1',
    [candidateId]
  );
  if (!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate: any = candidateResult.rows[0];
  if (!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status || ''))) {
    throw new Error('Regrid lookup requires an active probate candidate with a decedent name.');
  }
  if (source.jurisdiction_state && String(source.jurisdiction_state).toUpperCase() !== String(candidate.state_code).toUpperCase()) {
    throw new Error('Regrid source does not cover the candidate state.');
  }
  if (source.jurisdiction_county &&
      normalizeCountyNameForMatch(String(source.jurisdiction_county)) !== normalizeCountyNameForMatch(String(candidate.county_name))) {
    throw new Error('Regrid source does not cover the candidate county.');
  }
  const countyMetadata: RegridCountyMetadata = metadata.county_path
    ? {
        path: String(metadata.county_path),
        lastRefresh: metadata.county_last_refresh ? String(metadata.county_last_refresh) : null,
        assessorDataDate: metadata.assessor_data_date ? String(metadata.assessor_data_date) : null,
        geoid: metadata.county_geoid ? String(metadata.county_geoid) : null,
      }
    : await resolveRegridCountyMetadata(token, String(candidate.state_code), String(candidate.county_name));
  const countyPath = countyMetadata.path;
  if (!/^\/us\/[a-z]{2}\/[a-z0-9-]+$/i.test(countyPath) ||
      countyPath.split('/')[2].toUpperCase() !== String(candidate.state_code).toUpperCase()) {
    throw new Error('Regrid Verse county path does not match the candidate jurisdiction.');
  }
  const candidateSource = { ...source, jurisdiction_state: candidate.state_code, jurisdiction_county: candidate.county_name };
  const ownerQuery = formatRegridOwnerQuery(String(candidate.decedent_name));
  const queryHash = digest({
    sourceId,
    candidateId,
    ownerName: normalizeOwnerNameForMatch(String(candidate.decedent_name)),
    countyPath,
  });
  // Regrid permits parcel-response caching for up to 30 days. Reuse the audited
  // result instead of paying again for an identical candidate lookup in that window.
  const cachedRun = await queryPg(
    "SELECT id FROM public.source_targeted_lookup_runs WHERE source_id=$1 AND candidate_id=$2 " +
    "AND query_sha256=$3 AND status='completed' AND started_at >= now() - interval '24 hours' " +
    "ORDER BY started_at DESC LIMIT 1",
    [sourceId, candidateId, queryHash]
  );
  if (cachedRun?.rows.length) {
    return { pages: 0, received: 0, inserted: 0, updated: 0, unchanged: 0, rejected: 0, cached: true };
  }
  const audit = await queryPg(
    "INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status) " +
    "VALUES($1,$2,$3,'running') RETURNING id",
    [sourceId, candidateId, queryHash]
  );
  if (!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId = audit.rows[0].id;

  let received = 0;
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  let rejected = 0;
  try {
    const interval = Math.min(60_000, Math.max(5_000, Number(metadata.internal_min_interval_ms) || 10_000));
    // Reserve a source-wide slot atomically so parallel candidate lookups cannot
    // multiply the configured rate. The source row is the shared scheduler.
    const slot = await queryPg(
      "UPDATE public.data_sources SET next_eligible_at = " +
      "GREATEST(COALESCE(next_eligible_at, now()), now()) + ($2::integer * interval '1 millisecond') " +
      "WHERE id=$1 RETURNING GREATEST(0, CEIL(EXTRACT(EPOCH FROM (next_eligible_at-now()))*1000))::integer AS wait_ms",
      [sourceId, interval]
    );
    if (!slot) throw new Error('Could not reserve the Regrid API request slot.');
    await wait(Math.max(interval, Number(slot.rows[0]?.wait_ms) || interval));
    const url = buildRegridOwnerLookupUrl(
      String(source.api_url || API_URL),
      ownerQuery,
      countyPath,
      Number(metadata.max_results) || 25
    );
    const payload = await fetchRegridOwnerRecords(url, token);
    const features = Array.isArray(payload.features) ? payload.features
      : Array.isArray(payload.parcels?.features) ? payload.parcels.features
      : Array.isArray(payload.parcels) ? payload.parcels
      : Array.isArray(payload) ? payload : null;
    if (!Array.isArray(features)) throw new Error('Regrid owner lookup returned no parcel feature array.');
    received = features.length;

    const ownerIndex = await loadActiveProbateOwnerIndex(candidateSource);
    for (const feature of features) {
      const safeRow = normalizeRegridParcelFeature(feature, countyMetadata);
      if (!safeRow) {
        rejected++;
        continue;
      }
      if (normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow)) !== normalizeOwnerNameForMatch(String(candidate.decedent_name))) {
        rejected++;
        continue;
      }
      const externalId = String(
        safeRow.ll_uuid ||
        extractParcelIdentifier(safeRow) ||
        safeRow.regrid_id ||
        feature.id ||
        ''
      );
      if (!externalId) {
        rejected++;
        continue;
      }

      const hash = digest(safeRow);
      const prior = await queryPg(
        'SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',
        [sourceId, externalId]
      );
      if (!prior) throw new Error('Database query did not return observation state.');
      const sourceRecordDate = String(safeRow.prob8_assessor_data_date || safeRow.ll_last_refresh || '').trim();
      const sourceRefreshDate = String(safeRow.ll_last_refresh || '').trim();
      const sourceRecordMs = sourceRecordDate ? Date.parse(sourceRecordDate) : NaN;
      const sourceRefreshMs = sourceRefreshDate ? Date.parse(sourceRefreshDate) : NaN;
      const sourceRecordUpdatedAt = Number.isFinite(sourceRecordMs) ? new Date(sourceRecordMs).toISOString() : null;
      const sourceRefreshedAt = Number.isFinite(sourceRefreshMs) ? new Date(sourceRefreshMs).toISOString() : null;
      await queryPg(
        "INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256,source_record_updated_at,source_refreshed_at) " +
        "VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8::timestamptz,$9::timestamptz) " +
        "ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload," +
        "payload_sha256=EXCLUDED.payload_sha256," +
        "source_record_updated_at=COALESCE(EXCLUDED.source_record_updated_at,source_observations.source_record_updated_at)," +
        "source_refreshed_at=COALESCE(EXCLUDED.source_refreshed_at,source_observations.source_refreshed_at)," +
        "last_seen_at=now(),is_current=true",
        [
          sourceId,
          externalId,
          source.source_kind,
          candidate.state_code,
          candidate.county_name,
          JSON.stringify(safeRow),
          hash,
          sourceRecordUpdatedAt,
          sourceRefreshedAt,
        ]
      );
      if (prior.rowCount === 0) inserted++;
      else if (prior.rows[0].payload_sha256 === hash) unchanged++;
      else updated++;
      await persistAssessorMatch(candidateSource, safeRow, externalId, ownerIndex);
    }

    await queryPg(
      "UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed'," +
      "records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1",
      [runId, received, inserted, updated, unchanged, rejected]
    );
    await queryPg(
      "UPDATE public.data_sources SET last_checked_at=now(),last_success_at=now(),consecutive_failures=0 WHERE id=$1",
      [sourceId]
    );
    return { pages: 1, received, inserted, updated, unchanged, rejected };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const paused = message.startsWith('SOURCE_PAUSE:');
    if (paused) {
      await queryPg(
        "UPDATE public.data_sources SET paused_reason=$2,next_eligible_at=NULL WHERE id=$1",
        [sourceId, message.slice(0, 500)]
      );
    }
    await queryPg(
      "UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status=$8," +
      "records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1",
      [runId, received, inserted, updated, unchanged, rejected, message, paused ? 'paused' : 'failed']
    );
    throw error;
  }
}
