import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeRecoveryCode,
  generateRecoveryCodes,
  hashPasswordScrypt,
  isScryptHash,
  renderTotpQrSvg,
  validateStrongPassword,
  verifyPasswordScrypt,
} from './passwordAuth';

test('hashPasswordScrypt generates salted scrypt digests and verifies cleanly', () => {
  const hash1 = hashPasswordScrypt('Prob8#Strong2026!');
  const hash2 = hashPasswordScrypt('Prob8#Strong2026!');
  assert.ok(isScryptHash(hash1));
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPasswordScrypt('Prob8#Strong2026!', hash1), true);
  assert.equal(verifyPasswordScrypt('WrongPass99!', hash1), false);
  assert.equal(verifyPasswordScrypt('123', '123'), false);
});

test('validateStrongPassword rejects short and forbidden placeholder passwords', () => {
  assert.equal(validateStrongPassword('123').ok, false);
  assert.equal(validateStrongPassword('TestUser123!').ok, false);
  assert.equal(validateStrongPassword('short7!').ok, false);
  assert.equal(validateStrongPassword('onlyletters').ok, false);
  assert.equal(validateStrongPassword('EstateInvest#99').ok, true);
});

test('generateRecoveryCodes and consumeRecoveryCode enforce single-use codes and render SVG QR', async () => {
  const { plainCodes, hashes } = generateRecoveryCodes(4);
  assert.equal(plainCodes.length, 4);
  assert.equal(hashes.length, 4);

  const firstAttempt = consumeRecoveryCode(plainCodes[0], hashes);
  assert.equal(firstAttempt.matched, true);
  assert.equal(firstAttempt.remainingHashes.length, 3);

  const replayAttempt = consumeRecoveryCode(plainCodes[0], firstAttempt.remainingHashes);
  assert.equal(replayAttempt.matched, false);

  const svg = await renderTotpQrSvg('otpauth://totp/Prob8:test%40prob8.app?secret=JBSWY3DPEHPK3PXP&issuer=Prob8');
  assert.ok(svg.includes('<svg'));
});
