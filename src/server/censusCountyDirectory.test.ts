import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCensusCountyFileUrl,
  parseCensusCountyGazetteer,
  CENSUS_GAZETTEER_YEAR,
} from './censusCountyDirectory.ts';

const fixture =
  'USPS|GEOID|ANSICODE|NAME|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n' +
  'OK|40101|01101816|Muskogee County|2160000000|10000000|834.0|3.9|35.610000|-95.380000\n';

describe('Census county directory', () => {
  it('targets the published 2026 Gazetteer state-file naming convention', () => {
    assert.equal(CENSUS_GAZETTEER_YEAR, 2026);
    assert.equal(
      buildCensusCountyFileUrl('40'),
      'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_gaz_counties_40.txt'
    );
    assert.throws(() => buildCensusCountyFileUrl('72'), /Unsupported Census state FIPS/);
  });

  it('parses county-equivalent geography without inventing parcel or court records', () => {
    const rows = parseCensusCountyGazetteer(fixture, 'OK');
    assert.equal(rows.length, 1);
    assert.deepEqual(
      {
        geoid: rows[0].geoid,
        stateFips: rows[0].stateFips,
        countyFips: rows[0].countyFips,
        stateCode: rows[0].stateCode,
        stateName: rows[0].stateName,
        countyName: rows[0].countyName,
        latitude: rows[0].latitude,
        longitude: rows[0].longitude,
      },
      {
        geoid: '40101',
        stateFips: '40',
        countyFips: '101',
        stateCode: 'OK',
        stateName: 'Oklahoma',
        countyName: 'Muskogee County',
        latitude: 35.61,
        longitude: -95.38,
      }
    );
    assert.equal(rows[0].sourceYear, 2026);
    assert.match(rows[0].sourceSha256, /^[a-f0-9]{64}$/);
    assert.equal('parcelId' in rows[0], false);
    assert.equal('probateCaseNumber' in rows[0], false);
  });

  it('rejects a mismatched state, malformed GEOID, missing columns, and invalid coordinates', () => {
    assert.throws(() => parseCensusCountyGazetteer(fixture, 'TX'), /does not match requested state/);
    assert.throws(
      () => parseCensusCountyGazetteer(fixture.replace('40101', '40ABC'), 'OK'),
      /invalid county GEOID/
    );
    assert.throws(
      () => parseCensusCountyGazetteer('USPS|GEOID|NAME\nOK|40101|Muskogee', 'OK'),
      /missing required column/
    );
    assert.throws(
      () => parseCensusCountyGazetteer(fixture.replace('35.610000', '95.610000'), 'OK'),
      /coordinates outside valid bounds/
    );
  });

  it('keeps county GEOIDs as strings, preserving leading zeroes', () => {
    const alabama =
      'USPS|GEOID|ANSICODE|NAME|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG\n' +
      'AL|01001|00161526|Autauga County|1500000000|20000000|580.0|8.0|32.500000|-86.500000\n';
    const rows = parseCensusCountyGazetteer(alabama, 'AL');
    assert.equal(rows[0].geoid, '01001');
    assert.equal(rows[0].countyFips, '001');
  });
});
