import crypto from 'node:crypto';
import type { SystemAuditLogRecord, SystemErrorTelemetryRecord } from '../types.ts';
import { getSystemSettingPg, isPostgresConfigured, queryPg, setSystemSettingPg } from './postgresPool.ts';
import { toDeterministicUuid } from './persistenceStore.ts';

import { consumeRecoveryCode, generateRecoveryCodes, renderTotpQrSvg } from './passwordAuth.ts';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const UUID_REGEX = /^[0-9a-f-]{36}$/i;

function timingSafeHexEqual(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;
  return crypto.timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

export interface ActiveSessionRecord {
  sessionId: string;
  userId: string;
  email: string;
  role: 'admin' | 'member';
  portalScope?: 'investor' | 'affiliate' | 'admin';
  homeState?: string;
  refreshTokenHash?: string;
  ipAddress: string;
  userAgent: string;
  issuedAt: string;
  lastRotatedAt: string;
  expiresAt: string;
  revoked: boolean;
}

interface SecurityStoreState {
  mfaSecrets: Record<
    string,
    { secret: string; enabled: boolean; verifiedAt?: string; recoveryCodesHashes?: string[] }
  >;
  sessions: ActiveSessionRecord[];
  auditLogs: SystemAuditLogRecord[];
  errorTelemetry: SystemErrorTelemetryRecord[];
}

export function parseCookieHeader(cookieHeader?: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function generateTotpCode(secret: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  secret: string,
  token: string,
  timestampMs = Date.now(),
  windowSteps = 1
): boolean {
  const cleanToken = String(token || '').replace(/\D/g, '');
  if (cleanToken.length !== 6) return false;
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = generateTotpCode(secret, timestampMs + delta * 30_000);
    if (
      expected.length === cleanToken.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(cleanToken))
    ) {
      return true;
    }
  }
  return false;
}

export class SecurityAndAuditEngine {
  private signingKey: string;
  private readonly hasExplicitSigningKey: boolean;
  private secretLoadedFromPg = false;
  private revokedSessionIds = new Set<string>();
  private state: SecurityStoreState;

  constructor(signingKey?: string) {
    const configuredKey = signingKey || process.env.PROB8_SESSION_SECRET?.trim();
    this.hasExplicitSigningKey = Boolean(configuredKey);
    // Never derive a production signing key from a predictable path or constant.
    this.signingKey = configuredKey || crypto.randomBytes(32).toString('hex');
    this.state = {
      mfaSecrets: {},
      sessions: [],
      auditLogs: [],
      errorTelemetry: [],
    };
  }

  async ensureSharedSigningKey(): Promise<string> {
    if (this.secretLoadedFromPg) return this.signingKey;
    if (!isPostgresConfigured()) {
      if (process.env.NODE_ENV === 'production' && !this.hasExplicitSigningKey) {
        throw new Error('Production authentication requires PROB8_SESSION_SECRET when PostgreSQL session storage is unavailable.');
      }
      this.secretLoadedFromPg = true;
      return this.signingKey;
    }
    const saved = await getSystemSettingPg<{ sessionSecret?: string }>('security_session_secret');
    if (saved?.sessionSecret) {
      this.signingKey = saved.sessionSecret;
    } else if (!this.hasExplicitSigningKey) {
      const generated = crypto.randomBytes(32).toString('hex');
      this.signingKey = generated;
      await setSystemSettingPg(
        'security_session_secret',
        { sessionSecret: generated },
        { isSecret: true, updatedBy: 'security_engine' }
      );
    }
    this.secretLoadedFromPg = true;
    return this.signingKey;
  }

  // --- Short-lived rotating HMAC session tokens + hashed refresh tokens (SOC 2 Access Control) ---
  async issueSessionToken(params: {
    userId: string;
    email: string;
    role: 'admin' | 'member';
    portalScope?: 'investor' | 'affiliate' | 'admin';
    homeState?: string;
    ipAddress: string;
    userAgent: string;
    ttlMinutes?: number;
  }): Promise<{ token: string; refreshToken: string; session: ActiveSessionRecord }> {
    await this.ensureSharedSigningKey();
    const now = Date.now();
    const ttlMs = (params.ttlMinutes ?? 30) * 60_000;
    const sessionId = `sess-${crypto.randomBytes(12).toString('hex')}`;
    const rawRefresh = `${sessionId}.${crypto.randomBytes(24).toString('base64url')}`;
    const refreshTokenHash = crypto.createHash('sha256').update(rawRefresh).digest('hex');

    const session: ActiveSessionRecord = {
      sessionId,
      userId: params.userId,
      email: params.email.toLowerCase(),
      role: params.role,
      portalScope: params.portalScope || (params.role === 'admin' ? 'admin' : 'investor'),
      homeState: params.homeState,
      refreshTokenHash,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent.slice(0, 160),
      issuedAt: new Date(now).toISOString(),
      lastRotatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMs).toISOString(),
      revoked: false,
    };
    this.state.sessions = [
      session,
      ...this.state.sessions.filter((s) => Date.parse(s.expiresAt) > now).slice(0, 400),
    ];

    if (isPostgresConfigured()) {
      const persisted = await queryPg(
        `INSERT INTO public.user_sessions (
           session_id, user_id, email, role, portal_scope, home_state,
           refresh_token_hash, ip_address, user_agent, issued_at, last_rotated_at, expires_at, revoked
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, FALSE)
         ON CONFLICT (session_id) DO NOTHING
         RETURNING session_id`,
        [
          session.sessionId,
          toDeterministicUuid(session.userId || session.email),
          session.email,
          session.role,
          session.portalScope,
          session.homeState || null,
          refreshTokenHash,
          session.ipAddress,
          session.userAgent,
          session.issuedAt,
          session.lastRotatedAt,
          session.expiresAt,
        ]
      );
      if (!persisted || persisted.rowCount !== 1) {
        throw new Error('Session could not be durably persisted; refusing to issue an untracked session token.');
      }
    }

    return { token: this.signSessionPayload(session), refreshToken: rawRefresh, session };
  }

  private signSessionPayload(session: ActiveSessionRecord): string {
    const payloadObj = {
      sid: session.sessionId,
      uid: session.userId,
      email: session.email,
      role: session.role,
      scope: session.portalScope || 'investor',
      exp: Date.parse(session.expiresAt),
    };
    const b64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const sig = crypto.createHmac('sha256', this.signingKey).update(b64).digest('base64url');
    return `${b64}.${sig}`;
  }

  verifySessionToken(token?: string | null): ActiveSessionRecord | null {
    if (!token || !token.includes('.')) return null;
    const [b64, sig] = token.split('.', 2);
    if (!b64 || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', this.signingKey).update(b64).digest('base64url');
    if (
      sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as {
        sid: string;
        uid: string;
        email: string;
        role: 'admin' | 'member';
        scope?: 'investor' | 'affiliate' | 'admin';
        exp: number;
      };
      if (!payload.exp || payload.exp < Date.now()) return null;
      if (this.revokedSessionIds.has(payload.sid)) return null;
      const stored = this.state.sessions.find((s) => s.sessionId === payload.sid);
      if (stored) {
        if (stored.revoked || Date.parse(stored.expiresAt) < Date.now()) return null;
        return stored;
      }
      // Across independent Vercel Lambdas, HMAC-verified claims authenticate cleanly even on cold starts
      return {
        sessionId: payload.sid,
        userId: payload.uid,
        email: payload.email,
        role: payload.role,
        portalScope: payload.scope || 'investor',
        ipAddress: 'verified',
        userAgent: 'verified',
        issuedAt: new Date(payload.exp - 30 * 60_000).toISOString(),
        lastRotatedAt: new Date().toISOString(),
        expiresAt: new Date(payload.exp).toISOString(),
        revoked: false,
      };
    } catch {
      return null;
    }
  }

  async verifySessionTokenAsync(token?: string | null): Promise<ActiveSessionRecord | null> {
    await this.ensureSharedSigningKey();
    const verified = this.verifySessionToken(token);
    if (!verified) return null;
    if (isPostgresConfigured()) {
      const res = await queryPg<{ revoked: boolean; expires_at: string }>(
        'SELECT revoked, expires_at FROM public.user_sessions WHERE session_id = $1 LIMIT 1',
        [verified.sessionId]
      ).catch(() => null);
      const row = res?.rows[0];
      // Database-backed sessions fail closed: a missing row or unavailable DB is not a valid session.
      if (!row || row.revoked || Date.parse(row.expires_at) <= Date.now()) {
        this.revokedSessionIds.add(verified.sessionId);
        return null;
      }
    }
    return verified;
  }

  async rotateSessionToken(token: string): Promise<{ token: string; refreshToken: string; session: ActiveSessionRecord } | null> {
    const current = await this.verifySessionTokenAsync(token);
    if (!current) return null;
    if (isPostgresConfigured()) {
      const revoked = await queryPg(
        'UPDATE public.user_sessions SET revoked = TRUE WHERE session_id = $1 AND revoked = FALSE RETURNING session_id',
        [current.sessionId]
      ).catch(() => null);
      if (!revoked || revoked.rowCount !== 1) return null;
    }
    current.revoked = true;
    this.revokedSessionIds.add(current.sessionId);
    return this.issueSessionToken({
      userId: current.userId,
      email: current.email,
      role: current.role,
      portalScope: current.portalScope,
      homeState: current.homeState,
      ipAddress: current.ipAddress,
      userAgent: current.userAgent,
    });
  }

  async rotateRefreshToken(
    refreshToken: string,
    ipAddress: string,
    userAgent: string
  ): Promise<{ token: string; refreshToken: string; session: ActiveSessionRecord } | null> {
    if (!refreshToken || !refreshToken.includes('.')) return null;
    await this.ensureSharedSigningKey();
    const sessionId = refreshToken.split('.', 1)[0];
    if (!sessionId || this.revokedSessionIds.has(sessionId)) return null;
    const suppliedHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    if (isPostgresConfigured()) {
      // Atomic compare-and-revoke prevents two concurrent refreshes from both succeeding.
      const result = await queryPg<{
        user_id: string;
        email: string;
        role: 'admin' | 'member';
        portal_scope: 'investor' | 'affiliate' | 'admin';
        home_state: string | null;
      }>(
        'UPDATE public.user_sessions SET revoked = TRUE ' +
        'WHERE session_id = $1 AND refresh_token_hash = $2 AND revoked = FALSE AND expires_at > now() ' +
        'RETURNING user_id, email, role, portal_scope, home_state',
        [sessionId, suppliedHash]
      ).catch(() => null);
      const row = result?.rows[0];
      if (!row) return null;
      this.revokedSessionIds.add(sessionId);
      return this.issueSessionToken({
        userId: String(row.user_id || row.email),
        email: row.email,
        role: row.role === 'admin' ? 'admin' : 'member',
        portalScope: row.portal_scope || 'investor',
        homeState: row.home_state || undefined,
        ipAddress,
        userAgent,
      });
    }

    const mem = this.state.sessions.find((s) => s.sessionId === sessionId);
    if (!mem || mem.revoked || !mem.refreshTokenHash || !timingSafeHexEqual(mem.refreshTokenHash, suppliedHash)) return null;
    mem.revoked = true;
    this.revokedSessionIds.add(mem.sessionId);
    return this.issueSessionToken({
      userId: mem.userId,
      email: mem.email,
      role: mem.role,
      portalScope: mem.portalScope,
      homeState: mem.homeState,
      ipAddress,
      userAgent,
    });
  }
  listUserSessions(email: string): ActiveSessionRecord[] {
    const target = email.trim().toLowerCase();
    const now = Date.now();
    return this.state.sessions.filter(
      (s) => s.email === target && !s.revoked && !this.revokedSessionIds.has(s.sessionId) && Date.parse(s.expiresAt) > now
    );
  }

  async revokeSession(email: string, sessionId: string): Promise<boolean> {
    const target = email.trim().toLowerCase();
    let changed = false;
    if (isPostgresConfigured()) {
      const result = sessionId === 'ALL'
        ? await queryPg(
            'UPDATE public.user_sessions SET revoked = TRUE WHERE lower(email) = $1 AND revoked = FALSE RETURNING session_id',
            [target]
          ).catch(() => null)
        : await queryPg(
            'UPDATE public.user_sessions SET revoked = TRUE WHERE lower(email) = $1 AND session_id = $2 AND revoked = FALSE RETURNING session_id',
            [target, sessionId]
          ).catch(() => null);
      if (!result) throw new Error('Session revocation could not be persisted; refusing to report success.');
      changed = result.rowCount > 0;
    }
    this.state.sessions = this.state.sessions.map((s) => {
      if (s.email === target && (sessionId === 'ALL' || s.sessionId === sessionId)) {
        changed = true;
        this.revokedSessionIds.add(s.sessionId);
        return { ...s, revoked: true };
      }
      return s;
    });
    if (sessionId !== 'ALL') this.revokedSessionIds.add(sessionId);
    return changed;
  }

  // --- RFC 6238 TOTP Multi-Factor Authentication + Single-Use Recovery Codes ---
  beginMfaEnrollment(email: string): { secret: string; otpauthUrl: string } {
    const key = email.trim().toLowerCase();
    const secret = generateTotpSecret();
    this.state.mfaSecrets[key] = { secret, enabled: false };
    if (isPostgresConfigured()) {
      void queryPg(
        'UPDATE public.profiles SET mfa_secret_encrypted = $2, mfa_enabled = FALSE WHERE lower(email) = $1',
        [key, secret]
      ).catch(() => null);
    }
    const issuer = encodeURIComponent('Prob8');
    const account = encodeURIComponent(key);
    return {
      secret,
      otpauthUrl: `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`,
    };
  }

  async beginMfaEnrollmentWithQr(email: string): Promise<{ secret: string; otpauthUrl: string; qrSvg: string }> {
    const base = this.beginMfaEnrollment(email);
    const qrSvg = await renderTotpQrSvg(base.otpauthUrl);
    return { ...base, qrSvg };
  }

  verifyAndEnableMfa(email: string, code: string): { ok: boolean; error?: string; recoveryCodes?: string[] } {
    const key = email.trim().toLowerCase();
    const entry = this.state.mfaSecrets[key];
    if (!entry) {
      return { ok: false, error: 'Start MFA enrollment first.' };
    }
    if (!verifyTotpCode(entry.secret, code)) {
      return { ok: false, error: 'Invalid 6-digit authenticator code.' };
    }
    const { plainCodes, hashes } = generateRecoveryCodes(8);
    entry.enabled = true;
    entry.verifiedAt = new Date().toISOString();
    entry.recoveryCodesHashes = hashes;
    if (isPostgresConfigured()) {
      void queryPg(
        'UPDATE public.profiles SET mfa_enabled = TRUE, recovery_codes_hashes = $2::jsonb WHERE lower(email) = $1',
        [key, JSON.stringify(hashes)]
      ).catch(() => null);
    }
    return { ok: true, recoveryCodes: plainCodes };
  }

  verifyMfaChallenge(email: string, code: string): boolean {
    const entry = this.state.mfaSecrets[email.trim().toLowerCase()];
    if (!entry || !entry.enabled) return true;
    if (verifyTotpCode(entry.secret, code)) return true;
    if (entry.recoveryCodesHashes && entry.recoveryCodesHashes.length > 0) {
      const recovery = consumeRecoveryCode(code, entry.recoveryCodesHashes);
      if (recovery.matched) {
        entry.recoveryCodesHashes = recovery.remainingHashes;
        if (isPostgresConfigured()) {
          void queryPg(
            'UPDATE public.profiles SET recovery_codes_hashes = $2::jsonb WHERE lower(email) = $1',
            [email.trim().toLowerCase(), JSON.stringify(recovery.remainingHashes)]
          ).catch(() => null);
        }
        return true;
      }
    }
    return false;
  }

  async verifyMfaChallengeAsync(email: string, code?: string): Promise<{ ok: boolean; mfaRequired?: boolean }> {
    const key = email.trim().toLowerCase();
    let entry = this.state.mfaSecrets[key];
    if (!entry && isPostgresConfigured()) {
      const res = await queryPg<{
        mfa_enabled: boolean;
        mfa_secret_encrypted: string | null;
        recovery_codes_hashes: string[] | null;
      }>(
        'SELECT mfa_enabled, mfa_secret_encrypted, recovery_codes_hashes FROM public.profiles WHERE lower(email) = $1 LIMIT 1',
        [key]
      ).catch(() => null);
      const row = res?.rows[0];
      if (row?.mfa_enabled && row.mfa_secret_encrypted) {
        entry = {
          secret: row.mfa_secret_encrypted,
          enabled: true,
          recoveryCodesHashes: Array.isArray(row.recovery_codes_hashes) ? row.recovery_codes_hashes : [],
        };
        this.state.mfaSecrets[key] = entry;
      }
    }
    if (!entry || !entry.enabled) return { ok: true };
    if (!code?.trim()) return { ok: false, mfaRequired: true };
    const matched = this.verifyMfaChallenge(key, code);
    return matched ? { ok: true } : { ok: false, mfaRequired: true };
  }

  disableMfa(email: string): void {
    const key = email.trim().toLowerCase();
    delete this.state.mfaSecrets[key];
    if (isPostgresConfigured()) {
      void queryPg(
        `UPDATE public.profiles SET mfa_enabled = FALSE, mfa_secret_encrypted = NULL, recovery_codes_hashes = '[]'::jsonb WHERE lower(email) = $1`,
        [key]
      ).catch(() => null);
    }
  }

  isMfaEnabled(email: string): boolean {
    return Boolean(this.state.mfaSecrets[email.trim().toLowerCase()]?.enabled);
  }

  // --- Immutable Append-Only SOC 2 / ISO 27001 Audit Trail ---
  appendAuditLog(entry: Omit<SystemAuditLogRecord, 'id' | 'createdAt'>): SystemAuditLogRecord {
    const record: SystemAuditLogRecord = {
      id: `aud-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.state.auditLogs = [record, ...this.state.auditLogs].slice(0, 5000);

    if (isPostgresConfigured()) {
      void queryPg(
        `INSERT INTO public.system_audit_logs (
           actor_email, actor_role, action, resource_type, resource_id,
           ip_address, state_code, details, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
        [
          record.actorEmail,
          record.actorRole,
          record.action,
          record.resourceType,
          record.resourceId || null,
          record.ipAddress || null,
          record.stateCode || null,
          JSON.stringify(record.details || {}),
          record.createdAt,
        ]
      ).catch(() => null);
    }
    return record;
  }

  async getAuditLogs(limit = 200): Promise<SystemAuditLogRecord[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.system_audit_logs ORDER BY created_at DESC LIMIT $1',
        [Math.min(500, limit)]
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        return res.rows.map((r) => ({
          id: String(r.id),
          actorEmail: String(r.actor_email),
          actorRole: String(r.actor_role),
          action: String(r.action),
          resourceType: String(r.resource_type),
          resourceId: r.resource_id ? String(r.resource_id) : undefined,
          ipAddress: r.ip_address ? String(r.ip_address) : undefined,
          stateCode: r.state_code ? String(r.state_code) : undefined,
          details: (r.details as Record<string, unknown>) || {},
          createdAt: String(r.created_at),
        }));
      }
    }
    return this.state.auditLogs.slice(0, limit);
  }

  // --- Client / Server Error Telemetry Capture ---
  appendErrorTelemetry(
    entry: Omit<SystemErrorTelemetryRecord, 'id' | 'resolved' | 'createdAt'>
  ): SystemErrorTelemetryRecord {
    const record: SystemErrorTelemetryRecord = {
      id: `err-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      ...entry,
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    this.state.errorTelemetry = [record, ...this.state.errorTelemetry].slice(0, 1000);

    if (isPostgresConfigured()) {
      void queryPg(
        `INSERT INTO public.system_error_telemetry (
           source, severity, route, error_message, stack_trace, user_email, metadata, resolved, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, FALSE, $8)`,
        [
          record.source,
          record.severity,
          record.route,
          record.errorMessage,
          record.stackTrace || null,
          record.userEmail || null,
          JSON.stringify(record.metadata || {}),
          record.createdAt,
        ]
      ).catch(() => null);
    }
    return record;
  }

  async getErrorTelemetry(limit = 200): Promise<SystemErrorTelemetryRecord[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.system_error_telemetry ORDER BY created_at DESC LIMIT $1',
        [Math.min(500, limit)]
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        return res.rows.map((r) => ({
          id: String(r.id),
          source: (r.source as SystemErrorTelemetryRecord['source']) || 'server',
          severity: (r.severity as SystemErrorTelemetryRecord['severity']) || 'error',
          route: String(r.route || '/'),
          errorMessage: String(r.error_message || ''),
          stackTrace: r.stack_trace ? String(r.stack_trace) : undefined,
          userEmail: r.user_email ? String(r.user_email) : undefined,
          metadata: (r.metadata as Record<string, unknown>) || {},
          resolved: Boolean(r.resolved),
          createdAt: String(r.created_at),
        }));
      }
    }
    return this.state.errorTelemetry.slice(0, limit);
  }

  resolveErrorTelemetry(id: string): void {
    this.state.errorTelemetry = this.state.errorTelemetry.map((e) =>
      e.id === id ? { ...e, resolved: true } : e
    );
    if (isPostgresConfigured() && UUID_REGEX.test(id)) {
      void queryPg('UPDATE public.system_error_telemetry SET resolved = TRUE WHERE id = $1', [
        id,
      ]).catch(() => null);
    }
  }
}
