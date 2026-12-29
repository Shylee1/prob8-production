import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { isPostgresConfigured, queryPg } from './postgresPool.ts';
import {
  isActiveProbateStatus,
  persistProbateEvent,
  sanitizePublicRecord,
  type CollectionResult,
} from './nationwideSourceDiscovery.ts';

const MAX_IMPORT_BYTES = 250 * 1024 * 1024;
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export interface LicensedProbateFieldMap {
  state: string;
  county: string;
  case_number: string;
  decedent_name: string;
  case_status: string;
  filing_date?: string;
  source_updated_at?: string;
  source_refreshed_at?: string;
  property_address?: string;
  parcel_id?: string;
  source_url?: string;
  external_id?: string;
}

export function parseLicensedProbateCsv(text: string): Record<string, unknown>[] {
  const input = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[index + 1] === '\n') index++;
      row.push(cell);
      if (row.some(value => value.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error('Licensed probate CSV contains an unterminated quoted field.');
  row.push(cell);
  if (row.some(value => value.trim() !== '')) rows.push(row);
  if (rows.length < 2) throw new Error('Licensed probate CSV must include a header and at least one data row.');

  const headers = rows[0].map(value => value.trim());
  if (headers.some(value => !value)) throw new Error('Licensed probate CSV contains a blank column name.');
  const normalizedHeaders = headers.map(value => value.toLowerCase());
  if (new Set(normalizedHeaders).size !== normalizedHeaders.length) {
    throw new Error('Licensed probate CSV contains duplicate column names.');
  }
  return rows.slice(1).map(values => {
    const record: Record<string, unknown> = {};
    headers.forEach((header, index) => { record[header] = values[index] ?? ''; });
    return record;
  });
}

function normalizeSourceTimestamp(value: string): string {
  if (!value) return '';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
}

export function normalizeLicensedProbateRecord(
  raw: Record<string, unknown>,
  mapping: LicensedProbateFieldMap
): Record<string, string> {
  const safe = sanitizePublicRecord(raw);
  const get = (field: keyof LicensedProbateFieldMap): string => {
    const name = String(mapping[field] || '').trim();
    if (!name) return '';
    const key = Object.keys(safe).find(candidate => candidate.toLowerCase() === name.toLowerCase());
    const value = key ? safe[key] : '';
    return value == null ? '' : String(value).trim();
  };
  const normalized: Record<string, string> = {
    state: get('state').toUpperCase(),
    county: get('county'),
    case_number: get('case_number'),
    decedent_name: get('decedent_name'),
    case_status: get('case_status'),
    filing_date: get('filing_date'),
    source_updated_at: normalizeSourceTimestamp(get('source_updated_at')),
    source_refreshed_at: normalizeSourceTimestamp(get('source_refreshed_at')),
    property_address: get('property_address'),
    parcel_id: get('parcel_id'),
    source_url: get('source_url'),
    external_id: get('external_id'),
  };
  if (!/^[A-Z]{2}$/.test(normalized.state)) throw new Error('Licensed probate record has an invalid state code.');
  if (!normalized.county || !normalized.case_number || !normalized.decedent_name || !normalized.case_status) {
    throw new Error('Licensed probate record is missing county, case number, decedent name, or case status.');
  }
  if (normalized.source_url && !/^https:\/\//i.test(normalized.source_url)) normalized.source_url = '';
  return normalized;
}

function parseJsonLines(text: string): Record<string, unknown>[] {
  return text.split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
    let value: unknown;
    try { value = JSON.parse(line); } catch { throw new Error('Invalid JSONL record on line ' + (index + 1) + '.'); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('JSONL line ' + (index + 1) + ' must contain an object.');
    }
    return value as Record<string, unknown>;
  });
}

export async function importLicensedProbateFile(
  sourceId: string,
  filePath: string,
  format: 'csv' | 'jsonl' = filePath.toLowerCase().endsWith('.jsonl') ? 'jsonl' : 'csv'
): Promise<CollectionResult> {
  if (!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult = await queryPg('SELECT * FROM public.data_sources WHERE id=$1', [sourceId]);
  if (!sourceResult) throw new Error('Database query did not return a source row.');
  const source: any = sourceResult.rows[0];
  if (!source || source.adapter_key !== 'licensed_probate_csv' ||
      !['probate_docket', 'estate_notice'].includes(String(source.source_kind))) {
    throw new Error('Import requires a registered licensed probate feed source.');
  }
  if (source.authorization_status !== 'approved_contract') {
    throw new Error('Licensed probate import requires an approved data agreement.');
  }
  const mapping = source.source_metadata?.feed_mapping;
  if (!mapping || mapping.enabled !== true || mapping.reviewed !== true ||
      mapping.automation_permitted !== true || !String(mapping.permission_evidence || '').startsWith('https://')) {
    throw new Error('Licensed probate import requires a reviewed field map and explicit feed permission.');
  }
  const required = ['state', 'county', 'case_number', 'decedent_name', 'case_status'];
  if (required.some(key => !String(mapping[key] || '').trim())) {
    throw new Error('Licensed probate feed mapping is missing a required field.');
  }

  const fileStat = await stat(filePath);
  if (!fileStat.isFile() || fileStat.size <= 0 || fileStat.size > MAX_IMPORT_BYTES) {
    throw new Error('Licensed probate import file must be a non-empty file no larger than 250 MB.');
  }
  const content = await readFile(filePath, 'utf8');
  const fileHash = createHash('sha256').update(content).digest('hex');
  const rawRecords = format === 'jsonl' ? parseJsonLines(content) : parseLicensedProbateCsv(content);
  const maxRecords = Math.min(250_000, Math.max(1, Number(mapping.max_records_per_run) || 250_000));
  if (rawRecords.length > maxRecords) {
    throw new Error('Licensed probate import exceeds the reviewed max_records_per_run limit.');
  }

  const runMode = source.last_success_at ? 'incremental' : 'initial';
  const run = await queryPg(
    "INSERT INTO public.source_ingestion_runs(source_id,run_mode,metrics) VALUES($1,$2,$3::jsonb) RETURNING id",
    [sourceId, runMode, JSON.stringify({ feedType: 'licensed_probate_file', fileHash, format, received: rawRecords.length })]
  );
  if (!run) throw new Error('Could not create licensed probate ingestion audit record.');
  const runId = run.rows[0].id;
  let inserted = 0, updated = 0, unchanged = 0, rejected = 0, active = 0;
  try {
    for (const raw of rawRecords) {
      let normalized: Record<string, string>;
      try {
        normalized = normalizeLicensedProbateRecord(raw, mapping as LicensedProbateFieldMap);
      } catch {
        rejected++;
        continue;
      }
      if (!isActiveProbateStatus(normalized.case_status)) {
        rejected++;
        continue;
      }
      active++;
      const externalId = normalized.external_id ||
        digest([normalized.state, normalized.county.toLowerCase(), normalized.case_number.toLowerCase()]);
      const payload = {
        state: normalized.state,
        county: normalized.county,
        case_number: normalized.case_number,
        decedent_name: normalized.decedent_name,
        case_status: normalized.case_status,
        filing_date: normalized.filing_date,
        property_address: normalized.property_address,
        parcel_id: normalized.parcel_id,
        source_url: normalized.source_url,
      };
      const hash = digest(payload);
      const prior = await queryPg(
        'SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',
        [sourceId, externalId]
      );
      if (!prior) throw new Error('Database query did not return source observation state.');
      await queryPg(
        "INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256,source_record_updated_at,source_refreshed_at) " +
        "VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8::timestamptz,$9::timestamptz) " +
        "ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload," +
        "payload_sha256=EXCLUDED.payload_sha256," +
        "source_record_updated_at=COALESCE(EXCLUDED.source_record_updated_at,source_observations.source_record_updated_at)," +
        "source_refreshed_at=COALESCE(EXCLUDED.source_refreshed_at,source_observations.source_refreshed_at)," +
        "last_seen_at=now(),is_current=true",
        [sourceId, externalId, source.source_kind, normalized.state, normalized.county, JSON.stringify(payload), hash, normalized.source_updated_at || null, normalized.source_refreshed_at || null]
      );
      if (prior.rowCount === 0) inserted++;
      else if (prior.rows[0].payload_sha256 === hash) unchanged++;
      else updated++;
      await persistProbateEvent(source, payload, externalId);
    }

    await queryPg(
      "UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed'," +
      "records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6," +
      "metrics=metrics || $7::jsonb WHERE id=$1",
      [runId, rawRecords.length, inserted, updated, unchanged, rejected, JSON.stringify({ activeCases: active, fileHash })]
    );
    await queryPg(
      'UPDATE public.data_sources SET last_checked_at=now(),last_success_at=now(),last_cursor=$2,consecutive_failures=0 WHERE id=$1',
      [sourceId, fileHash]
    );
    return { pages: 1, received: rawRecords.length, inserted, updated, unchanged, rejected };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await queryPg(
      "UPDATE public.source_ingestion_runs SET completed_at=now(),status='failed',records_received=$2," +
      "records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1",
      [runId, rawRecords.length, inserted, updated, unchanged, rejected, message]
    );
    throw error;
  }
}
