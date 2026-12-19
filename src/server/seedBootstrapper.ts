import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { PropertyRecord } from '../types.ts';
import type {
  ComplianceStateRuleRecord,
  CountyPortalRecord,
  Prob8PersistenceStore,
} from './persistenceStore.ts';
import { isPostgresConfigured, queryPg } from './postgresPool.ts';
import { buildVault5MapNodes } from './mapTilesEngine.ts';

export const MAX_SEED_CHUNK_BYTES = 95 * 1024 * 1024; // Strictly below GitHub's 100MB per-file ceiling

export type SeedChunkItem =
  | { kind: 'compliance_rule'; data: ComplianceStateRuleRecord }
  | { kind: 'county_portal'; data: CountyPortalRecord }
  | { kind: 'property'; data: PropertyRecord }
  | {
      kind: 'spatial_gazetteer';
      data: {
        id: string;
        zip?: string;
        city: string;
        county: string;
        stateCode: string;
        stateName: string;
        lat: number;
        lng: number;
        timezone: 'ET' | 'CT' | 'MT' | 'PT';
        population?: number;
      };
    };

export interface WrittenChunkSummary {
  fileName: string;
  filePath: string;
  recordCount: number;
  compressedBytes: number;
  sha256: string;
}

export interface BootstrapSeedResult {
  chunksChecked: number;
  chunksApplied: number;
  recordsImported: number;
  skippedAlreadyApplied: number;
  vault5NodesSeeded: number;
  durationMs: number;
}

let inFlightSeedPromise: Promise<BootstrapSeedResult> | null = null;

export function writeChunkedJsonlGz(
  outputDir: string,
  prefix: string,
  items: SeedChunkItem[],
  maxBytesPerChunk = MAX_SEED_CHUNK_BYTES
): WrittenChunkSummary[] {
  fs.mkdirSync(outputDir, { recursive: true });
  const summaries: WrittenChunkSummary[] = [];
  const ceiling = Math.max(4096, Math.min(maxBytesPerChunk, MAX_SEED_CHUNK_BYTES));

  let partIndex = 0;
  let currentLines: string[] = [];

  const flushChunk = () => {
    if (currentLines.length === 0) return;
    const raw = Buffer.from(currentLines.join('\n') + '\n', 'utf8');
    const gz = zlib.gzipSync(raw, { level: 9 });
    const fileName = `${prefix}-${String(partIndex).padStart(3, '0')}.jsonl.gz`;
    const filePath = path.join(outputDir, fileName);
    fs.writeFileSync(filePath, gz);
    const sha256 = crypto.createHash('sha256').update(gz).digest('hex');
    summaries.push({
      fileName,
      filePath,
      recordCount: currentLines.length,
      compressedBytes: gz.byteLength,
      sha256,
    });
    partIndex += 1;
    currentLines = [];
  };

  // Approximate uncompressed threshold (~2.5x gzip ratio) + exact compressed check when crossing bounds
  for (const item of items) {
    const line = JSON.stringify(item);
    currentLines.push(line);
    const estRawSize = currentLines.reduce((acc, l) => acc + l.length + 1, 0);
    if (estRawSize > ceiling * 2) {
      const candidate = zlib.gzipSync(Buffer.from(currentLines.join('\n') + '\n', 'utf8'), { level: 6 });
      if (candidate.byteLength >= ceiling && currentLines.length > 1) {
        const popped = currentLines.pop()!;
        flushChunk();
        currentLines.push(popped);
      }
    }
  }
  flushChunk();
  return summaries;
}

export function readChunkJsonlGz(filePath: string): {
  sha256: string;
  compressedBytes: number;
  items: SeedChunkItem[];
} {
  const gzBytes = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(gzBytes).digest('hex');
  const raw = zlib.gunzipSync(gzBytes).toString('utf8');
  const items: SeedChunkItem[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as SeedChunkItem;
      if (parsed && typeof parsed === 'object' && 'kind' in parsed && 'data' in parsed) {
        items.push(parsed);
      }
    } catch {
      // Skip malformed line cleanly without halting pipeline
    }
  }
  return { sha256, compressedBytes: gzBytes.byteLength, items };
}

export async function applySeedItems(
  store: Prob8PersistenceStore,
  items: SeedChunkItem[]
): Promise<number> {
  const complianceRules: ComplianceStateRuleRecord[] = [];
  const countyPortals: CountyPortalRecord[] = [];
  const properties: PropertyRecord[] = [];
  const spatialRows: Array<{
    id: string;
    zip?: string;
    city: string;
    county: string;
    stateCode: string;
    stateName: string;
    lat: number;
    lng: number;
    timezone: 'ET' | 'CT' | 'MT' | 'PT';
    population?: number;
  }> = [];

  for (const item of items) {
    if (item.kind === 'compliance_rule') complianceRules.push(item.data);
    else if (item.kind === 'county_portal') countyPortals.push(item.data);
    else if (item.kind === 'property') properties.push(item.data);
    else if (item.kind === 'spatial_gazetteer') spatialRows.push(item.data);
  }

  let appliedCount = 0;

  if (complianceRules.length > 0) {
    await store.upsertComplianceStateRules(complianceRules);
    appliedCount += complianceRules.length;
  }

  if (countyPortals.length > 0) {
    for (let i = 0; i < countyPortals.length; i += 400) {
      await store.upsertCountyPortals(countyPortals.slice(i, i + 400));
    }
    appliedCount += countyPortals.length;
  }

  if (properties.length > 0) {
    for (let i = 0; i < properties.length; i += 250) {
      const batch = properties.slice(i, i + 250);
      await store.upsertProperties(batch, false);
      const minutes = batch.flatMap((p) =>
        (p.courtMinutes || []).map((m) => ({
          ...m,
          propertyId: p.id,
          stateCode: p.state,
          countyName: p.county,
          caseNumber: p.probateCaseNumber,
        }))
      );
      if (minutes.length > 0) {
        await store.appendCourtMinutes(minutes);
      }
      const dockets = batch.flatMap((p) =>
        (p.docketDocuments || []).map((d) => ({
          ...d,
          propertyId: p.id,
          stateCode: p.state,
          countyName: p.county,
          caseNumber: p.probateCaseNumber,
        }))
      );
      if (dockets.length > 0) {
        await store.appendDocketDocuments(dockets);
      }
    }
    appliedCount += properties.length;
  }

  if (spatialRows.length > 0) {
    if (isPostgresConfigured()) {
      for (const s of spatialRows.slice(0, 1000)) {
        await queryPg(
          `INSERT INTO public.spatial_gazetteer (id, zip, city, county, state_code, state_name, lat, lng, timezone, population)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (id) DO NOTHING`,
          [s.id, s.zip || null, s.city, s.county, s.stateCode, s.stateName, s.lat, s.lng, s.timezone, s.population || 0]
        ).catch(() => null);
      }
    }
    appliedCount += spatialRows.length;
  }

  return appliedCount;
}

export async function ensureSeededFromRepoChunks(
  store: Prob8PersistenceStore,
  options?: { seedDir?: string; force?: boolean }
): Promise<BootstrapSeedResult> {
  if (inFlightSeedPromise && !options?.force) {
    return inFlightSeedPromise;
  }

  const run = async (): Promise<BootstrapSeedResult> => {
    const started = Date.now();
    const seedDir = options?.seedDir || path.resolve(process.cwd(), 'data', 'seed-chunks');
    const vault5Digest = crypto
      .createHash('sha256')
      .update('vault-5-maps-geospatial-v1')
      .digest('hex');
    let vault5NodesSeeded = 0;
    const vault5Seeded = !options?.force && (await store.hasSeedChunkApplied('vault-5-maps-index', vault5Digest));
    if (!vault5Seeded) {
      const vault5Nodes = buildVault5MapNodes();
      for (const node of vault5Nodes) {
        await store.upsertBrainVaultNode(node);
      }
      await store.markSeedChunkApplied('vault-5-maps-index', vault5Digest, vault5Nodes.length);
      vault5NodesSeeded = vault5Nodes.length;
    }

    if (!fs.existsSync(seedDir)) {
      return {
        chunksChecked: 0,
        chunksApplied: 0,
        recordsImported: 0,
        skippedAlreadyApplied: 0,
        vault5NodesSeeded,
        durationMs: Date.now() - started,
      };
    }

    const files = fs
      .readdirSync(seedDir)
      .filter((f) => f.endsWith('.jsonl.gz'))
      .sort();

    let chunksApplied = 0;
    let recordsImported = 0;
    let skippedAlreadyApplied = 0;

    for (const file of files) {
      const fullPath = path.join(seedDir, file);
      const stat = fs.statSync(fullPath);
      if (stat.size > MAX_SEED_CHUNK_BYTES) {
        continue;
      }
      const { sha256, items } = readChunkJsonlGz(fullPath);
      const already = !options?.force && (await store.hasSeedChunkApplied(file, sha256));
      if (already) {
        skippedAlreadyApplied += 1;
        continue;
      }
      const imported = await applySeedItems(store, items);
      await store.markSeedChunkApplied(file, sha256, imported);
      chunksApplied += 1;
      recordsImported += imported;
    }

    return {
      chunksChecked: files.length,
      chunksApplied,
      recordsImported,
      skippedAlreadyApplied,
      vault5NodesSeeded,
      durationMs: Date.now() - started,
    };
  };

  if (options?.force) {
    return run();
  }

  inFlightSeedPromise = run().finally(() => {
    inFlightSeedPromise = null;
  });
  return inFlightSeedPromise;
}

export async function buildDisasterRecoveryBackup(store: Prob8PersistenceStore): Promise<{
  createdAt: string;
  sha256: string;
  compressedBytes: number;
  gzipBuffer: Buffer;
  summary: {
    properties: number;
    users: number;
    affiliates: number;
    ledgerTransactions: number;
    supportTickets: number;
  };
}> {
  const [properties, users, affiliates, promoCodes, ledgerTransactions, stagedBatches, partnerPortfolios, supportTickets, paymentSettings] =
    await Promise.all([
      store.getAllProperties(),
      store.getUsers(),
      store.getAffiliates(),
      store.getPromoCodes(),
      store.getLedgerTransactions(),
      store.getStagedBatches(),
      store.getPartnerPortfolios(),
      store.getSupportTickets(),
      store.getPaymentSettings(),
    ]);

  const createdAt = new Date().toISOString();
  const payload = {
    schemaVersion: 'prob8-dr-v1',
    createdAt,
    syncState: store.syncStateInstance,
    properties,
    users: users.map(({ passwordHashOrPlain: _scrubbed, ...safeUser }) => safeUser),
    affiliates,
    promoCodes,
    ledgerTransactions,
    stagedBatches,
    partnerPortfolios,
    supportTickets,
    paymentSettings: {
      ...paymentSettings,
      webhookSigningSecret: paymentSettings.webhookSigningSecret ? '[REDACTED]' : '',
      apiToken: paymentSettings.apiToken ? '[REDACTED]' : undefined,
    },
  };

  const jsonBuffer = Buffer.from(JSON.stringify(payload), 'utf8');
  const gzipBuffer = zlib.gzipSync(jsonBuffer, { level: 9 });
  const sha256 = crypto.createHash('sha256').update(gzipBuffer).digest('hex');

  return {
    createdAt,
    sha256,
    compressedBytes: gzipBuffer.byteLength,
    gzipBuffer,
    summary: {
      properties: properties.length,
      users: users.length,
      affiliates: affiliates.length,
      ledgerTransactions: ledgerTransactions.length,
      supportTickets: supportTickets.length,
    },
  };
}
