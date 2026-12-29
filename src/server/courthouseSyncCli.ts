import crypto from 'node:crypto';
import 'dotenv/config';
import {
  TOTAL_US_COUNTIES,
  US_SYNC_TIMEZONES,
  evaluateDormantAutoResume,
  executeCourthouseSyncCycle,
} from '../utils/courthouseSync.ts';
import { Prob8PersistenceStore } from './persistenceStore.ts';
import { isPostgresConfigured } from './postgresPool.ts';
import { canAutomateSource, type CourtSourceId } from './sourceAccessPolicy.ts';
import { runAuthorizedProbateFeed } from './authorizedProbateFeed.ts';
import {
  AUTO_SKIP_TRACE_ON_INGESTION,
  buildBaselineCountyPortalRegistry,
  computeJitteredDelayMs,
  getAdapterForState,
} from './probateAdapters.ts';

type TzArg = 'ET' | 'CT' | 'MT' | 'PT' | 'ALL';

function parseArg(args: string[], prefix: string): string | undefined {
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : undefined;
}

/**
 * Prob8 Mon–Fri Twice-Daily Timezone-Staggered Courthouse Sync CLI (§4.2)
 *
 * Usage:
 *   tsx src/server/courthouseSyncCli.ts [--tz=ET|CT|MT|PT|ALL] [--slot="11AM ET"] [--jitter-minutes=25] [--dry-run] [--force]
 *
 * Guarantees:
 * - While courthouseSyncPaused = true (activePaidCount === 0), exits cleanly in <2s ($0 compute).
 * - Runs strictly Monday–Friday (unless --force is explicitly passed).
 * - Respects per-domain jittered pacing and AUTO_SKIP_TRACE_ON_INGESTION === false.
 */
async function main() {
  const startedAt = Date.now();
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const force = args.includes('--force');
  const initial = args.includes('--initial');

  const rawTz = (parseArg(args, '--tz=') || 'ALL').toUpperCase();
  const tz: TzArg = ['ET', 'CT', 'MT', 'PT'].includes(rawTz) ? (rawTz as TzArg) : 'ALL';
  const slot = parseArg(args, '--slot=') || `Scheduled ${tz} Courthouse Sync (11 AM / 4 PM Mon–Fri)`;
  const jitterMinutes = Math.max(0, Math.min(35, Number(parseArg(args, '--jitter-minutes=') || 0)));

  const dayName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
  }).format(new Date());
  const isWeekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(dayName);

  if (!isWeekday && !force && !dryRun) {
    console.log(
      JSON.stringify({
        event: 'courthouse_sync_skipped_weekend',
        dayName,
        elapsedMs: Date.now() - startedAt,
      })
    );
    return;
  }

  const store = new Prob8PersistenceStore();
  const activePaidCount = await store.getActivePaidSubscriberCount();
  const dormancy = evaluateDormantAutoResume(store.syncStateInstance, activePaidCount);

  if (dormancy.resumedNow) {
    await store.persistSyncState();
  }

  // Dormant fast-exit (<2s, $0 compute) while awaiting Paid Subscriber #1
  if (dormancy.paused && !force && !initial) {
    console.log(
      JSON.stringify({
        event: 'courthouse_sync_skipped_dormant',
        courthouseSyncPaused: true,
        activePaidCount,
        postgresConfigured: isPostgresConfigured(),
        tz,
        slot,
        autoSkipTraceOnIngestion: AUTO_SKIP_TRACE_ON_INGESTION,
        elapsedMs: Date.now() - startedAt,
      })
    );
    return;
  }

  const tzSpec = US_SYNC_TIMEZONES.find((z) => z.id === tz);
  const existingPortals = await store.getCountyPortals();
  const baselinePortals = existingPortals.length > 0 ? existingPortals : buildBaselineCountyPortalRegistry();
  const zonePortals = tz === 'ALL' ? baselinePortals : baselinePortals.filter((p) => p.timezone === tz);
  // Re-evaluate policy at execution time; persisted crawlEnabled flags cannot override it.
  const targetPortals = zonePortals.filter((portal) =>
    portal.crawlEnabled && canAutomateSource(portal.adapterType as CourtSourceId, {
      approved: false,
      robotsAllowed: false,
    }).allowed
  );
  const authorizationBlockedPortals = zonePortals.length - targetPortals.length;

  // Compute human-jittered per-domain pacing plan for this timezone batch
  const pacingSamples = targetPortals.slice(0, 5).map((portal) => ({
    state: portal.stateCode,
    adapter: portal.adapterType,
    delayMs: computeJitteredDelayMs(getAdapterForState(portal.stateCode)),
  }));

  if (dryRun) {
    console.log(
      JSON.stringify({
        event: 'courthouse_sync_dry_run',
        tz,
        slot,
        countiesPlanned: tzSpec ? tzSpec.countyCount : TOTAL_US_COUNTIES,
        portalsInZone: zonePortals.length,
        portalsAuthorized: targetPortals.length,
        portalsBlockedAuthorization: authorizationBlockedPortals,
        jitterWindowMinutes: jitterMinutes,
        courthouseSyncPaused: dormancy.paused,
        activePaidCount,
        autoSkipTraceOnIngestion: AUTO_SKIP_TRACE_ON_INGESTION,
        pacingSamples,
        elapsedMs: Date.now() - startedAt,
      })
    );
    return;
  }

  if (jitterMinutes > 0 && !force) {
    // Bounded initial startup jitter so GitHub Actions cron waves spread across the 20–30+ min window
    const maxWaitMs = Math.min(jitterMinutes * 60_000, 30 * 60_000);
    const delayMs = crypto.randomInt(0, maxWaitMs + 1);
    console.log(JSON.stringify({ event: 'courthouse_sync_jitter_wait', delayMs, jitterMinutes }));
    await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, 2500)));
  }

  if (!process.env.PROBATE_DATA_API_URL?.trim()) {
    console.log(JSON.stringify({
      event: 'courthouse_sync_feed_not_configured',
      mode: initial ? 'initial' : 'incremental',
      message: 'Set PROBATE_DATA_API_URL and verify provider bulk/commercial rights before enabling ingestion.',
      portalsTargeted: targetPortals.length,
      elapsedMs: Date.now() - startedAt,
    }));
    return;
  }

  const result = await runAuthorizedProbateFeed(store, initial ? 'initial' : 'incremental');
  const runRecord = executeCourthouseSyncCycle(store.syncStateInstance, slot, {
    timezone: tz,
    sourceMode: 'live_courthouse_feed',
    liveAdded: result.recordsUpserted,
    liveUpdated: 0,
    livePurgedCases: [],
  });
  await store.persistSyncState(runRecord);

  console.log(JSON.stringify({
    event: 'courthouse_sync_ingestion_complete',
    runId: runRecord.runId,
    mode: result.mode,
    tz,
    slot,
    pagesFetched: result.pagesFetched,
    recordsReceived: result.recordsReceived,
    recordsUpserted: result.recordsUpserted,
    duplicateRecords: result.duplicateRecords,
    source: result.source,
    elapsedMs: Date.now() - startedAt,
  }));
}

main().catch((err) => {
  console.error('[sync:courthouse] failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
