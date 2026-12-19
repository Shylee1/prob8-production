import test from 'node:test';
import assert from 'node:assert/strict';
import type { PropertyRecord } from '../types';
import { computeTierAvailabilityCounts, filterPropertiesByViewport } from './viewportFilter';

function makeGeoProp(id: string, lat: number, lng: number, county = 'Franklin County', state = 'OH'): PropertyRecord {
  return { id, lat, lng, county, state } as PropertyRecord;
}

test('filterPropertiesByViewport returns all pins when zoomed out nationwide and restricts to viewport bounds when zoomed in', () => {
  const props = [
    makeGeoProp('oh', 39.96, -82.99, 'Franklin County', 'OH'),
    makeGeoProp('az', 33.45, -112.07, 'Maricopa County', 'AZ'),
    makeGeoProp('fl', 25.76, -80.19, 'Miami-Dade County', 'FL'),
  ];

  // Zoomed all the way out
  const national = filterPropertiesByViewport(props, {
    north: 50,
    south: 20,
    east: -65,
    west: -125,
    zoom: 4,
  });
  assert.equal(national.length, 3);

  // Zoomed into Ohio box
  const ohioOnly = filterPropertiesByViewport(props, {
    north: 41.5,
    south: 38.5,
    east: -81,
    west: -85,
    zoom: 9,
  });
  assert.equal(ohioOnly.length, 1);
  assert.equal(ohioOnly[0].id, 'oh');
});

test('computeTierAvailabilityCounts reflects free 10/county cap vs 100% pro/vip unlock', () => {
  const props = [
    ...Array.from({ length: 12 }, (_, i) => makeGeoProp(`oh-${i}`, 39.9, -82.9, 'Franklin County', 'OH')),
    ...Array.from({ length: 4 }, (_, i) => makeGeoProp(`az-${i}`, 33.4, -112.0, 'Maricopa County', 'AZ')),
  ];

  const freeCounts = computeTierAvailabilityCounts(props, 16, 'free', 10);
  assert.equal(freeCounts.totalNationwide, 16);
  assert.equal(freeCounts.availableToUser, 14); // 10 from Franklin + 4 from Maricopa

  const vipCounts = computeTierAvailabilityCounts(props, 16, 'vip_lifetime', 10);
  assert.equal(vipCounts.totalNationwide, 16);
  assert.equal(vipCounts.availableToUser, 16);

  const nationwideFree = computeTierAvailabilityCounts(props, 142850, 'free', 10, 3143);
  assert.equal(nationwideFree.totalNationwide, 142850);
  assert.equal(nationwideFree.availableToUser, 31430);
});
