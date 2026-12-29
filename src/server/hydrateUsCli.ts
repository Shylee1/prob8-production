import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_51_STATE_COMPLIANCE_RULES } from '../utils/stateComplianceMatrix.ts';
import { evaluateDormantAutoResume } from '../utils/courthouseSync.ts';
import { Prob8PersistenceStore } from './persistenceStore.ts';
import {
  AUTO_SKIP_TRACE_ON_INGESTION,
  buildBaselineCountyPortalRegistry,
  getAdapterAuditSummary,
} from './probateAdapters.ts';
import { isPostgresConfigured } from './postgresPool.ts';
import { applyNationwideSourceSchema } from './applyNationwideSourceSchema.ts';
import { fetchCensusCountyDirectory, upsertCensusCountyDirectory } from './censusCountyDirectory.ts';
import {
  MAX_SEED_CHUNK_BYTES,
  ensureSeededFromRepoChunks,
  writeChunkedJsonlGz,
  type SeedChunkItem,
} from './seedBootstrapper.ts';

/**
 * Prob8 Nationwide Pre-Launch Hydration CLI (`npm run hydrate:us`) — §4.1
 *
 * Usage:
 *   tsx src/server/hydrateUsCli.ts [--dry-run] [--write-chunks] [--force-hydrate] [--out-dir=data/seed-chunks]
 *
 * Guarantees:
 * - Every generated chunk file is strictly <95MB (safely below GitHub's 100MB ceiling).
 * - Never auto batch skip-traces properties during ingestion (AUTO_SKIP_TRACE_ON_INGESTION === false).
 * - Writes straight to pooled Node `pg` DATABASE_URL when configured; stays cleanly dormant otherwise.
 */
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const countiesOnly = args.includes('--counties-only');
  const writeChunks = args.includes('--write-chunks') || dryRun;
  const forceHydrate = args.includes('--force-hydrate');
  const outArg = args.find((a) => a.startsWith('--out-dir='));
  const outputDir = path.resolve(process.cwd(), outArg ? outArg.slice('--out-dir='.length) : 'data/seed-chunks');

  const audit = getAdapterAuditSummary();
  const portals = buildBaselineCountyPortalRegistry();
  const counties = await fetchCensusCountyDirectory();

  console.log(
    JSON.stringify({
      event: 'hydrate_us_start',
      dryRun,
      writeChunks,
      forceHydrate,
      postgresConfigured: isPostgresConfigured(),
      totalAdapters: audit.totalAdapters,
      totalJurisdictionsCovered: audit.totalJurisdictionsCovered,
      portalsPrepared: portals.length,
      portalsAuthorizedForAutomation: portals.filter((portal) => portal.crawlEnabled).length,
      portalsBlockedPendingAuthorization: portals.filter((portal) => !portal.crawlEnabled).length,
      portalFeeUsd: audit.portalFeeUsd,
      autoSkipTraceOnIngestion: AUTO_SKIP_TRACE_ON_INGESTION,
      maxChunkBytes: MAX_SEED_CHUNK_BYTES,
      censusCountyDirectoryRecords: counties.length,
      censusCountyDirectoryYear: 2026,
      countiesOnly,
    })
  );

  if (writeChunks) {
    const items: SeedChunkItem[] = [
      ...ALL_51_STATE_COMPLIANCE_RULES.map((rule): SeedChunkItem => ({ kind: 'compliance_rule', data: rule })),
      ...portals.map((portal): SeedChunkItem => ({ kind: 'county_portal', data: portal })),
    ];

    const summaries = writeChunkedJsonlGz(outputDir, '002-us-portals-compliance', items, MAX_SEED_CHUNK_BYTES);
    const oversized = summaries.filter((s) => s.compressedBytes > MAX_SEED_CHUNK_BYTES);
    if (oversized.length > 0) {
      throw new Error(`Chunk size exceeded GitHub 100MB safety ceiling: ${oversized.map((o) => o.fileName).join(', ')}`);
    }

    const manifestPath = path.join(outputDir, 'hydrate-manifest.json');
    fs.writeFileSync(
      manifestPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          autoSkipTraceOnIngestion: AUTO_SKIP_TRACE_ON_INGESTION,
          portalFeeUsd: 0,
          jurisdictions: portals.length,
          chunks: summaries.map((s) => ({
            fileName: s.fileName,
            recordCount: s.recordCount,
            compressedBytes: s.compressedBytes,
            sha256: s.sha256,
          })),
        },
        null,
        2
      )
    );
    console.log(JSON.stringify({ event: 'chunks_written', outputDir, chunks: summaries.length }));
  }

  if (dryRun) {
    console.log(JSON.stringify({ event: 'hydrate_us_dry_run_complete', portalsPrepared: portals.length, censusCountyDirectoryRecords: counties.length }));
    return;
  }

  if (!isPostgresConfigured()) throw new Error('DATABASE_URL is required for nationwide hydration.');
  await applyNationwideSourceSchema();
  const countyPersistence = await upsertCensusCountyDirectory(counties);
  console.log(JSON.stringify({ event: 'census_county_directory_persisted', ...countyPersistence, sourceYear: 2026 }));
  if (countiesOnly) return;

  const store = new Prob8PersistenceStore();

  const activePaidCount = await store.getActivePaidSubscriberCount();
  const dormancy = evaluateDormantAutoResume(store.syncStateInstance, activePaidCount);
  await store.persistSyncState();

  if (dormancy.paused && !forceHydrate) {
    console.log(
      JSON.stringify({
        event: 'hydrate_us_skipped_dormant',
        courthouseSyncPaused: true,
        activePaidCount,
        reason: 'Awaiting paid subscriber #1 (pass --force-hydrate for initial pre-launch seed hydration).',
      })
    );
    return;
  }

  await store.upsertComplianceStateRules(ALL_51_STATE_COMPLIANCE_RULES);
  await store.upsertCountyPortals(portals);
  const bootstrapResult = await ensureSeededFromRepoChunks(store, { seedDir: outputDir, force: forceHydrate });

  console.log(
    JSON.stringify({
      event: 'hydrate_us_complete',
      courthouseSyncPaused: store.syncStateInstance.courthouseSyncPaused,
      activePaidCount,
      portalsUpserted: portals.length,
      complianceRulesUpserted: ALL_51_STATE_COMPLIANCE_RULES.length,
      bootstrapResult,
    })
  );
}

main().catch((err) => {
  console.error('[hydrate:us] failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
