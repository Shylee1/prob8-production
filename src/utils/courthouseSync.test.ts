import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOTAL_US_COUNTIES,
  US_SYNC_TIMEZONES,
  checkScheduledCourthouseSlot,
  computeNextWeekdaySyncLabel,
  createInitialCourthouseState,
  executeCourthouseSyncCycle,
} from './courthouseSync.ts';

test('courthouseSync runs 8 daily staggered slots (11 AM & 4 PM across ET, CT, MT, PT) across 3,143 counties', () => {
  assert.equal(TOTAL_US_COUNTIES, 3143);
  assert.equal(US_SYNC_TIMEZONES.length, 4);

  // Monday Nov 16 2026 11:00 AM ET = 16:00 UTC
  const mon11amEt = new Date('2026-11-16T16:00:00Z');
  const slotEt11 = checkScheduledCourthouseSlot(mon11amEt, '');
  assert.equal(slotEt11.triggered, true);
  assert.equal(slotEt11.timezone, 'ET');
  assert.match(slotEt11.slotLabel || '', /11:00 AM ET/);

  // Duplicate check in same minute does not double-fire
  const dup = checkScheduledCourthouseSlot(mon11amEt, slotEt11.triggerKey);
  assert.equal(dup.triggered, false);

  // Monday Nov 16 2026 4:00 PM CT = 22:00 UTC
  const mon4pmCt = new Date('2026-11-16T22:00:00Z');
  const slotCt16 = checkScheduledCourthouseSlot(mon4pmCt, slotEt11.triggerKey);
  assert.equal(slotCt16.triggered, true);
  assert.equal(slotCt16.timezone, 'CT');
  assert.match(slotCt16.slotLabel || '', /4:00 PM CT/);

  // Next label checks
  const mon10amEt = new Date('2026-11-16T15:00:00Z');
  assert.match(computeNextWeekdaySyncLabel(mon10amEt), /11:00 AM ET/);

  // A scheduler heartbeat records its planned slot without inventing source activity
  const state = createInitialCourthouseState(153);
  const run = executeCourthouseSyncCycle(state, slotCt16.slotLabel!, {
    timezone: 'CT',
    reenteredCases: ['2025-PR-1091'],
  });
  assert.equal(run.countiesScanned, 1389);
  assert.equal(run.reenteredProbateCount, 1);
  assert.equal(state.purgedCaseIds.has('2025-PR-1091'), false);
  assert.equal(state.reenteredCaseIds.has('2025-PR-1091'), true);
  assert.equal(run.newFilingsIngested, 0);
  assert.equal(run.existingPropertiesUpdated, 0);
  assert.equal(run.soldPropertiesPurged, 0);
  assert.equal(run.clerkNotesAppended, 0);
  assert.equal(run.docketsRefreshed, 0);
  assert.equal(run.sourceMode, 'no_ingestion');
  assert.equal(state.updatedCaseMilestones.size, 0);
  assert.equal(state.purgedCaseIds.size, 0);
  assert.equal(state.syncHistory.length, 2);
});
