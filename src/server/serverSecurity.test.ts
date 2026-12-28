import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createProb8App } from '../../server.ts';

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

test('§2.1-§2.3 security headers, spoofed header rejection, auth lifecycle, RBAC & audit/telemetry', async () => {
  await withTestServer(async (baseUrl) => {
    // 1. Readiness must fail closed when durable PostgreSQL is not configured.
    const readiness = await fetch(`${baseUrl}/api/health/ready`);
    const readinessBody = (await readiness.json()) as { ok: boolean; status: string; postgresConfigured: boolean };
    assert.equal(readiness.status, 503);
    assert.equal(readinessBody.ok, false);
    assert.equal(readinessBody.status, 'degraded');
    assert.equal(readinessBody.postgresConfigured, false);

    // 2. Unauthenticated checks + CSP headers
    const statusRes = await fetch(`${baseUrl}/api/auth/status`);
    assert.equal(statusRes.status, 200);
    const csp = statusRes.headers.get('content-security-policy') || '';
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(statusRes.headers.get('x-content-type-options'), 'nosniff');

    // Spoofed x-prob8-admin-email header MUST be rejected
    const spoofBootstrap = await fetch(`${baseUrl}/api/workspace/bootstrap`, {
      headers: { 'x-prob8-admin-email': 'busapower07@gmail.com' },
    });
    assert.equal(spoofBootstrap.status, 401);

    const spoofAdminUsers = await fetch(`${baseUrl}/api/users`, {
      headers: { 'x-prob8-admin-email': 'busapower07@gmail.com' },
    });
    assert.equal(spoofAdminUsers.status, 403);

    const unauthSearch = await fetch(`${baseUrl}/api/probate/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Austin, TX' }),
    });
    assert.equal(unauthSearch.status, 401);

    // Passwordless session forgery rejected
    const issueForged = await fetch(`${baseUrl}/api/auth/session/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'founder-admin-001', email: 'busapower07@gmail.com' }),
    });
    assert.equal(issueForged.status, 401);

    // 2. Weak password rejected on register
    const weakReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `weak_${Date.now()}@example.com`,
        password: 'TestUser123!',
        fullName: 'Weak User',
        homeState: 'TX',
        acceptedCompliance: true,
      }),
    });
    assert.equal(weakReg.status, 400);

    // 3. Valid member registration & RBAC check
    const memberEmail = `investor_${Date.now()}@example.com`;
    const memberPass = 'ProbateStrong#2027';
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: memberEmail,
        password: memberPass,
        fullName: 'Jane Investor',
        homeState: 'TX',
        acceptedCompliance: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = (await regRes.json()) as {
      ok: boolean;
      sessionToken: string;
      refreshToken: string;
    };
    assert.equal(regData.ok, true);
    assert.ok(regData.sessionToken);
    assert.ok(regData.refreshToken);

    // Member cannot access admin audit logs or assign vip_lifetime
    const memberAudit = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    assert.equal(memberAudit.status, 403);

    const memberVipCheckout = await fetch(`${baseUrl}/api/checkout/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.sessionToken}`,
      },
      body: JSON.stringify({ plan: 'vip_lifetime', userEmail: memberEmail, grossUsd: 0 }),
    });
    assert.equal(memberVipCheckout.status, 403);

    const memberProCheckout = await fetch(`${baseUrl}/api/checkout/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.sessionToken}`,
      },
      body: JSON.stringify({ plan: 'pro', userEmail: memberEmail }),
    });
    assert.equal(memberProCheckout.status, 503);
    const blockedCheckout = (await memberProCheckout.json()) as { ok: boolean; error: string };
    assert.equal(blockedCheckout.ok, false);
    assert.match(blockedCheckout.error, /No subscription or payment was created/);

    // Refresh token rotation invalidates prior refresh token
    const refresh1 = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    assert.equal(refresh1.status, 200);
    const refresh1Data = (await refresh1.json()) as { sessionToken: string; refreshToken: string };
    assert.notEqual(refresh1Data.refreshToken, regData.refreshToken);

    const refreshReplay = await fetch(`${baseUrl}/api/auth/session/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    assert.equal(refreshReplay.status, 401);

    // Telemetry capture + authenticated search works
    const errRes = await fetch(`${baseUrl}/api/telemetry/errors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${refresh1Data.sessionToken}`,
      },
      body: JSON.stringify({
        source: 'client',
        severity: 'error',
        route: '/discover',
        errorMessage: 'Unit test telemetry exception',
      }),
    });
    assert.equal(errRes.status, 201);
    const errJson = (await errRes.json()) as { ok: boolean; id: string };

    // 4. First-run founder-claim -> 201 once, 409 on replay -> admin audit & error resolution
    const founderPass = 'FounderStrong#2027!';
    const claim1 = await fetch(`${baseUrl}/api/auth/founder-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'busapower07@gmail.com', password: founderPass, homeState: 'OH' }),
    });
    assert.equal(claim1.status, 201);
    const claim1Data = (await claim1.json()) as { ok: boolean; sessionToken: string };
    assert.ok(claim1Data.sessionToken);

    const claim2 = await fetch(`${baseUrl}/api/auth/founder-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'busapower07@gmail.com', password: founderPass, homeState: 'OH' }),
    });
    assert.equal(claim2.status, 409);

    const auditLogsRes = await fetch(`${baseUrl}/api/admin/audit-logs?limit=25`, {
      headers: { Authorization: `Bearer ${claim1Data.sessionToken}` },
    });
    assert.equal(auditLogsRes.status, 200);
    const auditJson = (await auditLogsRes.json()) as { logs: Array<{ action: string }> };
    assert.ok(auditJson.logs.some((l) => l.action === 'auth.founder_claimed'));
    assert.ok(auditJson.logs.some((l) => l.action === 'auth.register'));

    const errListRes = await fetch(`${baseUrl}/api/admin/error-telemetry?limit=25`, {
      headers: { Authorization: `Bearer ${claim1Data.sessionToken}` },
    });
    assert.equal(errListRes.status, 200);
    const errList = (await errListRes.json()) as { errors: Array<{ id: string }> };
    assert.ok(errList.errors.some((e) => e.id === errJson.id));

    const resolveRes = await fetch(`${baseUrl}/api/admin/error-telemetry/${errJson.id}/resolve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${claim1Data.sessionToken}` },
    });
    assert.equal(resolveRes.status, 200);
  });
});
