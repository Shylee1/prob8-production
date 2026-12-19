import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePgPoolConfig } from './postgresPool';
import { toDeterministicUuid } from './persistenceStore';

test('parsePgPoolConfig enforces SSL and tight pool limits for Supabase PgBouncer port 6543', () => {
  const cfg = parsePgPoolConfig('postgresql://postgres:secret@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true');
  assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
  assert.equal(cfg.max <= 6, true);
  assert.equal(cfg.connectionTimeoutMillis, 5000);
});

test('parsePgPoolConfig disables SSL automatically only for plain localhost URLs', () => {
  const cfg = parsePgPoolConfig('postgresql://postgres:pass@localhost:5432/prob8');
  assert.equal(cfg.ssl, false);
});

test('toDeterministicUuid preserves valid UUIDs and produces stable v4 UUIDs from strings', () => {
  const existing = '11111111-2222-4333-8444-555555555555';
  assert.equal(toDeterministicUuid(existing), existing);
  const derivedA = toDeterministicUuid('busapower07@gmail.com');
  const derivedB = toDeterministicUuid('busapower07@gmail.com');
  assert.equal(derivedA, derivedB);
  assert.match(derivedA, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
});
