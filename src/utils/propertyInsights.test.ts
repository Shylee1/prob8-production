import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PropertyRecord } from '../types.ts';
import {
  buildSellerProbateOnePagerHtml,
  detectMarketEdgeSignals,
  estimateProbateAcquisitionCosts,
  formatSyncStatusLabel,
  stratifyCompsByCondition,
} from './propertyInsights.ts';

function makeProp(overrides: Partial<PropertyRecord> = {}): PropertyRecord {
  return {
    id: 'prop-1',
    apn: '010-123456',
    address: '412 Oak Ridge Rd',
    city: 'Columbus',
    state: 'OH',
    county: 'Franklin County',
    zip: '43215',
    lat: 39.96,
    lng: -82.99,
    status: 'active',
    propertyType: 'Single-Family',
    beds: 3,
    baths: 2,
    sqft: 1600,
    lotSqft: 6500,
    yearBuilt: 1968,
    probateCaseNumber: '2026-PRB-1001',
    filingDate: '2026-11-15',
    probatePrice: 160000,
    courtName: 'Franklin County Probate Court',
    decedentName: 'Jordan Roe',
    executorName: 'Taylor Roe',
    executorMailingAddress: '900 Pine Ave, Phoenix, AZ 85001',
    probateAttorney: 'Pro Se',
    assessorData: {
      assessedValue: 210000,
      marketAppraisalValue: 240000,
      landValue: 50000,
      improvementValue: 160000,
      annualTaxes: 3200,
      taxYear: 2026,
      lastSaleDate: '2004-06-12',
      lastSalePrice: 132000,
      zoning: 'R-1',
      parcelClass: 'Residential',
      legalDescription: 'Lot 12',
      taxDelinquencyAmount: 0,
      taxHistory: [{ year: 2025, assessed: 210000, taxPaid: 3200 }],
    },
    zillowData: { sourceUrl: 'https://example.com', estimate: 255000, status: 'Off-Market', photos: ['https://example.com/1.jpg'] },
    redfinData: { sourceUrl: 'https://example.com', estimate: 250000, status: 'Sold', photos: [] },
    avmValue: 250000,
    estimatedEquity: 90000,
    equityPct: 36,
    mortgageBalance: 0,
    taxDelinquent: false,
    isVacant: true,
    preForeclosureOverlap: false,
    comps: [
      { address: '100 A St', soldPrice: 280000, soldDate: '2026-09-01', sqft: 1600, beds: 3, baths: 2, distanceMiles: 0.4, pricePerSqft: 175 },
      { address: '200 B St', soldPrice: 200000, soldDate: '2026-08-15', sqft: 1600, beds: 3, baths: 1.5, distanceMiles: 0.6, pricePerSqft: 125 },
    ],
    courtMinutes: [
      { id: 'm1', date: '2026-11-30', title: 'Letters of Administration Issued', description: 'Successor executor appointed', sha256: 'abc' },
    ],
    lastSyncedAt: '2026-12-18T21:05:00.000Z',
    ...overrides,
  };
}

describe('propertyInsights (§6.2 & §6.4)', () => {
  it('formats explicit sync timestamps and next Mon-Fri slot', () => {
    const label = formatSyncStatusLabel('2026-12-18T21:05:00.000Z', 'OH', new Date('2026-12-18T22:00:00.000Z'));
    assert.equal(label.tz, 'ET');
    assert.equal(label.lastLabel, '4:00 PM Update Successful');
    assert.match(label.nextLabel, /Mon 11:00 AM ET/);
  });

  it('estimates probate legal/closing acquisition costs and net spread', () => {
    const est = estimateProbateAcquisitionCosts(makeProp());
    assert.equal(est.askPrice, 160000);
    assert.equal(est.probateLegalFeeEst, 5000);
    assert.equal(est.closingCostEst, 4800);
    assert.equal(est.totalAcquisitionEst, 169800);
    assert.equal(est.estimatedNetSpread, 80200);
  });

  it('stratifies renovated ARV comps vs as-is unrenovated comps', () => {
    const res = stratifyCompsByCondition(makeProp());
    assert.equal(res.renovatedArvComps.length, 1);
    assert.equal(res.asIsUnrenovatedComps.length, 1);
    assert.equal(res.renovatedAvgPpsf, 175);
    assert.equal(res.asIsAvgPpsf, 125);
  });

  it('detects executor substitution, out-of-state intestate heat, and days-to-letters', () => {
    const signals = detectMarketEdgeSignals(makeProp(), new Date('2026-12-19T12:00:00Z'));
    assert.equal(signals.executorSubstitutionAlert, true);
    assert.equal(signals.outOfStateIntestateHeat, true);
    assert.equal(signals.daysToLettersMetric, '15d');
  });

  it('escapes HTML inside generated seller probate handout', () => {
    const html = buildSellerProbateOnePagerHtml(makeProp({ address: '<script>alert(1)</script> 12 Main' }));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });
});
