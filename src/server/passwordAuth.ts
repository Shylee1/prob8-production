import crypto from 'node:crypto';
import QRCode from 'qrcode';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

const FORBIDDEN_WEAK_PASSWORDS = new Set([
  '123',
  '123456',
  '12345678',
  'password',
  'password123',
  'testuser123!',
  'admin123',
  'prob8123',
  'qwerty123',
]);

export function validateStrongPassword(password: string): { ok: boolean; error?: string } {
  const pw = String(password || '');
  if (pw.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (pw.length > 128) {
    return { ok: false, error: 'Password must not exceed 128 characters.' };
  }
  if (FORBIDDEN_WEAK_PASSWORDS.has(pw.toLowerCase())) {
    return { ok: false, error: 'Choose a unique strong password; common placeholder passwords are forbidden.' };
  }
  const hasLetter = /[a-z]/i.test(pw);
  const hasNumberOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw);
  if (!hasLetter || !hasNumberOrSymbol) {
    return { ok: false, error: 'Password must include both letters and at least one number or symbol.' };
  }
  return { ok: true };
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export function isScryptHash(stored?: string | null): boolean {
  return Boolean(stored && /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/i.test(stored));
}

export function verifyPasswordScrypt(password: string, storedHash?: string | null): boolean {
  if (!password || !storedHash || !isScryptHash(storedHash)) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  const expected = Buffer.from(hexDigest, 'hex');
  const derived = crypto.scryptSync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update(`prob8-mfa-rec:${normalized}`).digest('hex');
}

export function generateRecoveryCodes(count = 8): { plainCodes: string[]; hashes: string[] } {
  const plainCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
    plainCodes.push(formatted);
    hashes.push(hashRecoveryCode(formatted));
  }
  return { plainCodes, hashes };
}

export function consumeRecoveryCode(
  suppliedCode: string,
  storedHashes: string[]
): { matched: boolean; remainingHashes: string[] } {
  const candidateHash = hashRecoveryCode(suppliedCode);
  const candidateBuffer = Buffer.from(candidateHash, 'utf8');
  let idx = -1;
  // Compare every stored recovery hash; do not reveal the matching slot by early exit.
  storedHashes.forEach((storedHash, index) => {
    const storedBuffer = Buffer.from(storedHash, 'utf8');
    const fixedLengthBuffer = Buffer.alloc(candidateBuffer.length);
    storedBuffer.copy(fixedLengthBuffer, 0, 0, candidateBuffer.length);
    const matches = crypto.timingSafeEqual(fixedLengthBuffer, candidateBuffer) &&
      storedBuffer.length === candidateBuffer.length;
    if (matches && idx === -1) idx = index;
  });
  if (idx === -1) return { matched: false, remainingHashes: storedHashes };
  return {
    matched: true,
    remainingHashes: [...storedHashes.slice(0, idx), ...storedHashes.slice(idx + 1)],
  };
}

export async function renderTotpQrSvg(otpauthUrl: string): Promise<string> {
  return QRCode.toString(otpauthUrl, {
    type: 'svg',
    margin: 1,
    width: 192,
    color: { dark: '#08101C', light: '#FFFFFF' },
  });
}
