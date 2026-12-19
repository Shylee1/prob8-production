import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createProb8App } from '../../server.ts';

async function withTestServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createProb8App();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('§2.5 decoupled public site, auth gates, admin-console isolation & /api/engine BFF auth', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. Public marketing routes serve clean HTML with zero app/admin internals
    for (const route of ['/', '/pricing', '/docs', '/legal', '/login']) {
      const resp = await fetch(`${baseUrl}${route}`);
      assert.equal(resp.status, 200, `${route} should return 200`);
      const html = await resp.text();
      assert.ok(!html.includes('admin-console'), `${route} must not reference admin-console`);
      assert.ok(!html.includes('busapower07'), `${route} must not leak founder email`);
      assert.ok(!html.includes('calculateUnderwriting'), `${route} must not leak underwriting logic`);
      assert.ok(!html.includes('/api/engine'), `${route} must not leak engine API paths`);
    }

    // 2. Unauthenticated investor/admin HTML routes redirect 302 -> /login; JSON requests get 401
    for (const route of ['/app', '/internal-admin', '/index.html']) {
      const htmlResp = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
      assert.equal(htmlResp.status, 302, `${route} HTML must redirect unauthenticated users`);
      assert.ok(
        (htmlResp.headers.get('location') || '').startsWith('/login'),
        `${route} must redirect to /login`
      );
      assert.ok(
        (htmlResp.headers.get('x-robots-tag') || '').includes('noindex') || route === '/index.html',
        `${route} must set noindex`
      );

      const jsonResp = await fetch(`${baseUrl}${route}`, {
        headers: { Accept: 'application/json' },
        redirect: 'manual',
      });
      assert.equal(jsonResp.status, 401, `${route} JSON must return 401`);
    }

    // 2b. Standalone Affiliate Portal (/affiliate, /partners) must NOT redirect to Investor /login (§7.2)
    for (const route of ['/affiliate', '/partners']) {
      const affHtml = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
      assert.notEqual(affHtml.status, 302, `${route} must not redirect unauthenticated partners to Investor /login`);
      assert.ok(
        (affHtml.headers.get('x-robots-tag') || '').includes('noindex'),
        `${route} must set noindex`
      );
    }

    // 3. Unauthenticated admin chunk, affiliate chunk, app JS chunks, cron trigger & /api/engine/* blocked
    const adminAssetUnauth = await fetch(`${baseUrl}/assets/admin-console-1234.js`);
    assert.equal(adminAssetUnauth.status, 403);

    const affiliateAssetUnauth = await fetch(`${baseUrl}/assets/affiliate-portal-1234.js`);
    assert.equal(affiliateAssetUnauth.status, 401);

    const appAssetUnauth = await fetch(`${baseUrl}/assets/index-1234.js`);
    assert.equal(appAssetUnauth.status, 401);

    const cronUnauth = await fetch(`${baseUrl}/api/county-sync?tz=ET&slot=11AM+ET`);
    assert.equal(cronUnauth.status, 401);

    const engineUnauth = await fetch(`${baseUrl}/api/engine/underwriting`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs: {} }),
    });
    assert.equal(engineUnauth.status, 401);

    // 4. Register a standard member and verify /api/engine works while /internal-admin stays 403
    const regResp = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `member_${Date.now()}@example.com`,
        password: 'StrongPassword#2026',
        fullName: 'Test Member',
        homeState: 'TX',
        acceptedCompliance: true,
      }),
    });
    assert.equal(regResp.status, 201);
    const regData = (await regResp.json()) as { sessionToken: string };
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.sessionToken}`,
    };

    const uwResp = await fetch(`${baseUrl}/api/engine/underwriting`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        inputs: {
          strategy: 'flip',
          assetClass: 'Single-Family',
          arv: 300000,
          rehabItems: {
            roofAndExterior: 10000,
            kitchenAndBaths: 15000,
            flooringAndPaint: 8000,
            hvacPlumbingElectrical: 7000,
            foundationAndPermits: 5000,
            contingency: 5000,
          },
          wholesaleOrClosingBuffer: 5000,
          assignmentFeeTarget: 10000,
          holdingMonths: 4,
          monthlyHoldingCost: 1500,
          sellingCostPct: 6,
          monthlyRent: 2200,
          annualTaxes: 3000,
          annualInsurance: 1400,
          downPaymentPct: 20,
          interestRatePct: 7,
          loanTermYears: 30,
          refiLtvPct: 75,
          vacancyPct: 5,
          managementPct: 8,
          capexMaintenancePct: 5,
        },
      }),
    });
    assert.equal(uwResp.status, 200);
    const uwJson = (await uwResp.json()) as { ok: boolean; result: { mao70Rule: number } };
    assert.equal(uwJson.ok, true);
    assert.equal(uwJson.result.mao70Rule, 155000);
    assert.equal(uwResp.headers.get('cache-control'), 'no-store, private');

    const memberAdminPage = await fetch(`${baseUrl}/internal-admin`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
      redirect: 'manual',
    });
    assert.equal(memberAdminPage.status, 403);

    const memberAdminAsset = await fetch(`${baseUrl}/assets/admin-console-1234.js`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    assert.equal(memberAdminAsset.status, 403);

    // Investor session must NOT grant access to isolated affiliate portal API (§7.2)
    const investorOnAffiliatePortal = await fetch(`${baseUrl}/api/affiliate/portal/me`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    assert.equal(investorOnAffiliatePortal.status, 401);

    const routeResp = await fetch(`${baseUrl}/api/engine/route-optimize`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        stops: [
          { id: '1', address: 'A', lat: 30.26, lng: -97.74 },
          { id: '2', address: 'B', lat: 30.5, lng: -97.9 },
          { id: '3', address: 'C', lat: 30.27, lng: -97.75 },
        ],
      }),
    });
    assert.equal(routeResp.status, 200);
    const routeJson = (await routeResp.json()) as { ok: boolean; ordered: Array<{ id: string }> };
    assert.equal(routeJson.ordered[1].id, '3');
  });
});
