import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runAuthorizedProbateFeed } from './authorizedProbateFeed.ts';
import type { PropertyRecord } from '../types.ts';

const property = (id: string): PropertyRecord => ({
  id, apn: id, address: `${id} Main St`, city: 'Tulsa', state: 'OK',
  county: 'Tulsa', zip: '74103', lat: 36.15, lng: -95.99,
  status: 'active', propertyType: 'Single-Family', beds: 3, baths: 2,
  sqft: 1500, lotSqft: 6000, yearBuilt: 1980, probateCaseNumber: `PB-2026-${id}`,
  filingDate: '2026-12-01', probatePrice: 0, courtName: 'Tulsa County',
  decedentName: 'Sample Estate', executorName: '', executorMailingAddress: '',
  probateAttorney: '', assessorData: {} as PropertyRecord['assessorData'],
  zillowData: {} as PropertyRecord['zillowData'], redfinData: {} as PropertyRecord['redfinData'],
  avmValue: 0, estimatedEquity: 0, equityPct: 0, mortgageBalance: 0,
  taxDelinquent: false, isVacant: false, preForeclosureOverlap: false, comps: [],
  lastSyncedAt: new Date().toISOString(),
});

describe('authorized nationwide probate feed', () => {
  it('paginates and deduplicates the same records for initial/incremental acquisition', async () => {
    const oldUrl = process.env.PROBATE_DATA_API_URL;
    const oldAuth = process.env.PROBATE_DATA_API_AUTHORIZED;
    const oldKey = process.env.PROBATE_DATA_API_KEY;
    const oldFetch = globalThis.fetch;
    process.env.PROBATE_DATA_API_URL = 'https://provider.example/api/probate';
    process.env.PROBATE_DATA_API_AUTHORIZED = 'true';
    process.env.PROBATE_DATA_API_KEY = 'test-key';
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      const parsed = new URL(url);
      const body = parsed.searchParams.get('cursor')
        ? { properties: [property('B')], nextCursor: null }
        : { properties: [property('A'), property('A')], nextCursor: 'page-2' };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

    try {
      const saved: PropertyRecord[] = [];
      const store = { upsertProperties: async (items: PropertyRecord[]) => { saved.push(...items); return saved; } };
      const result = await runAuthorizedProbateFeed(store as never, 'initial');
      assert.equal(result.pagesFetched, 2);
      assert.equal(result.recordsReceived, 3);
      assert.equal(result.recordsUpserted, 2);
      assert.equal(result.duplicateRecords, 1);
      assert.equal(saved.length, 2);
      assert.equal(new URL(urls[0]).searchParams.get('mode'), 'initial');
      assert.equal(new URL(urls[1]).searchParams.get('cursor'), 'page-2');
    } finally {
      globalThis.fetch = oldFetch;
      if (oldUrl === undefined) delete process.env.PROBATE_DATA_API_URL; else process.env.PROBATE_DATA_API_URL = oldUrl;
      if (oldAuth === undefined) delete process.env.PROBATE_DATA_API_AUTHORIZED; else process.env.PROBATE_DATA_API_AUTHORIZED = oldAuth;
      if (oldKey === undefined) delete process.env.PROBATE_DATA_API_KEY; else process.env.PROBATE_DATA_API_KEY = oldKey;
    }
  });

  it('refuses live ingestion without explicit provider authorization', async () => {
    const oldUrl = process.env.PROBATE_DATA_API_URL;
    const oldAuth = process.env.PROBATE_DATA_API_AUTHORIZED;
    process.env.PROBATE_DATA_API_URL = 'https://provider.example/api/probate';
    process.env.PROBATE_DATA_API_AUTHORIZED = 'false';
    try {
      await assert.rejects(() => runAuthorizedProbateFeed({ upsertProperties: async () => [] } as never), /PROBATE_DATA_API_AUTHORIZED=true/);
    } finally {
      if (oldUrl === undefined) delete process.env.PROBATE_DATA_API_URL; else process.env.PROBATE_DATA_API_URL = oldUrl;
      if (oldAuth === undefined) delete process.env.PROBATE_DATA_API_AUTHORIZED; else process.env.PROBATE_DATA_API_AUTHORIZED = oldAuth;
    }
  });
});
