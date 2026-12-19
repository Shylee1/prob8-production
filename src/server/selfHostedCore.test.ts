import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createProb8App } from '../../server.ts';
import type { PropertyRecord } from '../types.ts';
import {
  STATE_BOUNDING_BOXES,
  autocompleteUsLocations,
  lookupZipOffline,
  resolveUsLocationOffline,
} from './geoIndex/spatialGazetteer.ts';
import {
  buildVault5MapNodes,
  computeBuiltInAvmComps,
  generateMailMergePdf,
  renderSelfHostedMapTileSvg,
} from './mapTilesEngine.ts';

const baseAssessor = {
  assessedValue: 192000,
  landValue: 45000,
  improvementValue: 147000,
  annualTaxes: 2450,
  taxYear: 2026,
  lastSaleDate: '2014-05-11',
  lastSalePrice: 142000,
  zoning: 'R-1',
  parcelClass: 'Residential',
  legalDescription: 'LOT 12 BLK 4 HERITAGE HILLS',
  taxDelinquencyAmount: 0,
  taxHistory: [],
};

const baseListing = {
  sourceUrl: 'https://www.zillow.com/homedetails/sample/1_zpid/',
  estimate: 265000,
  status: 'Off Market',
  photos: [],
};

const SAMPLE_CORPUS: PropertyRecord[] = [
  {
    id: 'prop-okc-test-1',
    apn: 'R14-0012-004',
    address: '412 NW 18th St',
    city: 'Oklahoma City',
    county: 'Oklahoma County',
    state: 'OK',
    zip: '73103',
    lat: 35.4876,
    lng: -97.5204,
    status: 'active',
    propertyType: 'Single-Family',
    beds: 3,
    baths: 2,
    sqft: 1850,
    lotSqft: 7200,
    yearBuilt: 1948,
    probateCaseNumber: 'PB-2026-1041',
    filingDate: '2026-10-01',
    probatePrice: 215000,
    courtName: 'Oklahoma County District Court',
    decedentName: 'Arthur Vance',
    executorName: 'Eleanor Vance',
    executorMailingAddress: '412 NW 18th St, Oklahoma City, OK 73103',
    probateAttorney: 'Miller Probate Law',
    assessorData: baseAssessor,
    zillowData: baseListing,
    redfinData: { ...baseListing, sourceUrl: 'https://www.redfin.com/OK/Oklahoma-City/sample' },
    avmValue: 265000,
    estimatedEquity: 240000,
    equityPct: 90.5,
    mortgageBalance: 25000,
    taxDelinquent: false,
    isVacant: true,
    preForeclosureOverlap: false,
    lastSyncedAt: '2026-12-18T16:00:00.000Z',
    comps: [
      {
        address: '428 NW 19th St',
        soldPrice: 284000,
        soldDate: '2026-11-12',
        sqft: 1900,
        beds: 3,
        baths: 2,
        distanceMiles: 0.3,
        pricePerSqft: 149,
      },
    ],
  },
  {
    id: 'prop-okc-test-2',
    apn: 'R14-0019-008',
    address: '519 NW 17th St',
    city: 'Oklahoma City',
    county: 'Oklahoma County',
    state: 'OK',
    zip: '73103',
    lat: 35.4859,
    lng: -97.5231,
    status: 'active',
    propertyType: 'Single-Family',
    beds: 3,
    baths: 2,
    sqft: 1920,
    lotSqft: 7400,
    yearBuilt: 1952,
    probateCaseNumber: 'PB-2026-1198',
    filingDate: '2026-11-04',
    probatePrice: 229000,
    courtName: 'Oklahoma County District Court',
    decedentName: 'Clara Mercer',
    executorName: 'Harold Mercer',
    executorMailingAddress: '519 NW 17th St, Oklahoma City, OK 73103',
    probateAttorney: 'Vance & Associates',
    assessorData: baseAssessor,
    zillowData: { ...baseListing, estimate: 279000 },
    redfinData: { ...baseListing, estimate: 278000 },
    avmValue: 279000,
    estimatedEquity: 279000,
    equityPct: 100,
    mortgageBalance: 0,
    taxDelinquent: false,
    isVacant: false,
    preForeclosureOverlap: false,
    lastSyncedAt: '2026-12-18T16:00:00.000Z',
    comps: [],
  },
];

async function withTestServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createProb8App();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('§2.4 offline spatialGazetteer resolves all 51 jurisdictions, ZIPs & autocomplete', () => {
  assert.equal(Object.keys(STATE_BOUNDING_BOXES).length, 51);
  assert.ok(STATE_BOUNDING_BOXES.DC);
  assert.ok(STATE_BOUNDING_BOXES.OK);

  const okcZip = lookupZipOffline('73102');
  assert.ok(okcZip);
  assert.equal(okcZip.state, 'OK');
  assert.match(okcZip.city, /Oklahoma/i);

  const austin = resolveUsLocationOffline('Austin, TX');
  assert.equal(austin.state, 'TX');
  assert.equal(austin.city, 'Austin');

  const ac = autocompleteUsLocations('Tulsa');
  assert.ok(ac.some((s) => s.label.includes('Tulsa, OK')));

  const reverse = resolveUsLocationOffline(undefined, 33.4484, -112.074);
  assert.equal(reverse.state, 'AZ');
});

test('§2.4 self-hosted SVG tiles, Vault 5 nodes, USPS pdf-lib & AVM comps work offline', async () => {
  for (const mode of ['roadmap', 'satellite', 'hybrid'] as const) {
    const svg = renderSelfHostedMapTileSvg(mode, 10, 232, 405);
    assert.ok(svg.startsWith('<svg '));
    assert.match(svg, /PROB8 VECTOR z10\/232\/405/);
  }

  const vaultNodes = buildVault5MapNodes();
  assert.ok(vaultNodes.length >= 60);
  assert.equal(vaultNodes[0].vaultScope, 'maps');
  assert.ok(vaultNodes[0].contentSha256.length === 64);

  const pdfBytes = await generateMailMergePdf({
    recipientName: 'Eleanor Vance',
    mailingAddress: '412 NW 18th St',
    city: 'Oklahoma City',
    state: 'OK',
    zip: '73103',
    templateType: 'Probate Sensitive Empathy Letter',
    senderName: 'Marcus Vance Holdings',
  });
  const pdfHeader = Buffer.from(pdfBytes).subarray(0, 5).toString('utf8');
  assert.equal(pdfHeader, '%PDF-');

  const avm = computeBuiltInAvmComps(SAMPLE_CORPUS[0], SAMPLE_CORPUS);
  assert.ok(avm.estimatedArv >= 25000);
  assert.ok(avm.avgPricePerSqft >= 40);
  assert.ok(avm.compsCount >= 2);
});

test('§2.4 self-hosted endpoints run with zero external SaaS network fetches', async () => {
  const originalFetch = globalThis.fetch;
  const externalHostsBlocked: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!urlStr.startsWith('http://127.0.0.1:') && !urlStr.startsWith('http://localhost:')) {
      externalHostsBlocked.push(urlStr);
      throw new Error(`Blocked outbound external API call during §2.4 test: ${urlStr}`);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    await withTestServer(async (baseUrl) => {
      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: `selfhosted_${Date.now()}@example.com`,
          password: 'SelfHosted#2027Strong',
          fullName: 'Local Core Tester',
          homeState: 'OK',
          acceptedCompliance: true,
        }),
      });
      assert.equal(regRes.status, 201);
      const regJson = (await regRes.json()) as { sessionToken?: string };
      assert.ok(regJson.sessionToken);
      const authHeader = { Authorization: `Bearer ${regJson.sessionToken}` };

      const tileRes = await fetch(`${baseUrl}/api/maps/tile/hybrid/10/232/405`);
      assert.equal(tileRes.status, 200);
      assert.match(tileRes.headers.get('content-type') || '', /image\/svg\+xml/);
      const tileSvg = await tileRes.text();
      assert.match(tileSvg, /PROB8 VECTOR/);

      const zipRes = await fetch(`${baseUrl}/api/geo/zip/73102`, { headers: authHeader });
      assert.equal(zipRes.status, 200);
      const zipJson = (await zipRes.json()) as { zip: string; state: string; source: string };
      assert.equal(zipJson.zip, '73102');
      assert.equal(zipJson.state, 'OK');

      const acRes = await fetch(`${baseUrl}/api/geo/autocomplete?q=Austin`, { headers: authHeader });
      assert.equal(acRes.status, 200);
      const acJson = (await acRes.json()) as { ok: boolean; suggestions: Array<{ label: string }> };
      assert.ok(acJson.suggestions.length > 0);

      const vaultRes = await fetch(`${baseUrl}/api/maps/vault-nodes`, { headers: authHeader });
      assert.equal(vaultRes.status, 200);
      const vaultJson = (await vaultRes.json()) as { ok: boolean; totalNodes: number };
      assert.ok(vaultJson.totalNodes >= 60);

      const routeRes = await fetch(`${baseUrl}/api/maps/route-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          stops: [
            { address: '100 Main St, OKC, OK', lat: 35.4676, lng: -97.5164 },
            { address: '200 Classen Blvd, OKC, OK', lat: 35.489, lng: -97.532 },
          ],
        }),
      });
      assert.equal(routeRes.status, 200);
      const routeJson = (await routeRes.json()) as { ok: boolean; legs: unknown[]; totalDistanceMiles: number };
      assert.equal(routeJson.legs.length, 1);
      assert.ok(routeJson.totalDistanceMiles > 0);

      const avmRes = await fetch(`${baseUrl}/api/maps/avm-comps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ property: SAMPLE_CORPUS[0] }),
      });
      assert.equal(avmRes.status, 200);
      const avmJson = (await avmRes.json()) as { ok: boolean; estimatedArv: number };
      assert.ok(avmJson.estimatedArv > 0);

      const esignRes = await fetch(`${baseUrl}/api/documents/esign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          signerName: 'Jane Executor',
          title: 'OK Probate LOI',
          content: 'Purchase price $185,000 cash',
        }),
      });
      assert.equal(esignRes.status, 200);
      const esignJson = (await esignRes.json()) as { ok: boolean; certificateSha256: string };
      assert.equal(esignJson.certificateSha256.length, 64);

      const mailRes = await fetch(`${baseUrl}/api/direct-mail`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          recipientName: 'Eleanor Vance',
          mailingAddress: '412 NW 18th St',
          city: 'Oklahoma City',
          state: 'OK',
          zip: '73103',
        }),
      });
      assert.equal(mailRes.status, 200);
      const mailJson = (await mailRes.json()) as { ok: boolean; pdfBase64?: string };
      assert.ok(mailJson.pdfBase64 && Buffer.from(mailJson.pdfBase64, 'base64').subarray(0, 5).toString('utf8') === '%PDF-');

      const pdfRes = await fetch(`${baseUrl}/api/direct-mail/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ recipientName: 'Eleanor Vance', mailingAddress: '412 NW 18th St' }),
      });
      assert.equal(pdfRes.status, 200);
      assert.match(pdfRes.headers.get('content-type') || '', /application\/pdf/);

      const emailRes = await fetch(`${baseUrl}/api/email/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          toEmail: 'executor@example.com',
          subject: 'Prob8 Direct Correspondence',
          body: 'Respectful probate outreach message.',
        }),
      });
      assert.equal(emailRes.status, 200);
      const emailJson = (await emailRes.json()) as { ok: boolean; queuedInOutbox?: boolean };
      assert.equal(emailJson.ok, true);
    });

    assert.deepEqual(externalHostsBlocked, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
