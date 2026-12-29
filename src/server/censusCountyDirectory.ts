import { createHash } from 'node:crypto';
import { US_STATES } from '../utils/usStates.ts';
import { isPostgresConfigured, queryPg } from './postgresPool.ts';

export const CENSUS_GAZETTEER_YEAR = 2026;
export const CENSUS_GAZETTEER_BASE_URL =
  'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/';

const STATE_FIPS: Record<string, string> = {
  AL:'01', AK:'02', AZ:'04', AR:'05', CA:'06', CO:'08', CT:'09', DE:'10', DC:'11',
  FL:'12', GA:'13', HI:'15', ID:'16', IL:'17', IN:'18', IA:'19', KS:'20', KY:'21',
  LA:'22', ME:'23', MD:'24', MA:'25', MI:'26', MN:'27', MS:'28', MO:'29', MT:'30',
  NE:'31', NV:'32', NH:'33', NJ:'34', NM:'35', NY:'36', NC:'37', ND:'38', OH:'39',
  OK:'40', OR:'41', PA:'42', RI:'44', SC:'45', SD:'46', TN:'47', TX:'48', UT:'49',
  VT:'50', VA:'51', WA:'53', WV:'54', WI:'55', WY:'56',
};

export interface CensusCountyRecord {
  geoid: string;
  stateFips: string;
  countyFips: string;
  stateCode: string;
  stateName: string;
  countyName: string;
  sourceYear: number;
  latitude: number;
  longitude: number;
  landAreaSqMi: number;
  waterAreaSqMi: number;
  sourceUrl: string;
  sourceSha256: string;
}

export function buildCensusCountyFileUrl(stateFips: string): string {
  if (!/^\d{2}$/.test(stateFips) || !Object.values(STATE_FIPS).includes(stateFips)) {
    throw new Error('Unsupported Census state FIPS code.');
  }
  return CENSUS_GAZETTEER_BASE_URL + CENSUS_GAZETTEER_YEAR +
    '_gaz_counties_' + stateFips + '.txt';
}

function numericField(value: string | undefined, field: string): number {
  const parsed = Number(value);
  if (!value || !Number.isFinite(parsed)) {
    throw new Error('Census county Gazetteer has an invalid ' + field + ' value.');
  }
  return parsed;
}

export function parseCensusCountyGazetteer(
  text: string,
  expectedStateCode: string,
  sourceUrl = buildCensusCountyFileUrl(STATE_FIPS[expectedStateCode])
): CensusCountyRecord[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) throw new Error('Census county Gazetteer file is empty.');

  const headers = lines[0].split('|').map((field) => field.trim().toUpperCase());
  const column = (name: string) => headers.indexOf(name);
  const required = ['USPS', 'GEOID', 'NAME', 'ALAND_SQMI', 'AWATER_SQMI', 'INTPTLAT', 'INTPTLONG'];
  for (const name of required) {
    if (column(name) < 0) throw new Error('Census county Gazetteer is missing required column ' + name + '.');
  }

  const state = US_STATES.find((item) => item.code === expectedStateCode);
  if (!state) throw new Error('Census county Gazetteer state code is not supported.');

  const result: CensusCountyRecord[] = [];
  for (const line of lines.slice(1)) {
    const fields = line.split('|');
    const stateCode = (fields[column('USPS')] || '').trim().toUpperCase();
    if (stateCode !== expectedStateCode) {
      throw new Error('Census county Gazetteer row does not match requested state ' + expectedStateCode + '.');
    }
    const geoid = (fields[column('GEOID')] || '').trim();
    if (!/^\d{5}$/.test(geoid) || geoid.slice(0, 2) !== STATE_FIPS[expectedStateCode]) {
      throw new Error('Census county Gazetteer contains an invalid county GEOID.');
    }
    const countyName = (fields[column('NAME')] || '').trim();
    if (!countyName) throw new Error('Census county Gazetteer contains a blank county-equivalent name.');

    const latitude = numericField(fields[column('INTPTLAT')], 'latitude');
    const longitude = numericField(fields[column('INTPTLONG')], 'longitude');
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error('Census county Gazetteer contains coordinates outside valid bounds.');
    }

    result.push({
      geoid,
      stateFips: geoid.slice(0, 2),
      countyFips: geoid.slice(2),
      stateCode,
      stateName: state.name,
      countyName,
      sourceYear: CENSUS_GAZETTEER_YEAR,
      latitude,
      longitude,
      landAreaSqMi: numericField(fields[column('ALAND_SQMI')], 'land area'),
      waterAreaSqMi: numericField(fields[column('AWATER_SQMI')], 'water area'),
      sourceUrl,
      sourceSha256: createHash('sha256').update([CENSUS_GAZETTEER_YEAR, ...fields].join('|')).digest('hex'),
    });
  }
  return result;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchCensusCountyDirectory(): Promise<CensusCountyRecord[]> {
  const records: CensusCountyRecord[] = [];
  const seen = new Set<string>();
  const states = US_STATES.slice().sort((a, b) => a.code.localeCompare(b.code));

  for (const state of states) {
    const stateFips = STATE_FIPS[state.code];
    if (!stateFips) throw new Error('Missing Census state FIPS mapping for ' + state.code + '.');
    const url = buildCensusCountyFileUrl(stateFips);
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'text/plain', 'User-Agent': 'Prob8-Census-Geography-Reference/1.0' },
      signal: AbortSignal.timeout(30_000),
      redirect: 'error',
    });
    if (!response.ok) {
      const retryAfter = response.headers.get('retry-after');
      throw new Error('Census county Gazetteer download failed for ' + state.code +
        ' with HTTP ' + response.status + (retryAfter ? '; Retry-After=' + retryAfter : '') +
        '. No partial directory was persisted.');
    }
    const body = await response.text();
    const stateRecords = parseCensusCountyGazetteer(body, state.code, url);
    if (stateRecords.length === 0) {
      throw new Error('Census county Gazetteer returned no county-equivalent records for ' + state.code + '.');
    }
    for (const record of stateRecords) {
      if (seen.has(record.geoid)) throw new Error('Duplicate Census county GEOID ' + record.geoid + '.');
      seen.add(record.geoid);
      records.push(record);
    }
    await sleep(150);
  }

  const coveredStates = new Set(records.map((record) => record.stateCode));
  if (coveredStates.size !== 51 || records.length < 3000 || records.length > 3200) {
    throw new Error('Census county directory failed completeness checks: ' +
      records.length + ' records across ' + coveredStates.size + ' jurisdictions.');
  }
  return records.sort((a, b) => a.geoid.localeCompare(b.geoid));
}

export async function upsertCensusCountyDirectory(
  records: CensusCountyRecord[]
): Promise<{ received: number; inserted: number; updated: number; unchanged: number }> {
  if (!isPostgresConfigured()) throw new Error('DATABASE_URL is required to persist the Census county directory.');
  if (records.length < 3000) throw new Error('Refusing to persist an incomplete Census county directory.');

  let inserted = 0;
  let updated = 0;
  let changed = 0;
  const batchSize = 300;
  for (let start = 0; start < records.length; start += batchSize) {
    const batch = records.slice(start, start + batchSize);
    const values: unknown[] = [];
    const tuples = batch.map((record, index) => {
      const base = index * 13;
      values.push(
        record.geoid, record.stateFips, record.countyFips, record.stateCode, record.stateName,
        record.countyName, record.sourceYear, record.latitude, record.longitude,
        record.landAreaSqMi, record.waterAreaSqMi, record.sourceUrl, record.sourceSha256
      );
      return '(' + Array.from({ length: 13 }, (_, offset) => '.join(',') + ')';
    });
    const result = await queryPg(
      'INSERT INTO public.us_county_directory ' +
      '(geoid,state_fips,county_fips,state_code,state_name,county_name,source_year,latitude,longitude,land_area_sq_mi,water_area_sq_mi,source_url,source_sha256) VALUES ' +
      tuples.join(',') +
      ' ON CONFLICT (geoid) DO UPDATE SET state_fips=EXCLUDED.state_fips,county_fips=EXCLUDED.county_fips,' +
      'state_code=EXCLUDED.state_code,state_name=EXCLUDED.state_name,county_name=EXCLUDED.county_name,' +
      'source_year=EXCLUDED.source_year,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,' +
      'land_area_sq_mi=EXCLUDED.land_area_sq_mi,water_area_sq_mi=EXCLUDED.water_area_sq_mi,' +
      'source_sha256=EXCLUDED.source_sha256,refreshed_at=now() ' +
      'WHERE public.us_county_directory.source_sha256 IS DISTINCT FROM EXCLUDED.source_sha256 ' +
      'RETURNING (xmax=0) AS inserted',
      values
    );
    if (!result) throw new Error('Database did not confirm Census county directory persistence.');
    for (const row of result.rows || []) {
      changed += 1;
      if (row.inserted === true) inserted += 1;
      else updated += 1;
    }
  }
  return { received: records.length, inserted, updated, unchanged: records.length - changed };
}
 + (base + offset + 1)).join(',') + ')';
    });
    const result = await queryPg(
      'INSERT INTO public.us_county_directory ' +
      '(geoid,state_fips,county_fips,state_code,state_name,county_name,source_year,latitude,longitude,land_area_sq_mi,water_area_sq_mi,source_sha256) VALUES ' +
      tuples.join(',') +
      ' ON CONFLICT (geoid) DO UPDATE SET state_fips=EXCLUDED.state_fips,county_fips=EXCLUDED.county_fips,' +
      'state_code=EXCLUDED.state_code,state_name=EXCLUDED.state_name,county_name=EXCLUDED.county_name,' +
      'source_year=EXCLUDED.source_year,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,' +
      'land_area_sq_mi=EXCLUDED.land_area_sq_mi,water_area_sq_mi=EXCLUDED.water_area_sq_mi,' +
      'source_sha256=EXCLUDED.source_sha256,refreshed_at=now() ' +
      'WHERE public.us_county_directory.source_sha256 IS DISTINCT FROM EXCLUDED.source_sha256 ' +
      'RETURNING (xmax=0) AS inserted',
      values
    );
    if (!result) throw new Error('Database did not confirm Census county directory persistence.');
    for (const row of result.rows || []) {
      changed += 1;
      if (row.inserted === true) inserted += 1;
      else updated += 1;
    }
  }
  return { received: records.length, inserted, updated, unchanged: records.length - changed };
}
