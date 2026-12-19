import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCountyProbateCsv } from './countyCsvImporter';

test('parseCountyProbateCsv maps real county docket columns cleanly as pure probate estate records', () => {
  const csv = [
    'Address,City,State,County,Zip,Case Number,Decedent,Executor,Est Value,Probate Price,Docket URL',
    '"1204 N Robinson Ave",Oklahoma City,OK,Oklahoma County,73103,PB-2026-441,"Estate of John Doe","Jane Doe",$285000,$190000,https://www.oscn.net/dockets/GetCaseInformation.aspx?db=oklahoma&number=PB-2026-441',
    ',Tulsa,OK,Tulsa County,74103,PB-2026-442',
  ].join('\n');

  const res = parseCountyProbateCsv(csv);
  assert.equal(res.records.length, 1);
  assert.equal(res.skippedRows, 1);

  const rec = res.records[0];
  assert.equal(rec.address, '1204 N Robinson Ave');
  assert.equal(rec.state, 'OK');
  assert.equal(rec.county, 'Oklahoma County');
  assert.equal(rec.probateCaseNumber, 'PB-2026-441');
  assert.equal(rec.status, 'active');
  assert.equal(
    rec.courtDocketUrl,
    'https://www.oscn.net/dockets/GetCaseInformation.aspx?db=oklahoma&number=PB-2026-441'
  );
});
