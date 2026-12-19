import test from 'node:test';
import assert from 'node:assert/strict';
import type { PropertyRecord } from '../types.ts';
import { FREE_RESULTS_PER_COUNTY, applyFreemiumResultGating } from './resultGating.ts';

function makeProp(id: string, county = 'Franklin County', state = 'OH'): PropertyRecord {
  return { id, county, state } as PropertyRecord;
}

test('applyFreemiumResultGating restricts free tier to 10 per county and shows exact missing nationwide/county counts', () => {
  assert.equal(FREE_RESULTS_PER_COUNTY, 10);
  const singleCountySample = Array.from({ length: 14 }, (_, i) => makeProp(`p-${i}`, 'Franklin County', 'OH'));

  const freeCounty = applyFreemiumResultGating(singleCountySample, 'free', false, 18, 153);
  assert.equal(freeCounty.unlocked.length, 10);
  assert.equal(freeCounty.lockedCount, 8);
  assert.equal(freeCounty.isGated, true);

  // Nationwide: 12 properties in Franklin (capped to 10) + 3 in Maricopa (3) = 13 unlocked
  const multiCountySample = [
    ...Array.from({ length: 12 }, (_, i) => makeProp(`a-${i}`, 'Franklin County', 'OH')),
    makeProp('b1', 'Maricopa County', 'AZ'),
    makeProp('b2', 'Maricopa County', 'AZ'),
    makeProp('b3', 'Maricopa County', 'AZ'),
  ];

  const freeNational = applyFreemiumResultGating(multiCountySample, 'free', true, 18, 153);
  assert.equal(freeNational.unlocked.length, 13);
  assert.equal(freeNational.countiesRepresented, 2);
  assert.equal(freeNational.lockedCount, 140);
  assert.equal(freeNational.isGated, true);

  // Pro and Lifetime unlock 100% of all results
  const proNational = applyFreemiumResultGating(multiCountySample, 'pro', true, 18, 153);
  assert.equal(proNational.unlocked.length, 15);
  assert.equal(proNational.lockedCount, 0);
  assert.equal(proNational.isGated, false);

  const lifetimeCounty = applyFreemiumResultGating(singleCountySample, 'vip_lifetime', false, 18, 153);
  assert.equal(lifetimeCounty.unlocked.length, 14);
  assert.equal(lifetimeCounty.lockedCount, 0);
  assert.equal(lifetimeCounty.isGated, false);
});
