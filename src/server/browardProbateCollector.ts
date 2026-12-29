import { createHash } from 'node:crypto';
import { queryPg } from './postgresPool.ts';

const API_ROOT = 'https://api.browardclerk.org/api';
const PAGE_SIZE = 200;
const MAX_PAGES_PER_QUERY = 1000;
const REQUEST_DELAY_MS = 5_000;
const REQUEST_TIMEOUT_MS = 30_000;

type ApiRecord = Record<string, unknown>;
type DateWindow = { from: string; to: string };

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || dateOnly(date) !== value) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  return date;
}

export function buildBrowardDateWindows(start: string, end: string): DateWindow[] {
  let cursor = parseDate(start);
  const finish = parseDate(end);
  if (cursor > finish) return [];
  const windows: DateWindow[] = [];
  while (cursor <= finish) {
    const windowEnd = new Date(Math.min(cursor.getTime() + 30 * 86_400_000, finish.getTime()));
    windows.push({ from: dateOnly(cursor), to: dateOnly(windowEnd) });
    cursor = new Date(windowEnd.getTime() + 86_400_000);
  }
  return windows;
}

export function buildBrowardSearchUrl(
  method: 'search_cases_filed' | 'search_disposition',
  window: DateWindow,
  page: number,
  authKey: string,
  mode: 'initial' | 'incremental'
): string {
  const url = new URL(`${API_ROOT}/${method}.json`);
  url.searchParams.set('court_type_code', 'PR');
  url.searchParams.set('page_number', String(page));
  url.searchParams.set('auth_key', authKey);
  url.searchParams.set('date', `${window.from},${window.to}`);
  if (method === 'search_cases_filed') {
    url.searchParams.set('date_to_use', mode === 'initial' ? 'filed' : 'created');
    url.searchParams.set('case_type_code', 'All');
    // Initial/created-date scans should only collect cases still open with the Clerk.
    // Disposition-date scans remain unfiltered so closures and status changes are ingested.
    url.searchParams.set('case_disposition_code', 'open');
  } else {
    url.searchParams.set('disposition_code', 'All');
  }
  return url.toString();
}

export function buildBrowardCaseDetailUrl(uri: string, authKey: string): string {
  const path = uri.startsWith('/') ? uri : `/${uri}`;
  if (!/^\/case\/[A-Za-z0-9-]+\/(?:case|events|events_and_documents|hearings)$/i.test(path)) {
    throw new Error('Broward case-detail URI is outside the documented case resources.');
  }
  const url = new URL(`${API_ROOT}${path}.json`);
  url.searchParams.set('auth_key', authKey);
  return url.toString();
}

async function fetchCaseResource(uri: string, authKey: string): Promise<ApiRecord> {
  const response = await fetch(buildBrowardCaseDetailUrl(uri, authKey), {
    method: 'GET',
    headers: { Accept: 'application/json', 'User-Agent': 'Prob8-Authorized-Court-Data/1.0' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: 'error',
  });
  if (!response.ok) {
    if ([429, 503].includes(response.status)) await sleep(retryAfterMs(response.headers.get('retry-after')));
    throw new Error(`Broward case-detail API returned HTTP ${response.status}; the source run was stopped.`);
  }
  const payload = await response.json() as unknown;
  const record = Array.isArray(payload) ? payload[0] : payload;
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error('Broward case-detail API returned an unexpected response shape; source run stopped.');
  }
  return record as ApiRecord;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(value: string | null): number {
  if (!value) return 60_000;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 15 * 60_000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.min(Math.max(0, date - Date.now()), 15 * 60_000) : 60_000;
}

async function fetchPage(url: string): Promise<ApiRecord[]> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json', 'User-Agent': 'Prob8-Authorized-Court-Data/1.0' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: 'error',
  });
  if (!response.ok) {
    if ([429, 503].includes(response.status)) {
      await sleep(retryAfterMs(response.headers.get('retry-after')));
    }
    throw new Error(`Broward Clerk API returned HTTP ${response.status}; the source run was stopped.`);
  }
  const payload = await response.json() as unknown;
  if (!Array.isArray(payload)) {
    throw new Error('Broward Clerk API returned an unexpected response shape; source run stopped.');
  }
  return payload.filter((row): row is ApiRecord => Boolean(row && typeof row === 'object'));
}

// Persist only fields needed for case identity and docket state. Clerk party contact
// details are not property situs data and must not be copied into raw observations.
const SENSITIVE_FIELD = /(?:^|_)(?:date_of_birth|dob|ssn|social_security_number|email|phone|telephone|mobile)(?:$|_)/i;
const PERSONAL_ADDRESS_FIELD = /^(?:party|decedent|heir|executor|administrator|attorney|personal_representative|mailing)_address$/i;

export function isActiveBrowardCaseStatus(status: string): boolean {
  const value=status.trim().toLowerCase();
  if(!value || /closed|disposed|dismissed|withdrawn|terminated|finalized|inactive|cancelled|canceled|denied/.test(value)) return false;
  return /open|active|pending|filed|undisposed|in progress|awaiting/.test(value);
}

function firstFieldValue(record: ApiRecord, pattern: RegExp): string {
  for (const [key, value] of Object.entries(record)) {
    if (pattern.test(key) && value != null && String(value).trim()) return String(value).trim();
  }
  return '';
}

export function sanitizeBrowardRecord(record: ApiRecord): ApiRecord {
  const clean: ApiRecord = {};
  for (const [key, value] of Object.entries(record)) {
    if (SENSITIVE_FIELD.test(key) || PERSONAL_ADDRESS_FIELD.test(key)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeBrowardRecord(value as ApiRecord);
    } else if (Array.isArray(value)) {
      clean[key] = value.map((item) => item && typeof item === 'object' && !Array.isArray(item)
        ? sanitizeBrowardRecord(item as ApiRecord) : item);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function textValue(row: ApiRecord, key: string): string {
  const value = row[key];
  return value == null ? '' : String(value).trim();
}

function parseClerkDate(value: string): string | null {
  if (!value) return null;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return value;
  const us = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (us) return `${us[3]}-${us[1]}-${us[2]}`;
  return null;
}

function subjectName(row: ApiRecord): string {
  const direct = textValue(row, 'Party_Type').toLowerCase() === 'decedent'
    ? [textValue(row, 'Party_Last_Name'), textValue(row, 'Party_First_Name'), textValue(row, 'Party_Middle_Name')].filter(Boolean).join(', ')
    : '';
  if (direct) return direct;
  const caption = textValue(row, 'Caption');
  const estate = caption.match(/in\s+re\s+estate\s+of\s*:\s*(.+)$/i);
  return estate?.[1]?.trim() || caption;
}

async function persistRecord(sourceId: string, record: ApiRecord): Promise<boolean> {
  const caseNumber = textValue(record, 'Case_Number');
  if (!caseNumber) return false;
  const partyType = textValue(record, 'Party_Type_Code') || 'CASE';
  const partyName = [textValue(record, 'Party_Last_Name'), textValue(record, 'Party_First_Name')].join('|');
  const externalId = `${caseNumber}:${partyType}:${partyName}`.toLowerCase();
  const safeRecord = sanitizeBrowardRecord(record);
  const hash = createHash('sha256').update(JSON.stringify(safeRecord)).digest('hex');
  const observation = await queryPg<{ inserted: boolean }>(
    `INSERT INTO public.source_observations
      (source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
     VALUES($1,$2,'probate_docket','FL','Broward',$3::jsonb,$4)
     ON CONFLICT(source_id,external_record_id) DO UPDATE SET
       payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,
       last_seen_at=now(),is_current=true
     RETURNING (xmax=0) AS inserted`,
    [sourceId, externalId, JSON.stringify(safeRecord), hash]
  );
  if (!observation) throw new Error('Database did not confirm Broward source observation persistence.');

  const filedDate = parseClerkDate(textValue(record, 'Filed_Date'));
  const dispositionDate = parseClerkDate(textValue(record, 'Case_Disposition_Date'));
  const status = textValue(record, 'Case_Disposition_Status') || textValue(record, 'Case_Disposition_Code') || 'open';
  const subject = subjectName(record);
  const eventDate = dispositionDate || filedDate;
  const propertyAddress = firstFieldValue(safeRecord, /^(?:property_address|situs_address|real_property_address|subject_property_address)$/i);
  const parcelApn = firstFieldValue(safeRecord, /^(?:apn|parcel_id|parcel_number|parcel_no|folio)$/i);
  await queryPg(
    `INSERT INTO public.probate_case_events
      (source_id,external_case_id,state_code,county_name,case_number,event_type,event_date,subject_name,property_address,parcel_apn,source_url,raw_payload)
     VALUES($1,$2,'FL','Broward',$3,$4,NULLIF($5,'')::date,NULLIF($6,''),NULLIF($7,''),NULLIF($8,''),$9,$10::jsonb)
     ON CONFLICT(source_id,external_case_id,event_type,event_date) DO UPDATE SET
       subject_name=COALESCE(NULLIF(EXCLUDED.subject_name,''),public.probate_case_events.subject_name),
       property_address=COALESCE(NULLIF(EXCLUDED.property_address,''),public.probate_case_events.property_address),
       parcel_apn=COALESCE(NULLIF(EXCLUDED.parcel_apn,''),public.probate_case_events.parcel_apn),
       raw_payload=EXCLUDED.raw_payload,observed_at=now()`,
    [sourceId, caseNumber, caseNumber, status, eventDate || '', subject, propertyAddress, parcelApn, 'https://www.browardclerk.org/', JSON.stringify(safeRecord)]
  );
  // A court case is not itself a property. Do not create a property candidate
  // unless the source record explicitly supplies a situs/property address or parcel ID.
  if ((propertyAddress || parcelApn) && isActiveBrowardCaseStatus(status)) {
    await queryPg(
      `INSERT INTO public.probate_property_candidates
        (candidate_id,state_code,county_name,case_number,decedent_name,filing_date,property_address,parcel_apn,case_status,court_evidence,last_case_check_at)
       VALUES($1,'FL','Broward',$2,NULLIF($3,''),NULLIF($4,'')::date,NULLIF($5,''),NULLIF($6,''),$7,$8::jsonb,now())
       ON CONFLICT(state_code,county_name,case_number) DO UPDATE SET
         decedent_name=COALESCE(NULLIF(EXCLUDED.decedent_name,''),public.probate_property_candidates.decedent_name),
         filing_date=COALESCE(EXCLUDED.filing_date,public.probate_property_candidates.filing_date),
         property_address=COALESCE(NULLIF(EXCLUDED.property_address,''),public.probate_property_candidates.property_address),
         parcel_apn=COALESCE(NULLIF(EXCLUDED.parcel_apn,''),public.probate_property_candidates.parcel_apn),
         case_status=EXCLUDED.case_status,court_evidence=EXCLUDED.court_evidence,
         last_seen_at=now(),last_case_check_at=now()`,
      [createHash('sha256').update(`FL|Broward|${caseNumber.toLowerCase()}`).digest('hex'), caseNumber, subject, filedDate || '', propertyAddress, parcelApn, status, JSON.stringify({ sourceId, record: safeRecord })]
    );
  }
  return observation.rows[0]?.inserted ?? false;
}

async function persistBrowardCaseDetails(
  sourceId: string,
  caseNumber: string,
  searchRecord: ApiRecord,
  apiKey: string
): Promise<{ inserted: number; events: number }> {
  let inserted = 0;
  const summaryUri = textValue(searchRecord, 'uri_case');
  const eventsUri = textValue(searchRecord, 'uri_events') || textValue(searchRecord, 'uri_events_and_documents');
  let summary: ApiRecord = {};
  if (summaryUri) {
    await sleep(REQUEST_DELAY_MS);
    summary = sanitizeBrowardRecord(await fetchCaseResource(summaryUri, apiKey));
    const summaryHash = createHash('sha256').update(JSON.stringify(summary)).digest('hex');
    const result = await queryPg(
      `INSERT INTO public.source_observations
        (source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
       VALUES($1,$2,'probate_docket','FL','Broward',$3::jsonb,$4)
       ON CONFLICT(source_id,external_record_id) DO UPDATE SET
         payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true
       RETURNING (xmax=0) AS inserted`,
      [sourceId, `${caseNumber}:case-summary`, JSON.stringify(summary), summaryHash]
    );
    if (!result) throw new Error('Database did not confirm Broward case-summary persistence.');
    if (result.rows[0]?.inserted) inserted++;
  }
  if (!eventsUri) return { inserted, events: 0 };

  await sleep(REQUEST_DELAY_MS);
  const response = await fetchCaseResource(eventsUri, apiKey);
  const rawEvents = Array.isArray(response.EventList) ? response.EventList : [];
  const subject = subjectName(summary) || subjectName(searchRecord);
  let eventCount = 0;
  for (const rawEvent of rawEvents) {
    if (!rawEvent || typeof rawEvent !== 'object') continue;
    const event = rawEvent as ApiRecord;
    const description = textValue(event, 'Description');
    if (!description) continue;
    const eventDate = parseClerkDate(textValue(event, 'EventDate'));
    const documents = Array.isArray(event.EventDocumentList)
      ? event.EventDocumentList
          .filter((item) => item && typeof item === 'object' && (item as ApiRecord).Confidential !== true)
          .map((item) => ({
            name: textValue(item as ApiRecord, 'Name'),
            pageCount: Number((item as ApiRecord).PageCount) || null,
          }))
          .filter((item) => item.name)
      : [];
    // Keep docket chronology and non-confidential document labels only. The Clerk's
    // commercial API does not provide electronic document downloads.
    const safeEvent = {
      EventDate: eventDate || textValue(event, 'EventDate'),
      Description: description,
      EventDocuments: documents,
    };
    const hash = createHash('sha256').update(JSON.stringify(safeEvent)).digest('hex');
    const observation = await queryPg(
      `INSERT INTO public.source_observations
        (source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
       VALUES($1,$2,'probate_docket','FL','Broward',$3::jsonb,$4)
       ON CONFLICT(source_id,external_record_id) DO UPDATE SET
         payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true
       RETURNING (xmax=0) AS inserted`,
      [sourceId, `${caseNumber}:event:${hash.slice(0,24)}`, JSON.stringify(safeEvent), hash]
    );
    if (!observation) throw new Error('Database did not confirm Broward docket-event persistence.');
    if (observation.rows[0]?.inserted) inserted++;
    await queryPg(
      `INSERT INTO public.probate_case_events
        (source_id,external_case_id,state_code,county_name,case_number,event_type,event_date,subject_name,source_url,raw_payload)
       VALUES($1,$2,'FL','Broward',$3,$4,NULLIF($5,'')::date,NULLIF($6,''),'https://www.browardclerk.org/',$7::jsonb)
       ON CONFLICT(source_id,external_case_id,event_type,event_date) DO UPDATE SET
         subject_name=COALESCE(NULLIF(EXCLUDED.subject_name,''),public.probate_case_events.subject_name),
         raw_payload=EXCLUDED.raw_payload,observed_at=now()`,
      [sourceId, caseNumber, caseNumber, `DOCKET_EVENT: ${description}`, eventDate || '', subject, JSON.stringify(safeEvent)]
    );
    eventCount++;
  }
  return { inserted, events: eventCount };
}

export async function runBrowardProbateCollector(
  mode: 'initial' | 'incremental'
): Promise<{ windows: number; pages: number; records: number; inserted: number; detailedCases: number; detailEvents: number }> {
  const apiKey = process.env.BROWARD_PROBATE_API_KEY?.trim();
  if (process.env.BROWARD_PROBATE_API_AUTHORIZED !== 'true' || !apiKey) {
    throw new Error('Broward ingestion requires a signed commercial-data agreement, BROWARD_PROBATE_API_AUTHORIZED=true, and BROWARD_PROBATE_API_KEY.');
  }
  const sourceId = 'fl-broward-probate-api';
  const sourceResult = await queryPg('SELECT * FROM public.data_sources WHERE id=$1', [sourceId]);
  const source = sourceResult?.rows[0];
  if (!source || source.authorization_status !== 'approved_contract' || source.adapter_key !== 'broward_clerk_api') {
    throw new Error('Broward source is not marked approved_contract in the fixed source registry.');
  }

  if (mode === 'incremental' && !source.last_success_at) throw new Error('Broward incremental sync requires a completed initial ingestion first.');
  const startDate = mode === 'initial'
    ? process.env.BROWARD_PROBATE_INITIAL_START_DATE?.trim()
    : source.last_success_at
      ? dateOnly(new Date(new Date(source.last_success_at).getTime() - 7 * 86_400_000))
      : process.env.BROWARD_PROBATE_INITIAL_START_DATE?.trim();
  if (!startDate) throw new Error('Set BROWARD_PROBATE_INITIAL_START_DATE (YYYY-MM-DD) before the first Broward initial import.');
  const windows = buildBrowardDateWindows(startDate, dateOnly(new Date()));
  const run = await queryPg(
    'INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id',
    [sourceId, mode]
  );
  if (!run) throw new Error('Could not create Broward source ingestion run.');
  const runId = run.rows[0].id;
  let pages = 0, records = 0, inserted = 0, requestCount = 0, detailEvents = 0;
  const detailedCases = new Set<string>();
  const fetchCaseDetails = process.env.BROWARD_PROBATE_FETCH_CASE_DETAILS === 'true';
  let resume = { windowIndex: 0, methodIndex: 0, page: 1 };
  if (mode === 'initial' && source.last_cursor) {
    try {
      const parsed = JSON.parse(String(source.last_cursor));
      if (Number.isInteger(parsed.windowIndex) && Number.isInteger(parsed.methodIndex) && Number.isInteger(parsed.page)) {
        resume = { windowIndex: Math.max(0, parsed.windowIndex), methodIndex: Math.max(0, parsed.methodIndex), page: Math.max(1, parsed.page) };
      }
    } catch {
      throw new Error('Broward initial-ingestion checkpoint is invalid; refusing to restart at an unknown position.');
    }
  }

  try {
    const methods = ['search_cases_filed', 'search_disposition'] as const;
    for (let windowIndex = resume.windowIndex; windowIndex < windows.length; windowIndex++) {
      const window = windows[windowIndex];
      const firstMethod = windowIndex === resume.windowIndex ? resume.methodIndex : 0;
      for (let methodIndex = firstMethod; methodIndex < methods.length; methodIndex++) {
        const method = methods[methodIndex];
        const firstPage = windowIndex === resume.windowIndex && methodIndex === resume.methodIndex ? resume.page : 1;
        for (let page = firstPage; page <= MAX_PAGES_PER_QUERY; page++) {
          // Keep a single low-rate request stream across every page and date window.
          if (requestCount > 0) await sleep(REQUEST_DELAY_MS);
          requestCount += 1;
          // Persist before each request. A crash repeats at most one idempotent page.
          if (mode === 'initial') {
            await queryPg('UPDATE public.data_sources SET last_cursor=$2 WHERE id=$1', [
              sourceId, JSON.stringify({ windowIndex, methodIndex, page })
            ]);
          }
          const url = buildBrowardSearchUrl(method, window, page, apiKey, mode);
          const rows = await fetchPage(url);
          pages += 1;
          records += rows.length;
          for (const row of rows) {
            if (await persistRecord(sourceId, row)) inserted += 1;
            const caseNumber = textValue(row, 'Case_Number');
            const status = textValue(row, 'Case_Disposition_Status') || textValue(row, 'Case_Disposition_Code') || 'open';
            if (fetchCaseDetails && method === 'search_cases_filed' && caseNumber &&
                isActiveBrowardCaseStatus(status) && !detailedCases.has(caseNumber)) {
              detailedCases.add(caseNumber);
              const detailResult = await persistBrowardCaseDetails(sourceId, caseNumber, row, apiKey);
              inserted += detailResult.inserted;
              detailEvents += detailResult.events;
            }
          }
          if (rows.length < PAGE_SIZE) break;
          if (page === MAX_PAGES_PER_QUERY) {
            throw new Error('Broward API query reached the 1,000-page safety ceiling; this run is incomplete.');
          }
        }
      }
    }
    await queryPg(
      `UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',
        pages_fetched=$2,records_received=$3,records_inserted=$4 WHERE id=$1`,
      [runId, pages, records, inserted]
    );
    await queryPg(
      'UPDATE public.data_sources SET last_success_at=now(),last_modified_at=now(),last_cursor=NULL,consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',
      [sourceId]
    );
    return { windows: windows.length, pages, records, inserted, detailedCases: detailedCases.size, detailEvents };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const blocked = /HTTP (401|403)|unexpected response shape/i.test(message);
    await queryPg(
      `UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',
        pages_fetched=$2,records_received=$3,records_inserted=$4,error_message=$5 WHERE id=$1`,
      [runId, pages, records, inserted, message]
    );
    await queryPg(
      `UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,
        paused_reason=$2,authorization_status=CASE WHEN $3 THEN 'pending_review' ELSE authorization_status END
       WHERE id=$1`,
      [sourceId, message, blocked]
    );
    throw error;
  }
}
