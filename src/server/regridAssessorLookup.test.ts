import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildRegridOwnerLookupUrl, formatRegridOwnerQuery } from './regridAssessorLookup.ts';

describe('Regrid nationwide assessor lookup', () => {
  it('formats owner searches in Regrid Last, First format', () => {
    assert.equal(formatRegridOwnerQuery('John Smith'), 'Smith, John');
    assert.equal(formatRegridOwnerQuery('Estate of John Quincy Smith'), 'Smith, John Quincy');
    assert.equal(formatRegridOwnerQuery('Smith, John Quincy'), 'Smith, John Quincy');
  });

  it('builds a county-scoped bounded owner lookup', () => {
    const url = new URL(buildRegridOwnerLookupUrl(
      'https://app.regrid.com/api/v2/parcels/owner',
      'Smith, John',
      '/us/ok/muskogee',
      100
    ));
    assert.equal(url.searchParams.get('owner'), 'Smith, John');
    assert.equal(url.searchParams.get('path'), '/us/ok/muskogee');
    assert.equal(url.searchParams.get('limit'), '25');
    assert.equal(url.searchParams.get('return_geometry'), 'false');
  });

  it('rejects unscoped, cross-host, and non-owner endpoints', () => {
    assert.throws(() => buildRegridOwnerLookupUrl(
      'https://app.regrid.com/api/v2/parcels/owner', 'Smith, John', '/us/ok'
    ), /county path/);
    assert.throws(() => buildRegridOwnerLookupUrl(
      'https://attacker.example/api/v2/parcels/owner', 'Smith, John', '/us/ok/muskogee'
    ), /documented parcel owner endpoint/);
    assert.throws(() => buildRegridOwnerLookupUrl(
      'https://app.regrid.com/api/v2/parcels/query', 'Smith, John', '/us/ok/muskogee'
    ), /documented parcel owner endpoint/);
  });

  it('requires a usable owner name', () => {
    assert.throws(() => formatRegridOwnerQuery('Smith'), /first and last name/);
    assert.throws(() => buildRegridOwnerLookupUrl(
      'https://app.regrid.com/api/v2/parcels/owner', 'A B', '/us/ok/muskogee'
    ), /at least four characters/);
  });
});
