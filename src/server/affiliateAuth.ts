import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { hashPasswordScrypt, validateStrongPassword, verifyPasswordScrypt } from './passwordAuth.ts';
import { parseCookieHeader } from './securityEngine.ts';
import { sanitizeEmail, sanitizeText } from '../utils/sanitizer.ts';

export const AFFILIATE_SESSION_COOKIE = 'prob8_affiliate_session';
export const IRS_1099_NEC_THRESHOLD_USD = 600;

export interface AffiliateAccountRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  stateOfResidence: string;
  referralCode: string;
  payoutMethod: 'PayPal' | 'ACH Bank Transfer';
  payoutDestination: string;
  taxFormType: 'W-9' | 'W-8BEN';
  signedFullName: string;
  signedStateAgreement: boolean;
  signedFtcDisclosure: boolean;
  signedTaxForm: boolean;
  signedAt: string;
  mfaEnabled: boolean;
  createdAt: string;
}

export interface AffiliateDisputeRecord {
  id: string;
  affiliateId: string;
  partnerEmail: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface AffiliateSessionPayload {
  affiliateId: string;
  email: string;
  referralCode: string;
  issuedAt: number;
  expiresAt: number;
}

const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');

function getAffiliateSigningSecret(): string {
  const explicit = process.env.AFFILIATE_SESSION_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  const base = process.env.SESSION_SECRET?.trim() || EPHEMERAL_FALLBACK;
  return crypto.createHash('sha256').update(`prob8-affiliate-isolated:${base}`).digest('hex');
}

export function issueAffiliateSessionToken(account: AffiliateAccountRecord): string {
  const payload: AffiliateSessionPayload = {
    affiliateId: account.id,
    email: account.email,
    referralCode: account.referralCode,
    issuedAt: Date.now(),
    expiresAt: Date.now() + 7 * 86_400_000,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAffiliateSigningSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAffiliateSessionToken(token: string | undefined): AffiliateSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getAffiliateSigningSecret())
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AffiliateSessionPayload;
    if (!parsed.affiliateId || !parsed.email || parsed.expiresAt < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getAffiliateSessionFromCookieHeader(cookieHeader: string | undefined): AffiliateSessionPayload | null {
  const cookies = parseCookieHeader(cookieHeader);
  return verifyAffiliateSessionToken(cookies[AFFILIATE_SESSION_COOKIE]);
}

export function compute1099NecStatus(input: {
  annualPaidUsd: number;
  pendingOwedUsd: number;
  taxFormType: 'W-9' | 'W-8BEN';
  signedTaxForm: boolean;
}): {
  thresholdUsd: number;
  annualPaidUsd: number;
  projectedAnnualUsd: number;
  progressPct: number;
  requires1099Nec: boolean;
  taxHoldActive: boolean;
  reason: string;
} {
  const annualPaidUsd = Math.max(0, Number(input.annualPaidUsd || 0));
  const pendingOwedUsd = Math.max(0, Number(input.pendingOwedUsd || 0));
  const projectedAnnualUsd = Number((annualPaidUsd + pendingOwedUsd).toFixed(2));
  const requires1099Nec = input.taxFormType === 'W-9' && projectedAnnualUsd >= IRS_1099_NEC_THRESHOLD_USD;
  const taxHoldActive = requires1099Nec && !input.signedTaxForm;
  const progressPct = Math.min(100, Math.round((projectedAnnualUsd / IRS_1099_NEC_THRESHOLD_USD) * 100));
  const reason = taxHoldActive
    ? 'Payout hold active: IRS W-9 required once annual earnings reach $600.'
    : requires1099Nec
      ? '1099-NEC reportable threshold reached — verified W-9 on file.'
      : input.taxFormType === 'W-8BEN'
        ? 'International partner (W-8BEN) — 1099-NEC does not apply.'
        : `$${Math.max(0, IRS_1099_NEC_THRESHOLD_USD - projectedAnnualUsd).toFixed(2)} remaining before $600 1099-NEC reporting threshold.`;

  return {
    thresholdUsd: IRS_1099_NEC_THRESHOLD_USD,
    annualPaidUsd,
    projectedAnnualUsd,
    progressPct,
    requires1099Nec,
    taxHoldActive,
    reason,
  };
}

export async function renderOfflineAffiliateQrSvg(url: string): Promise<string> {
  const safeUrl = url.startsWith('https://') || url.startsWith('http://') ? url.slice(0, 300) : 'https://prob8.app';
  return QRCode.toString(safeUrl, { type: 'svg', margin: 1, width: 220 });
}

export class IsolatedAffiliateAuthStore {
  private accountsByEmail = new Map<string, AffiliateAccountRecord>();
  private accountsByCode = new Map<string, AffiliateAccountRecord>();
  private disputes: AffiliateDisputeRecord[] = [];

  register(input: {
    fullName: string;
    email: string;
    password: string;
    stateOfResidence: string;
    referralCode: string;
    payoutMethod: 'PayPal' | 'ACH Bank Transfer';
    payoutDestination: string;
    taxFormType: 'W-9' | 'W-8BEN';
    signedFullName: string;
    signedStateAgreement: boolean;
    signedFtcDisclosure: boolean;
    signedTaxForm: boolean;
    existingCodes?: string[];
  }): { ok: boolean; error?: string; account?: AffiliateAccountRecord } {
    const email = sanitizeEmail(input.email);
    const fullName = sanitizeText(input.fullName, 120);
    const code = sanitizeText(input.referralCode, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const payoutDestination = sanitizeText(input.payoutDestination, 160);
    const signedFullName = sanitizeText(input.signedFullName, 120);
    const stateOfResidence = sanitizeText(input.stateOfResidence || 'OH', 8).toUpperCase();

    if (!email || !email.includes('@')) return { ok: false, error: 'Valid email address is required.' };
    if (!fullName || fullName.length < 2) return { ok: false, error: 'Full name is required.' };
    if (!code || code.length < 3) return { ok: false, error: 'Referral code must be at least 3 alphanumeric characters.' };
    if (!payoutDestination) return { ok: false, error: 'Payout destination is required.' };
    if (!input.signedStateAgreement || !input.signedFtcDisclosure || !input.signedTaxForm) {
      return { ok: false, error: 'All three compliance attestations (Partner Agreement, FTC Disclosure, W-9/W-8BEN) are required.' };
    }
    if (signedFullName.length < 3) return { ok: false, error: 'Type your full legal name as your electronic signature.' };

    const pwCheck = validateStrongPassword(input.password);
    if (!pwCheck.ok) return { ok: false, error: pwCheck.error || 'Password does not meet security requirements.' };

    if (this.accountsByEmail.has(email)) {
      return { ok: false, error: 'An affiliate account already exists for this email. Sign in instead.' };
    }
    const existingSet = new Set((input.existingCodes || []).map((c) => c.toUpperCase()));
    if (this.accountsByCode.has(code) || existingSet.has(code)) {
      return { ok: false, error: `Referral code "${code}" is already taken. Choose a unique code.` };
    }

    const account: AffiliateAccountRecord = {
      id: `aff-${crypto.randomUUID()}`,
      email,
      fullName,
      passwordHash: hashPasswordScrypt(input.password),
      stateOfResidence,
      referralCode: code,
      payoutMethod: input.payoutMethod === 'ACH Bank Transfer' ? 'ACH Bank Transfer' : 'PayPal',
      payoutDestination,
      taxFormType: input.taxFormType === 'W-8BEN' ? 'W-8BEN' : 'W-9',
      signedFullName,
      signedStateAgreement: true,
      signedFtcDisclosure: true,
      signedTaxForm: true,
      signedAt: new Date().toISOString(),
      mfaEnabled: false,
      createdAt: new Date().toISOString(),
    };
    this.accountsByEmail.set(email, account);
    this.accountsByCode.set(code, account);
    return { ok: true, account };
  }

  authenticate(emailRaw: string, password: string): { ok: boolean; error?: string; account?: AffiliateAccountRecord } {
    const email = sanitizeEmail(emailRaw);
    const account = this.accountsByEmail.get(email);
    if (!account || !verifyPasswordScrypt(password || '', account.passwordHash)) {
      return { ok: false, error: 'Invalid affiliate email or password.' };
    }
    return { ok: true, account };
  }

  getById(id: string): AffiliateAccountRecord | undefined {
    for (const acc of this.accountsByEmail.values()) {
      if (acc.id === id) return acc;
    }
    return undefined;
  }

  getByEmail(email: string): AffiliateAccountRecord | undefined {
    return this.accountsByEmail.get(sanitizeEmail(email));
  }

  isCodeTaken(code: string): boolean {
    return this.accountsByCode.has(code.trim().toUpperCase());
  }

  addDispute(affiliate: AffiliateAccountRecord, subject: string, message: string): AffiliateDisputeRecord {
    const rec: AffiliateDisputeRecord = {
      id: `dsp-${crypto.randomUUID()}`,
      affiliateId: affiliate.id,
      partnerEmail: affiliate.email,
      subject: sanitizeText(subject, 120),
      message: sanitizeText(message, 1500),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.disputes.unshift(rec);
    return rec;
  }

  listDisputesFor(affiliateId: string): AffiliateDisputeRecord[] {
    return this.disputes.filter((d) => d.affiliateId === affiliateId);
  }
}
