export interface UsSyncTimeZoneSpec {
  id: 'ET' | 'CT' | 'MT' | 'PT';
  ianaZone: string;
  label: string;
  countyCount: number;
}

export const US_SYNC_TIMEZONES: UsSyncTimeZoneSpec[] = [
  { id: 'ET', ianaZone: 'America/New_York', label: 'Eastern Time', countyCount: 1184 },
  { id: 'CT', ianaZone: 'America/Chicago', label: 'Central Time', countyCount: 1389 },
  { id: 'MT', ianaZone: 'America/Denver', label: 'Mountain Time', countyCount: 332 },
  { id: 'PT', ianaZone: 'America/Los_Angeles', label: 'Pacific Time (+ AK/HI)', countyCount: 238 },
];

export const TOTAL_US_COUNTIES = 3143;

export interface CourthouseSyncRunRecord {
  runId: string;
  slot: string;
  timezone: 'ET' | 'CT' | 'MT' | 'PT' | 'ALL';
  ranAt: string;
  statesCovered: number;
  countiesScanned: number;
  newFilingsIngested: number;
  existingPropertiesUpdated: number;
  clerkNotesAppended: number;
  soldPropertiesPurged: number;
  reenteredProbateCount: number;
  docketsRefreshed: number;
  totalNationwideActive: number;
  sourceMode: 'live_courthouse_feed' | 'hybrid_assessor_engine' | 'no_ingestion';
}

export interface CaseDocketMilestone {
  docketStage: string;
  updatedAt: string;
  clerkNote: {
    id: string;
    date: string;
    author: string;
    note: string;
  };
}

export interface CourthouseRegistryState {
  initialHydratedAt: string;
  lastSyncedAt: string;
  lastSlot: string;
  statesCovered: number;
  countiesScanned: number;
  totalNationwideActive: number;
  newFilingsIngested: number;
  existingPropertiesUpdated: number;
  soldPropertiesPurged: number;
  docketsRefreshed: number;
  nextScheduledWindow: string;
  purgedCaseIds: Set<string>;
  reenteredCaseIds: Set<string>;
  updatedCaseMilestones: Map<string, CaseDocketMilestone>;
  ingestedExtraSeeds: Array<{
    state: string;
    county: string;
    city: string;
    zip: string;
    lat: number;
    lng: number;
    street: string;
    caseNumber: string;
    addedAt: string;
  }>;
  autoRunsCompleted: number;
  courthouseSyncPaused?: boolean;
  activePaidCount?: number;
  autoResumedAt?: string | null;
  syncHistory: CourthouseSyncRunRecord[];
}

export function computeNextWeekdaySyncLabel(now = new Date()): string {
  const candidates: Array<{ label: string; minutesAway: number }> = [];

  for (const tz of US_SYNC_TIMEZONES) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz.ianaZone,
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '9');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const isWeekend = weekday === 'Sat' || weekday === 'Sun';
    const nowMinutes = hour * 60 + minute;

    if (!isWeekend && nowMinutes < 11 * 60) {
      candidates.push({ label: `Today 11:00 AM ${tz.id} (8x Daily US Zone Sync)`, minutesAway: 11 * 60 - nowMinutes });
    } else if (!isWeekend && nowMinutes < 16 * 60) {
      candidates.push({ label: `Today 4:00 PM ${tz.id} (8x Daily US Zone Sync)`, minutesAway: 16 * 60 - nowMinutes });
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.minutesAway - b.minutesAway);
    return candidates[0].label;
  }
  return 'Next Business Day 11:00 AM ET (8x Daily 4-Zone Schedule)';
}

/**
 * Checks whether `now` lands on any of the 8 daily staggered sync windows:
 * 11:00 AM and 4:00 PM local time across ET, CT, MT, and PT.
 */
export function checkScheduledCourthouseSlot(
  now: Date,
  lastTriggerKey: string
): { triggered: boolean; triggerKey: string; timezone?: 'ET' | 'CT' | 'MT' | 'PT'; slotLabel?: string } {
  for (const tz of US_SYNC_TIMEZONES) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz.ianaZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '-1');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '-1');
    const dateKey = `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
    const isWeekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday);
    if (!isWeekday) continue;

    if (hour === 11 && minute === 0) {
      const key = `${tz.id}-${dateKey}-11`;
      if (lastTriggerKey !== key) {
        return {
          triggered: true,
          triggerKey: key,
          timezone: tz.id,
          slotLabel: `Automated 11:00 AM ${tz.id} Sync (${tz.countyCount.toLocaleString()} Counties · ${tz.label})`,
        };
      }
    }

    if (hour === 16 && minute === 0) {
      const key = `${tz.id}-${dateKey}-16`;
      if (lastTriggerKey !== key) {
        return {
          triggered: true,
          triggerKey: key,
          timezone: tz.id,
          slotLabel: `Automated 4:00 PM ${tz.id} Sync (${tz.countyCount.toLocaleString()} Counties · ${tz.label})`,
        };
      }
    }
  }

  return { triggered: false, triggerKey: lastTriggerKey };
}

export function createInitialCourthouseState(baseNationwideActive = 0): CourthouseRegistryState {
  const initialRun: CourthouseSyncRunRecord = {
    runId: 'sync-init-001',
    slot: 'Awaiting verified source adapter',
    timezone: 'ALL',
    ranAt: '',
    statesCovered: 0,
    countiesScanned: 0,
    newFilingsIngested: 0,
    existingPropertiesUpdated: 0,
    clerkNotesAppended: 0,
    soldPropertiesPurged: 0,
    reenteredProbateCount: 0,
    docketsRefreshed: 0,
    totalNationwideActive: Math.max(0, Math.floor(baseNationwideActive)),
    sourceMode: 'no_ingestion',
  };
  return {
    initialHydratedAt: '',
    lastSyncedAt: '',
    lastSlot: initialRun.slot,
    statesCovered: 0,
    countiesScanned: 0,
    totalNationwideActive: Math.max(0, Math.floor(baseNationwideActive)),
    newFilingsIngested: 0,
    existingPropertiesUpdated: 0,
    soldPropertiesPurged: 0,
    docketsRefreshed: 0,
    nextScheduledWindow: computeNextWeekdaySyncLabel(),
    purgedCaseIds: new Set<string>(),
    reenteredCaseIds: new Set<string>(),
    updatedCaseMilestones: new Map(),
    ingestedExtraSeeds: [],
    autoRunsCompleted: 0,
    courthouseSyncPaused: true,
    activePaidCount: 0,
    autoResumedAt: null,
    syncHistory: [initialRun],
  };
}

/**
 * Dormant-until-paid-subscriber-#1 gate (§4.1):
 * Keeps courthouseSyncPaused = true ($0 wasted compute) while activePaidCount === 0,
 * and automatically flips courthouseSyncPaused = false the instant activePaidCount >= 1.
 */
export function evaluateDormantAutoResume(
  state: CourthouseRegistryState,
  activePaidCount: number
): { paused: boolean; resumedNow: boolean; activePaidCount: number } {
  const safeCount = Math.max(0, Math.floor(Number(activePaidCount || 0)));
  state.activePaidCount = safeCount;

  if (state.courthouseSyncPaused === undefined) {
    state.courthouseSyncPaused = true;
  }

  if (state.courthouseSyncPaused && safeCount >= 1) {
    state.courthouseSyncPaused = false;
    state.autoResumedAt = new Date().toISOString();
    return { paused: false, resumedNow: true, activePaidCount: safeCount };
  }

  return { paused: Boolean(state.courthouseSyncPaused), resumedNow: false, activePaidCount: safeCount };
}

export function executeCourthouseSyncCycle(
  state: CourthouseRegistryState,
  slotLabel: string,
  options?: {
    timezone?: 'ET' | 'CT' | 'MT' | 'PT' | 'ALL';
    sourceMode?: 'live_courthouse_feed' | 'hybrid_assessor_engine' | 'no_ingestion';
    liveAdded?: number;
    liveUpdated?: number;
    livePurgedCases?: string[];
    reenteredCases?: string[];
    newExtraSeeds?: CourthouseRegistryState['ingestedExtraSeeds'];
  }
): CourthouseSyncRunRecord {
  const tz = options?.timezone || 'ALL';
  const tzSpec = US_SYNC_TIMEZONES.find((z) => z.id === tz);
  const plannedCounties = tzSpec ? tzSpec.countyCount : TOTAL_US_COUNTIES;
  const scannedCounties = options?.sourceMode && options.sourceMode !== 'no_ingestion' ? plannedCounties : 0;

  if (!options?.sourceMode || options.sourceMode === 'no_ingestion') {
    // Retire legacy synthetic state rather than carrying false coverage into the new status.
    state.statesCovered = 0;
    state.countiesScanned = 0;
    state.updatedCaseMilestones.clear();
    state.purgedCaseIds.clear();
    state.reenteredCaseIds.clear();
    state.syncHistory = [];
  }

  const purgedCases = options?.livePurgedCases ?? [];
  for (const c of purgedCases) {
    state.purgedCaseIds.add(c);
    state.reenteredCaseIds.delete(c);
  }

  const reenteredCases = options?.reenteredCases ?? [];
  for (const r of reenteredCases) {
    state.purgedCaseIds.delete(r);
    state.reenteredCaseIds.add(r);
  }

  const purgedCount = options?.livePurgedCases?.length ?? 0;
  const addedCount = Math.max(0, Math.floor(options?.liveAdded ?? 0));
  const updatedCount = Math.max(0, Math.floor(options?.liveUpdated ?? 0));
  const clerkNotesAppended = 0;
  const docketsRefreshed = 0;

  if (options?.newExtraSeeds?.length) {
    state.ingestedExtraSeeds = [...options.newExtraSeeds, ...state.ingestedExtraSeeds].slice(0, 60);
  }

  // No docket milestones or clerk notes are fabricated by a scheduler heartbeat.

  const ranAt = new Date().toISOString();
  state.lastSyncedAt = ranAt;
  state.lastSlot = slotLabel;
  state.newFilingsIngested = addedCount;
  state.existingPropertiesUpdated = updatedCount;
  state.soldPropertiesPurged = purgedCount;
  state.docketsRefreshed = docketsRefreshed;
  state.totalNationwideActive = Math.max(0, state.totalNationwideActive - purgedCount + addedCount + reenteredCases.length);
  state.nextScheduledWindow = computeNextWeekdaySyncLabel();
  state.autoRunsCompleted += 1;

  const record: CourthouseSyncRunRecord = {
    runId: `sync-${state.autoRunsCompleted}-${Date.now().toString(36)}`,
    slot: slotLabel,
    timezone: tz,
    ranAt,
    statesCovered: options?.sourceMode && options.sourceMode !== 'no_ingestion' ? state.statesCovered : 0,
    countiesScanned: scannedCounties,
    newFilingsIngested: addedCount,
    existingPropertiesUpdated: updatedCount,
    clerkNotesAppended,
    soldPropertiesPurged: purgedCount,
    reenteredProbateCount: reenteredCases.length,
    docketsRefreshed,
    totalNationwideActive: state.totalNationwideActive,
    sourceMode: options?.sourceMode ?? 'no_ingestion',
  };
  state.syncHistory = [record, ...state.syncHistory].slice(0, 24);
  return record;
}
