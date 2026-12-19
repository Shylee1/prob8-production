import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeDeltaBatch,
  computePropertyFingerprint,
  deduplicateIncomingBatch,
} from './deltaDiffEngine.ts';
import type { PropertyRecord } from '../types.ts';

function makeProp(overrides: Partial<PropertyRecord> = {}): PropertyRecord {
  return {
    id: 'prop-1',
    apn: 'APN-998811',
    address: '412 Oak Ave',
    city: 'Columbus',
    state: 'OH',
    zip: '43215',
    county: 'Franklin County',
    probateCaseNumber: '2026-PR-1001',
    avmValue: 300000,
    executorName: 'Initial Executor',
    status: 'active',
    assessorData: {
      assessedValue: 240000,
      annualTaxes: 3100,
      taxYear: 2026,
    },
    courtMinutes: [
      {
        id: 'm1',
        date: '2026-11-01',
        title: 'Petition Filed',
        description: 'Initial estate petition logged.',
        sha256: '',
      },
    ],
    docketDocuments: [
      {
        id: 'd1',
        title: 'Petition.pdf',
        documentType: 'petition',
        filedDate: '2026-11-01',
        extractionMethod: 'deterministic_pdf',
        ocrConfidence: 0.99,
        sha256: '',
      },
    ],
    ...overrides,
  } as unknown as PropertyRecord;
}

describe('deltaDiffEngine (§4.3)', () => {
  it('skips completely unchanged records at zero re-ingestion cost', () => {
    const existing = [makeProp()];
    const incoming = [makeProp()];
    assert.equal(computePropertyFingerprint(existing[0]), computePropertyFingerprint(incoming[0]));

    const diff = computeDeltaBatch(existing, incoming);
    assert.equal(diff.stats.skippedUnchanged, 1);
    assert.equal(diff.toUpsert.length, 0);
    assert.equal(diff.newMinutes.length, 0);
    assert.equal(diff.newDocuments.length, 0);
    assert.equal(diff.changeEvents.length, 0);
  });

  it('deduplicates duplicate APN/case filings inside an incoming batch and merges unique minutes/PDFs', () => {
    const a = makeProp({ id: 'dup-a', courtMinutes: [{ id: 'm1', date: '2026-11-01', title: 'Minute A', description: 'A', sha256: '' }] });
    const b = makeProp({
      id: 'dup-b',
      courtMinutes: [{ id: 'm2', date: '2026-11-05', title: 'Minute B', description: 'B', sha256: '' }],
      docketDocuments: [
        { id: 'd2', title: 'Letters.pdf', documentType: 'letters_testamentary', filedDate: '2026-11-05', extractionMethod: 'deterministic_pdf', ocrConfidence: 1, sha256: '' },
      ],
    });
    const { deduped, duplicatesRemoved } = deduplicateIncomingBatch([a, b]);
    assert.equal(deduped.length, 1);
    assert.equal(duplicatesRemoved, 1);
    assert.equal(deduped[0].courtMinutes?.length, 2);
    assert.equal(deduped[0].docketDocuments?.length, 2);
  });

  it('detects strictly changed minutes, PDFs, valuation, executor, closed/sold, reopened, and new filings', () => {
    const existing = [
      makeProp({ id: 'p-update' }),
      makeProp({ id: 'p-close', apn: 'APN-222222', probateCaseNumber: '2026-PR-2002' }),
      makeProp({ id: 'p-reopen', apn: 'APN-333333', probateCaseNumber: '2026-PR-3003', status: 'no_longer_available' }),
    ];

    const incoming = [
      // p-update: new minute + new PDF + valuation change + executor change
      makeProp({
        id: 'p-update',
        avmValue: 325000,
        executorName: 'Substitute Executor',
        courtMinutes: [
          ...existing[0].courtMinutes!,
          { id: 'm-new', date: '2026-12-01', title: 'Letters Issued', description: 'Authority granted.', sha256: '' },
        ],
        docketDocuments: [
          ...existing[0].docketDocuments!,
          { id: 'd-new', title: 'Letters.pdf', documentType: 'letters_testamentary', filedDate: '2026-12-01', extractionMethod: 'deterministic_pdf', ocrConfidence: 0.99, sha256: '' },
        ],
      }),
      // p-close: sold -> no_longer_available
      makeProp({ id: 'p-close', apn: 'APN-222222', probateCaseNumber: '2026-PR-2002', status: 'purged_sold' }),
      // p-reopen: reopened -> reentered_probate
      makeProp({ id: 'p-reopen', apn: 'APN-333333', probateCaseNumber: '2026-PR-3003', status: 'active' }),
      // brand-new filing
      makeProp({ id: 'p-new', apn: 'APN-444444', probateCaseNumber: '2026-PR-4004' }),
    ];

    const diff = computeDeltaBatch(existing, incoming, { detectedAt: '2026-12-19T12:00:00.000Z' });
    assert.equal(diff.stats.newFilings, 1);
    assert.equal(diff.stats.updatedFilings, 3);
    assert.equal(diff.stats.valuationChanges, 1);
    assert.equal(diff.stats.executorUpdates, 1);
    assert.equal(diff.stats.soldPurged, 1);
    assert.equal(diff.stats.reenteredProbate, 1);

    const changeTypes = new Set(diff.changeEvents.map((e) => e.changeType));
    assert.ok(changeTypes.has('new_filing'));
    assert.ok(changeTypes.has('new_court_minute'));
    assert.ok(changeTypes.has('new_docket_pdf'));
    assert.ok(changeTypes.has('valuation_change'));
    assert.ok(changeTypes.has('executor_updated'));
    assert.ok(changeTypes.has('status_no_longer_available'));
    assert.ok(changeTypes.has('reentered_probate'));

    const closed = diff.toUpsert.find((p) => p.id === 'p-close');
    assert.equal(closed?.status, 'no_longer_available');
    const reopened = diff.toUpsert.find((p) => p.id === 'p-reopen');
    assert.equal(reopened?.status, 'reentered_probate');
    assert.equal(reopened?.reenteredProbateAt, '2026-12-19T12:00:00.000Z');
  });
});
