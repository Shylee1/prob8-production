import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SecurityAndAuditEngine,
  generateTotpCode,
  verifyTotpCode,
} from './securityEngine';

test('TOTP MFA enrollment and challenge verification succeed on valid 6-digit token and reject bad tokens', () => {
  const sec = new SecurityAndAuditEngine('test-secret-key-123');

  const { secret, otpauthUrl } = sec.beginMfaEnrollment('investor@prob8.app');
  assert.ok(secret.length >= 16);
  assert.match(otpauthUrl, /^otpauth:\/\/totp\/Prob8:investor%40prob8\.app\?secret=/);

  const validToken = generateTotpCode(secret);
  assert.equal(verifyTotpCode(secret, validToken), true);
  assert.equal(verifyTotpCode(secret, '000000'), validToken === '000000');

  const enabled = sec.verifyAndEnableMfa('investor@prob8.app', validToken);
  assert.equal(enabled.ok, true);
  assert.equal(sec.isMfaEnabled('investor@prob8.app'), true);
  assert.equal(sec.verifyMfaChallenge('investor@prob8.app', validToken), true);
});

test('Rotating HMAC session tokens issue, verify, rotate cleanly, and revoke active sessions', async () => {
  const sec = new SecurityAndAuditEngine('test-secret-key-123');

  const issued = await sec.issueSessionToken({
    userId: 'u-1',
    email: 'busapower07@gmail.com',
    role: 'admin',
    homeState: 'OH',
    ipAddress: '127.0.0.1',
    userAgent: 'TestAgent/1.0',
  });

  const verified = sec.verifySessionToken(issued.token);
  assert.ok(verified);
  assert.equal(verified.email, 'busapower07@gmail.com');
  assert.equal(verified.role, 'admin');

  const rotated = await sec.rotateSessionToken(issued.token);
  assert.ok(rotated);
  assert.equal(sec.verifySessionToken(issued.token), null);
  assert.ok(sec.verifySessionToken(rotated.token));

  await sec.revokeSession('busapower07@gmail.com', rotated.session.sessionId);
  assert.equal(sec.verifySessionToken(rotated.token), null);
});

test('Immutable audit logs and error telemetry capture events cleanly', async () => {
  const sec = new SecurityAndAuditEngine('test-secret-key-123');

  sec.appendAuditLog({
    actorEmail: 'busapower07@gmail.com',
    actorRole: 'admin',
    action: 'admin.county_sync',
    resourceType: 'courthouse_crawler',
    stateCode: 'OH',
    details: { countiesScanned: 88 },
  });
  sec.appendErrorTelemetry({
    source: 'client',
    severity: 'error',
    route: '/discover',
    errorMessage: 'Viewport render test error',
  });

  const logs = await sec.getAuditLogs(10);
  const errors = await sec.getErrorTelemetry(10);

  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, 'admin.county_sync');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].errorMessage, 'Viewport render test error');
});

test('Session signing keys are unpredictable when no shared secret is configured', async () => {
  const first = new SecurityAndAuditEngine();
  const second = new SecurityAndAuditEngine();
  const issued = await first.issueSessionToken({
    userId: 'u-random',
    email: 'random@prob8.app',
    role: 'member',
    ipAddress: '127.0.0.1',
    userAgent: 'TestAgent/1.0',
  });
  assert.equal(second.verifySessionToken(issued.token), null);
});

test('Refresh tokens are single-use and cannot be replayed', async () => {
  const sec = new SecurityAndAuditEngine('test-secret-key-123');
  const issued = await sec.issueSessionToken({
    userId: 'u-refresh',
    email: 'refresh@prob8.app',
    role: 'member',
    ipAddress: '127.0.0.1',
    userAgent: 'TestAgent/1.0',
  });
  const rotated = await sec.rotateRefreshToken(issued.refreshToken, '127.0.0.1', 'TestAgent/1.0');
  assert.ok(rotated);
  assert.equal(await sec.rotateRefreshToken(issued.refreshToken, '127.0.0.1', 'TestAgent/1.0'), null);
  assert.ok(sec.verifySessionToken(rotated.token));
});
