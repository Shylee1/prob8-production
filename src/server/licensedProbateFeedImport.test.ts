import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLicensedProbateRecord, parseLicensedProbateCsv } from './licensedProbateFeedImport.ts';

describe('licensed national probate feed import', () => {
  it('parses quoted CSV fields, embedded commas, escaped quotes, and CRLF', () => {
    const rows = parseLicensedProbateCsv(
      'State,County,Case Number,Decedent Name,Case Status\r\n' +
      'OK,Muskogee,PB-2026-001,"Smith, John",Open\r\n' +
      'TX,Dallas,PR-2,"O""Neil, Jane",Pending\r\n'
    );
    assert.equal(rows.length, 2);
    assert.equal(rows[0]['Decedent Name'], 'Smith, John');
    assert.equal(rows[1]['Decedent Name'], 'O"Neil, Jane');
  });

  it('normalizes mapped case and parcel fields while dropping private mailing/contact data', () => {
    const normalized = normalizeLicensedProbateRecord({
      State: 'ok',
      County: 'Muskogee County',
      CaseNo: 'PB-2026-001',
      Decedent: 'John Smith',
      Status: 'Open',
      FilingDate: '2026-12-01',
      UpdatedAt: '2026-12-18T14:30:00Z',
      RefreshedAt: '2026-12-20T08:00:00Z',
      Property_Address: '100 Main St',
      Parcel_ID: '0012345',
      Mailing_Address: 'PO Box 9',
      DOB: '1940-01-01',
      Phone: '555-0100',
      Email: 'john@example.com',
    }, {
      state: 'State',
      county: 'County',
      case_number: 'CaseNo',
      decedent_name: 'Decedent',
      case_status: 'Status',
      filing_date: 'FilingDate',
      source_updated_at: 'UpdatedAt',
      source_refreshed_at: 'RefreshedAt',
      property_address: 'Property_Address',
      parcel_id: 'Parcel_ID',
    });
    assert.deepEqual(normalized, {
      state: 'OK',
      county: 'Muskogee County',
      case_number: 'PB-2026-001',
      decedent_name: 'John Smith',
      case_status: 'Open',
      filing_date: '2026-12-01',
      source_updated_at: '2026-12-18T14:30:00.000Z',
      source_refreshed_at: '2026-12-20T08:00:00.000Z',
      property_address: '100 Main St',
      parcel_id: '0012345',
      source_url: '',
      external_id: '',
    });
  });

  it('rejects malformed CSV and missing required case fields', () => {
    assert.throws(() => parseLicensedProbateCsv('State,County\n"OK,Muskogee'), /unterminated quoted field/);
    assert.throws(() => normalizeLicensedProbateRecord({ State: 'Oklahoma' }, {
      state: 'State', county: 'County', case_number: 'Case', decedent_name: 'Name', case_status: 'Status',
    }), /invalid state code/);
  });
});
