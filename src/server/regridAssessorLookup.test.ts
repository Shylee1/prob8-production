import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildRegridOwnerLookupUrl, findRegridCountyMetadata, findRegridCountyPath, formatRegridOwnerQuery, normalizeRegridParcelFeature } from './regridAssessorLookup.ts';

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



  it('resolves county paths from Regrid Verse metadata without county-specific code', () => {
    const features = [
      { properties: { state: 'OK', county: 'Muskogee', city: null, path: '/us/ok/muskogee', geoid: '40101' } },
      { properties: { state: 'OK', county: 'Tulsa', city: null, path: '/us/ok/tulsa', geoid: '40143' } },
      { properties: { state: 'OK', county: 'Muskogee', city: 'Muskogee', path: '/us/ok/muskogee/muskogee' } },
    ];
    assert.equal(findRegridCountyPath(features, 'OK', 'Muskogee County'), '/us/ok/muskogee');
    assert.throws(() => findRegridCountyPath(features, 'TX', 'Muskogee'), /unambiguous county path/);
  });


  it('carries county source refresh dates and flags stale parcel lineage', () => {
    const county = findRegridCountyMetadata([
      { properties: { state: 'OK', county: 'Muskogee', city: null, path: '/us/ok/muskogee',
        geoid: '40101', last_refresh: '2024-01-15', assessor_data_date: '2023-12-01' } },
    ], 'OK', 'Muskogee County');
    const parcel = normalizeRegridParcelFeature({
      properties: { fields: { owner: 'SMITH, JOHN', parcelnumb: '123', address: '100 Main St' } },
    }, county, new Date('2026-12-29T12:00:00Z'));
    assert.equal(parcel?.ll_last_refresh, '2024-01-15');
    assert.equal(parcel?.prob8_county_geoid, '40101');
    assert.equal((parcel?.prob8_source_freshness as any)?.status, 'stale');
    assert.equal((parcel?.prob8_source_freshness as any)?.assessor_data_date, '2023-12-01');
  });

  it('normalizes Regrid nested parcel fields and retains assessor owner mailing information', () => {
    const safe = normalizeRegridParcelFeature({
      id: 42,
      properties: {
        ll_uuid: 'parcel-uuid-1',
        fields: {
          owner: 'SMITH, JOHN',
          parcelnumb: '0012345',
          address: '100 Main St',
          mailadd: 'PO Box 900',
          mail_city: 'Tulsa',
          mail_state2: 'OK',
          mail_zip: '74101',
          county: 'Muskogee',
          state2: 'OK',
        },
      },
    });
    assert.equal(safe?.owner, 'SMITH, JOHN');
    assert.equal(safe?.parcel_id, '0012345');
    assert.equal(safe?.property_address, '100 Main St');
    assert.equal(safe?.ll_uuid, 'parcel-uuid-1');
    assert.equal(safe?.mailadd, 'PO Box 900');
    assert.equal(safe?.mail_city, 'Tulsa');
    assert.equal(safe?.mail_state2, 'OK');
    assert.equal(safe?.mail_zip, '74101');
    assert.equal(safe?.phone, undefined);
    assert.equal(safe?.email, undefined);
    assert.equal(safe?.dob, undefined);
  });

  it('requires a usable owner name', () => {
    assert.throws(() => formatRegridOwnerQuery('Smith'), /first and last name/);
    assert.throws(() => buildRegridOwnerLookupUrl(
      'https://app.regrid.com/api/v2/parcels/owner', 'A B', '/us/ok/muskogee'
    ), /at least four characters/);
  });
});
