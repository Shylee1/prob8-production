import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeEmail,
  sanitizeObjectDeep,
  sanitizeSearchQuery,
  sanitizeText,
  sanitizeUrl,
} from './sanitizer';

test('sanitizeText strips script tags, event handlers, SQL statements, and null bytes while keeping clean addresses', () => {
  assert.equal(
    sanitizeText('<script>alert(1)</script>412 Oakcrest Ave'),
    '412 Oakcrest Ave'
  );
  assert.equal(
    sanitizeText('Test\u0000 User onclick=alert(1) javascript:void(0)'),
    'Test User alert(1) void(0)'
  );
  assert.equal(
    sanitizeText('Columbus OH; DROP TABLE properties; --'),
    'Columbus OH;  properties'
  );
  assert.equal(sanitizeSearchQuery('Miami-Dade, FL ${process.env}'), 'Miami-Dade, FL process.env');
  assert.equal(sanitizeEmail('  <b onclick=x>Investor@Prob8.App</b> '), 'investor@prob8.app');
  assert.equal(sanitizeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeUrl('https://prob8.app/research'), 'https://prob8.app/research');
});

test('sanitizeObjectDeep scrubs nested request payloads and drops prototype keys', () => {
  const dirty = JSON.parse('{"__proto__":{"polluted":true},"subject":"<b>Hello</b>","nested":{"note":"<iframe src=x></iframe>Ok"}}');
  const clean = sanitizeObjectDeep(dirty) as Record<string, unknown>;
  assert.equal(clean.subject, 'Hello');
  assert.equal((clean.nested as Record<string, unknown>).note, 'Ok');
  assert.equal(Object.prototype.hasOwnProperty.call(clean, '__proto__'), false);
});
