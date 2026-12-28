import 'dotenv/config';
import { createHash } from 'node:crypto';
import type { PropertyRecord } from '../types.ts';
import { Prob8PersistenceStore } from './persistenceStore.ts';
import { isSafeExternalWebhookUrl } from '../utils/webhookSecurity.ts';

type FeedPage = PropertyRecord[] | {
  properties?: PropertyRecord[];
  nextCursor?: string | null;
  next_cursor?: string | null;
  hasMore?: boolean;
};

export interface ProbateFeedRunResult {
  pagesFetched: number;
  recordsReceived: number;
  recordsUpserted: number;
  duplicateRecords: number;
  source: string;
  mode: 'initial' | 'incremental';
  elapsedMs: number;
}

const MAX_PAGES = 100_000;
const PAGE_SIZE = 500;
const REQUEST_TIMEOUT_MS = 30_000;

function validProperty(value: unknown): value is PropertyRecord {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<PropertyRecord>;
  return Boolean(
    typeof p.id === 'string' && p.id &&
    typeof p.address === 'string' && p.address &&
    typeof p.city === 'string' &&
    typeof p.state === 'string' && /^[A-Z]{2}$/.test(p.state) &&
    typeof p.county === 'string' &&
    typeof p.zip === 'string' &&
    typeof p.probateCaseNumber === 'string' &&
    typeof p.lastSyncedAt === 'string'
  );
}

function normalizePage(payload: FeedPage): { records: PropertyRecord[]; cursor: string | null } {
  if (Array.isArray(payload)) return { records: payload.filter(validProperty), cursor: null };
  const records = Array.isArray(payload.properties) ? payload.properties.filter(validProperty) : [];
  return { records, cursor: payload.nextCursor ?? payload.next_cursor ?? null };
}

function withCursor(base: string, cursor: string | null, mode: 'initial' | 'incremental'): string {
  const url = new URL(base);
  url.searchParams.set('limit', String(PAGE_SIZE));
  url.searchParams.set('mode', mode);
  if (cursor) url.searchParams.set('cursor', cursor);
  return url.toString();
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Shared initial + recurring ingestion from a contracted/authorized data feed.
 * This deliberately does not scrape court portals. A source is enabled only
 * when the operator explicitly confirms the feed's commercial/bulk rights.
 *
 * Feed contract: JSON array or { properties, nextCursor } of complete
 * PropertyRecord objects. Cursor pagination must be stable and repeatable.
 */
export async function runAuthorizedProbateFeed(
  store = new Prob8PersistenceStore(),
  mode: 'initial' | 'incremental' = 'incremental'
): Promise<ProbateFeedRunResult> {
  const started = Date.now();
  const endpoint = process.env.PROBATE_DATA_API_URL?.trim();
  const authorized = process.env.PROBATE_DATA_API_AUTHORIZED === 'true';
  if (!endpoint) throw new Error('PROBATE_DATA_API_URL is required for live probate ingestion.');
  if (!authorized) throw new Error('PROBATE_DATA_API_AUTHORIZED=true is required after verifying the provider agreement permits commercial bulk ingestion.');
  const safety = isSafeExternalWebhookUrl(endpoint);
  if (!safety.safe) throw new Error('Probate feed endpoint failed external URL safety validation.');

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Prob8-Authorized-Data-Client/1.0',
  };
  const apiKey = process.env.PROBATE_DATA_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  let cursor: string | null = null;
  let pagesFetched = 0;
  let recordsReceived = 0;
  let duplicateRecords = 0;
  const records = new Map<string, PropertyRecord>();
  const seenCursors = new Set<string>();

  while (pagesFetched < MAX_PAGES) {
    const response = await fetch(withCursor(endpoint, cursor, mode), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      const retryAfter = response.headers.get('retry-after');
      if (response.status === 429 || response.status === 503) {
        const wait = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : 60_000;
        await sleep(Math.min(Math.max(wait, 10_000), 15 * 60_000));
      }
      throw new Error(`Probate feed returned HTTP ${response.status}; ingestion stopped without retrying through another identity.`);
    }

    const payload = await response.json() as FeedPage;
    const page = normalizePage(payload);
    pagesFetched += 1;
    recordsReceived += page.records.length;

    for (const property of page.records) {
      const key = `${property.state}|${property.county}|${property.apn || property.address}|${property.probateCaseNumber}`.toLowerCase();
      if (records.has(key)) duplicateRecords += 1;
      records.set(key, { ...property, lastSyncedAt: new Date().toISOString() });
    }

    if (!page.cursor) break;
    if (seenCursors.has(page.cursor)) throw new Error('Probate feed repeated a pagination cursor; stopped to prevent an infinite ingestion loop.');
    seenCursors.add(page.cursor);
    cursor = page.cursor;
    if (pagesFetched >= MAX_PAGES) throw new Error(`Probate feed exceeded the safety ceiling of ${MAX_PAGES} pages.`);
  }

  const batch = Array.from(records.values());
  // Persist in bounded batches so large nationwide imports do not hold a single
  // enormous SQL operation or exceed the store's per-call write ceiling.
  for (let offset = 0; offset < batch.length; offset += 500) {
    await store.upsertProperties(batch.slice(offset, offset + 500));
  }

  return {
    pagesFetched,
    recordsReceived,
    recordsUpserted: batch.length,
    duplicateRecords,
    source: new URL(endpoint).hostname,
    mode,
    elapsedMs: Date.now() - started,
  };
}

export function probateFeedFingerprint(record: PropertyRecord): string {
  return createHash('sha256')
    .update(`${record.state}| ${record.county}| ${record.apn}| ${record.probateCaseNumber}| ${record.lastSyncedAt}`)
    .digest('hex');
}
