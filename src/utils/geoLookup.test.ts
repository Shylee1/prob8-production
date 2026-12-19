import test from 'node:test';
import assert from 'node:assert/strict';
import { matchMarketAnchor } from './geoLookup';

test('matchMarketAnchor resolves Oklahoma, United States accurately to Oklahoma (never Boston/MA)', () => {
  const okFull = matchMarketAnchor('Oklahoma, United States');
  assert.ok(okFull);
  assert.equal(okFull.state, 'OK');
  assert.equal(okFull.stateName, 'Oklahoma');
  assert.equal(okFull.zoomLevel, 7);

  const okShort = matchMarketAnchor('Oklahoma');
  assert.ok(okShort);
  assert.equal(okShort.state, 'OK');
  assert.equal(okShort.zoomLevel, 7);

  const tulsa = matchMarketAnchor('Tulsa, OK');
  assert.ok(tulsa);
  assert.equal(tulsa.state, 'OK');
  assert.equal(tulsa.zoomLevel, 11);
});

test('matchMarketAnchor prevents state suffix/substring false positives across all US states', () => {
  assert.equal(matchMarketAnchor('Alabama')?.state, 'AL');
  assert.equal(matchMarketAnchor('Tacoma, WA')?.state, 'WA');
  assert.equal(matchMarketAnchor('Omaha, NE')?.state, 'NE');
  assert.equal(matchMarketAnchor('West Virginia')?.state, 'WV');
  assert.equal(matchMarketAnchor('Virginia')?.state, 'VA');
  assert.equal(matchMarketAnchor('Boston, MA')?.state, 'MA');
  assert.equal(matchMarketAnchor('Massachusetts')?.state, 'MA');
  assert.equal(matchMarketAnchor('Indiana')?.state, 'IN');
});
