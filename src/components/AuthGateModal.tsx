import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { fetchCurrentAuthStatus } from '../services/dataService';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { RegisteredUserRecord } from '../types';
import { sanitizeEmail, sanitizeText } from '../utils/sanitizer';
import { US_STATES } from '../utils/usStates';

interface AuthGateModalProps {
  registeredUsers: RegisteredUserRecord[];
  referredByCode?: string;
  initialMode?: 'signin' | 'signup';
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAffiliatePortal: () => void;
  onAuthenticateSuccess: (
    user: RegisteredUserRecord,
    updatedUsers?: RegisteredUserRecord[],
    sessionToken?: string
  ) => void;
}

const WEAK_PLACEHOLDERS = new Set([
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

function checkStrongPasswordClient(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters long.';
  if (WEAK_PLACEHOLDERS.has(pw.toLowerCase())) {
    return 'Choose a unique strong password; placeholder passwords are not permitted.';
  }
  if (!/[a-z]/i.test(pw) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw)) {
    return 'Include both letters and at least one number or symbol.';
  }
  return null;
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  registeredUsers,
  referredByCode,
  initialMode = 'signin',
  isDark,
  onToggleTheme,
  onOpenAffiliatePortal,
  onAuthenticateSuccess,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'founder_claim'>(initialMode);
  const [founderClaimed, setFounderClaimed] = useState<boolean>(true);
  const [founderEmailHint, setFounderEmailHint] = useState<string>('busapower07@gmail.com');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [homeState, setHomeState] = useState('OH');
  const [acceptedCompliance, setAcceptedCompliance] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaStepRequired, setMfaStepRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [installHelpMsg, setInstallHelpMsg] = useState<string | null>(null);
  const { isInstalled, environment, install } = usePWAInstall();

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let active = true;
    void fetchCurrentAuthStatus()
      .then((status) => {
        if (!active) return;
        setFounderClaimed(status.founderClaimed);
        if (status.founderEmailHint) {
          setFounderEmailHint(status.founderEmailHint);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanEmail = sanitizeEmail(mode === 'founder_claim' ? email || founderEmailHint : email);
    const cleanName = sanitizeText(fullName, 120) || cleanEmail.split('@')[0];

    if (!cleanEmail || !cleanEmail.includes('@') || !password) {
      setErrorMsg('Enter both a valid email address and password.');
      return;
    }

    if (mode === 'founder_claim') {
      const pwErr = checkStrongPasswordClient(password);
      if (pwErr) {
        setErrorMsg(pwErr);
        return;
      }
      setIsBusy(true);
      try {
        const resp = await fetch('/api/auth/founder-claim', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password, homeState }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          user?: RegisteredUserRecord;
          sessionToken?: string;
        };
        if (!resp.ok || !data.ok || !data.user) {
          setErrorMsg(data.error || 'Could not claim Founder Admin credentials.');
          return;
        }
        onAuthenticateSuccess(data.user, [data.user, ...registeredUsers], data.sessionToken);
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (!homeState) {
        setErrorMsg('Select your primary US Home State.');
        return;
      }
      if (!acceptedCompliance) {
        setErrorMsg('Accept the state-localized compliance and privacy acknowledgment to create an account.');
        return;
      }
      const pwErr = checkStrongPasswordClient(password);
      if (pwErr) {
        setErrorMsg(pwErr);
        return;
      }

      setIsBusy(true);
      try {
        const resp = await fetch('/api/auth/register', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            password,
            fullName: cleanName,
            homeState,
            acceptedCompliance,
            referredByCode,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          user?: RegisteredUserRecord;
          sessionToken?: string;
        };
        if (!resp.ok || !data.ok || !data.user) {
          setErrorMsg(data.error || 'Unable to create account.');
          return;
        }
        onAuthenticateSuccess(data.user, [data.user, ...registeredUsers], data.sessionToken);
      } finally {
        setIsBusy(false);
      }
      return;
    }

    // Standard server-verified Scrypt Sign In + TOTP / Recovery Code Challenge
    setIsBusy(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          totpCode: mfaCode.trim() || undefined,
          portalScope: 'investor',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        mfaRequired?: boolean;
        user?: RegisteredUserRecord;
        sessionToken?: string;
      };
      if (resp.status === 401 && data.mfaRequired) {
        setMfaStepRequired(true);
        setErrorMsg(data.error || 'Enter your 6-digit 2FA authenticator or recovery code.');
        return;
      }
      if (!resp.ok || !data.ok || !data.user) {
        setErrorMsg(data.error || 'Invalid email or password.');
        return;
      }
      onAuthenticateSuccess(data.user, undefined, data.sessionToken);
    } finally {
      setIsBusy(false);
    }
  };

  const handleInstallClick = async () => {
    const outcome = await install();
    if (outcome === 'guided') {
      setInstallHelpMsg(`${environment.recommendedActionLabel}: ${environment.guidedSteps[0]}`);
    } else if (outcome === 'installed') {
      setInstallHelpMsg('Prob8 added to your home screen / desktop.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FFFFFF] dark:bg-[#050911] px-4 py-16 transition-colors">
      <div className="absolute left-4 right-4 top-4 flex items-center justify-end gap-2">
        <div className="flex items-center gap-2 shrink-0">
          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              data-testid="pwa-install-btn"
              data-agent-action="pwa.install"
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] px-3 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] whitespace-nowrap"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span className="sm:hidden">Install</span>
              <span className="hidden sm:inline">Add to Home Screen</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            data-testid="theme-toggle-btn"
            data-agent-action="theme.toggle"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] text-[#08101C] dark:text-[#8DF4D6]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center space-y-2.5">
          <img
            src="/pwa-512x512.png"
            alt="Prob8 Logo"
            className="mx-auto h-20 w-20 rounded-[22px] shadow-xl shadow-[#050911]/25 ring-1 ring-[#172A46]/20"
          />
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#08101C] dark:text-white">
            Welcome to Prob8
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Nationwide Probate Estate Search, Courthouse Intelligence &amp; Multi-Asset Deal Underwriting.
          </p>
          {referredByCode && (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 px-3 py-1 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
              <Sparkles className="h-3.5 w-3.5" />
              Referred by Partner Code: {referredByCode}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-6 shadow-xl space-y-5">
          {!founderClaimed && mode !== 'founder_claim' && (
            <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-900 dark:text-amber-200 font-medium">
                Initial System Setup: Claim Founder Admin credentials.
              </span>
              <button
                type="button"
                data-testid="founder-claim-open"
                data-agent-action="auth.founder_claim_tab"
                onClick={() => {
                  setMode('founder_claim');
                  setEmail(founderEmailHint);
                  setErrorMsg(null);
                }}
                className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-700"
              >
                Setup Founder
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-1 bg-[#F6F9FA] dark:bg-[#050911]">
            <button
              type="button"
              data-testid="auth-tab-signin"
              data-agent-action="auth.tab_signin"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
              }}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-[#FFFFFF] dark:bg-[#0E1B2E] text-[#08101C] dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              data-testid="auth-tab-signup"
              data-agent-action="auth.tab_signup"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setMfaStepRequired(false);
              }}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-[#FFFFFF] dark:bg-[#0E1B2E] text-[#08101C] dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Create Account
            </button>
          </div>

          {installHelpMsg && (
            <div className="rounded-xl border border-[#0B6B56]/30 dark:border-[#4ECBA8]/35 bg-[#E8FAF4] dark:bg-[#4ECBA8]/10 px-3.5 py-2 text-xs font-medium text-[#0B6B56] dark:text-[#8DF4D6]">
              {installHelpMsg}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'founder_claim' && (
              <div className="rounded-xl border border-[#0B6B56]/30 bg-[#E8FAF4]/60 dark:bg-[#4ECBA8]/10 p-3 text-xs text-[#0B6B56] dark:text-[#8DF4D6]">
                Set your permanent Founder Admin password (<span className="font-mono font-bold">{founderEmailHint}</span>). Passwords are hashed server-side with Scrypt.
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="mt-1 w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#050911] px-3.5 text-sm text-[#08101C] dark:text-white"
                />
              </div>
            )}

            {(mode === 'signup' || mode === 'founder_claim') && (
              <div>
                <label htmlFor="auth-homestate" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                  Home State (Required for Local Discover &amp; Compliance)
                </label>
                <select
                  id="auth-homestate"
                  value={homeState}
                  onChange={(e) => setHomeState(e.target.value)}
                  data-testid="auth-homestate-select"
                  data-agent-action="auth.select_homestate"
                  className="mt-1 w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#050911] px-3 text-sm text-[#08101C] dark:text-white"
                >
                  {US_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.name} ({st.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email Address
              </label>
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#050911] pl-10 pr-3.5 text-sm text-[#08101C] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Password
              </label>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="8+ chars (letters + number/symbol)"
                  className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#050911] pl-10 pr-3.5 text-sm text-[#08101C] dark:text-white"
                />
              </div>
            </div>

            {mode === 'signin' && mfaStepRequired && (
              <div>
                <label htmlFor="auth-mfa" className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <KeyRound className="h-3.5 w-3.5" />
                  2FA Authenticator or Recovery Code
                </label>
                <input
                  id="auth-mfa"
                  type="text"
                  maxLength={16}
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="6-digit code or XXXXX-XXXXX"
                  className="mt-1 w-full h-11 rounded-xl border border-amber-400 bg-[#FFFFFF] dark:bg-[#050911] px-3.5 font-mono text-sm tracking-widest text-[#08101C] dark:text-white"
                />
              </div>
            )}

            {mode === 'signup' && (
              <label className="flex items-start gap-2 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-2.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedCompliance}
                  onChange={(e) => setAcceptedCompliance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#0B6B56]"
                />
                <span>
                  I accept state-localized privacy &amp; TCPA outreach compliance rules for <strong>{homeState}</strong>.
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={isBusy}
              data-testid="auth-submit-btn"
              data-agent-action="auth.submit"
              className="w-full h-11 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] text-sm font-bold text-[#FFFFFF] dark:text-[#050911] hover:bg-[#085443] dark:hover:bg-[#8DF4D6] disabled:opacity-60 transition-colors"
            >
              {isBusy
                ? 'Authenticating...'
                : mode === 'founder_claim'
                  ? 'Initialize Founder Admin Account'
                  : mode === 'signin'
                    ? mfaStepRequired
                      ? 'Verify 2FA & Sign In'
                      : 'Sign In to Prob8'
                    : 'Create Free Tier Account'}
            </button>
          </form>

          <button
            type="button"
            onClick={onOpenAffiliatePortal}
            data-testid="auth-affiliate-portal-btn"
            data-agent-action="auth.open_affiliate_portal"
            className="w-full h-11 rounded-xl border border-[#0B6B56]/30 dark:border-[#4ECBA8]/30 bg-[#E8FAF4] dark:bg-[#4ECBA8]/10 text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#0B6B56]/15 dark:hover:bg-[#4ECBA8]/20 transition-colors"
          >
            Affiliate Partner Portal · Tiered Recurring Program
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6] shrink-0" />
            SOC 2 &amp; ISO 27001 HttpOnly encrypted sessions · Zero client credential storage.
          </p>
        </div>
      </div>
    </div>
  );
};
