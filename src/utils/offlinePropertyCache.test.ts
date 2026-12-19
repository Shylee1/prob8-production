import test from 'node:test';
import assert from 'node:assert/strict';
import type { PipelineDeal, PropertyRecord } from '../types';
import { reconcileDevicePipelineSync } from './offlinePropertyCache';

function makeDeal(overrides: Partial<PipelineDeal> = {}, propOverrides: Partial<PropertyRecord> = {}): PipelineDeal {
  const baseProperty: PropertyRecord = {
    id: 'prop-1',
    apn: '102-4400-10',
    address: '418 Sycamore St',
    city: 'Columbus',
    state: 'OH',
    county: 'Franklin County',
    zip: '43206',
    lat: 39.95,
    lng: -82.99,
    status: 'active',
    propertyType: 'Single-Family',
    beds: 3,
    baths: 2,
    sqft: 1800,
    lotSqft: 6500,
    yearBuilt: 1954,
    probateCaseNumber: '2026-PR-4102',
    filingDate: '2026-11-01',
    probatePrice: 240000,
    courtName: 'Franklin County Probate Court',
    decedentName: 'Estate of Arthur Pendelton',
    executorName: 'Margaret Pendelton',
    executorMailingAddress: '418 Sycamore St, Columbus OH 43206',
    probateAttorney: 'Vance LLP',
    assessorData: {
      assessedValue: 210000,
      landValue: 45000,
      improvementValue: 165000,
      annualTaxes: 3500,
      taxYear: 2026,
      lastSaleDate: '1999-05-12',
      lastSalePrice: 92000,
      zoning: 'R-2',
      parcelClass: 'Residential',
      legalDescription: 'Lot 14 Sycamore Sub',
      taxDelinquencyAmount: 0,
      taxHistory: [],
    },
    zillowData: { sourceUrl: 'https://zillow.com', estimate: 330000, rentEstimate: 2200, status: 'Off Market', photos: [] },
    redfinData: { sourceUrl: 'https://redfin.com', estimate: 325000, status: 'Off Market', pricePerSqft: 180, photos: [] },
    avmValue: 330000,
    estimatedEquity: 290000,
    equityPct: 87.9,
    mortgageBalance: 40000,
    taxDelinquent: false,
    isVacant: true,
    preForeclosureOverlap: false,
    comps: [],
    lastSyncedAt: '2026-11-01T12:00:00.000Z',
    ...propOverrides,
  };

  return {
    id: 'deal-1',
    userId: 'user-1',
    propertyId: baseProperty.id,
    stage: 'New Probate Lead',
    notes: 'High-equity craftsman near downtown.',
    property: baseProperty,
    createdAt: '2026-11-05T10:00:00.000Z',
    updatedAt: '2026-11-05T10:00:00.000Z',
    ...overrides,
  };
}

test('reconcileDevicePipelineSync marks removed properties NO LONGER AVAILABLE while preserving notes and adding clerk notes', () => {
  const deal = makeDeal();
  const result = reconcileDevicePipelineSync([deal], [
    {
      caseNumber: '2026-PR-4102',
      status: 'no_longer_available',
      docketStage: 'Parcel Sold at Fiduciary Closing',
      clerkNote: {
        id: 'clk-101',
        date: '2026-12-15T16:00:00.000Z',
        author: 'Franklin County Probate Clerk',
        note: 'Fiduciary deed recorded; estate realty closed.',
      },
      updatedAt: '2026-12-15T16:00:00.000Z',
    },
  ]);

  assert.equal(result.changedCount, 1);
  assert.deepEqual(result.unavailableCaseNumbers, ['2026-PR-4102']);
  assert.equal(result.newClerkNotesCount, 1);
  assert.equal(result.deals[0].isNoLongerAvailable, true);
  assert.equal(result.deals[0].property.status, 'no_longer_available');
  assert.equal(result.deals[0].notes, 'High-equity craftsman near downtown.');
  assert.equal(result.deals[0].property.courtClerkNotes?.length, 1);
});

test('reconcileDevicePipelineSync restores archived deals and flags reenteredDeals when parcel re-enters probate', () => {
  const archivedDeal = makeDeal(
    {
      isNoLongerAvailable: true,
      isArchived: true,
      unavailableReason: 'Removed during earlier 11 AM sync',
    },
    { status: 'no_longer_available' }
  );

  const result = reconcileDevicePipelineSync([archivedDeal], [
    {
      caseNumber: '2026-PR-4102',
      status: 'reentered_probate',
      docketStage: 'Re-Entered Active Probate Docket',
      clerkNote: {
        id: 'clk-reentry-1',
        date: '2026-12-15T21:00:00.000Z',
        author: 'County Probate Clerk',
        note: 'Prior contract terminated; court reopened sale order.',
      },
      updatedAt: '2026-12-15T21:00:00.000Z',
    },
  ]);

  assert.equal(result.reenteredDeals.length, 1);
  assert.equal(result.deals[0].isNoLongerAvailable, false);
  assert.equal(result.deals[0].isArchived, false);
  assert.equal(result.deals[0].property.status, 'active');
  assert.ok(result.deals[0].reenteredProbateAt);
});

test('reconcileDevicePipelineSync avoids duplicating clerk notes on repeated sync calls', () => {
  const note = {
    id: 'clk-dedup',
    date: '2026-12-15T11:00:00.000Z',
    author: 'County Clerk',
    note: 'Inventory appraisement filed.',
  };
  const deal = makeDeal({}, { courtClerkNotes: [note] });
  const result = reconcileDevicePipelineSync([deal], [
    {
      caseNumber: '2026-PR-4102',
      status: 'active',
      clerkNote: note,
    },
  ]);

  assert.equal(result.changedCount, 0);
  assert.equal(result.newClerkNotesCount, 0);
  assert.equal(result.deals[0].property.courtClerkNotes?.length, 1);
});
