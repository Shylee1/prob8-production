import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSignature,
  Link2,
  LogOut,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  AFFILIATE_COOKIE_DAYS,
  AFFILIATE_LIFETIME_FLAT_USD,
  AFFILIATE_PRO_RECURRING_PCT,
  buildStateLocalizedAffiliateAgreement,
} from '../utils/paymentAdapter';
import { formatCurrency } from '../utils/formatters';

interface AffiliateAccountPublic {
  id: string;
  email: string;
  fullName: string;
  stateOfResidence: string;
  referralCode: string;
  payoutMethod: 'PayPal' | 'ACH Bank Transfer';
  payoutDestination: string;
  taxFormType: 'W-9' | 'W-8BEN';
  signedAt: string;
  mfaEnabled: boolean;
}

interface PortalSummary {
  clicks: number;
  signups: number;
  activeProConversions: number;
  lifetimeConversions: number;
  commissionsOwedUsd: number;
  totalPaidUsd: number;
  payoutHistory: Array<{ id: string; paidAt: string; amountUsd: number; method: string; reference?: string }>;
  tax1099: {
    thresholdUsd: number;
    annualPaidUsd: number;
    projectedAnnualUsd: number;
    progressPct: number;
    requires1099Nec: boolean;
    taxHoldActive: boolean;
    reason: string;
  };
  disputes: Array<{ id: string; subject: string; message: string; status: string; createdAt: string }>;
}

const US_JURISDICTIONS = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL',
  'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH',
  'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI',
  'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'INTL',
];

type PortalTab = 'overview' | 'campaigns' | 'assets' | 'payouts' | 'disputes';

export const StandaloneAffiliateShell: React.FC<{
  isDark: boolean;
  onToggleTheme: () => void;
}> = ({ isDark, onToggleTheme }) => {
  const [checking, setChecking] = useState(true);
  const [account, setAccount] = useState<AffiliateAccountPublic | null>(null);
  const [portal, setPortal] = useState<PortalSummary | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [tab, setTab] = useState<PortalTab>('overview');

  // Auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [stateOfResidence, setStateOfResidence] = useState('OH');
  const [referralCode, setReferralCode] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'PayPal' | 'ACH Bank Transfer'>('PayPal');
  const [payoutDestination, setPayoutDestination] = useState('');
  const [taxFormType, setTaxFormType] = useState<'W-9' | 'W-8BEN'>('W-9');
  const [signedStateAgreement, setSignedStateAgreement] = useState(false);
  const [signedFtcDisclosure, setSignedFtcDisclosure] = useState(false);
  const [signedTaxForm, setSignedTaxForm] = useState(false);
  const [signedFullName, setSignedFullName] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Campaign / UTM / QR
  const [utmSource, setUtmSource] = useState('youtube');
  const [utmCampaign, setUtmCampaign] = useState('probate-2026');
  const [utmSubId, setUtmSubId] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrSvg, setQrSvg] = useState<string>('');

  // Dispute form
  const [disputeSubject, setDisputeSubject] = useState('');
  const [disputeMessage, setDisputeMessage] = useState('');
  const [disputeStatus, setDisputeStatus] = useState<string | null>(null);

  const loadPortal = async () => {
    const resp = await fetch('/api/affiliate/portal/me', { credentials: 'include' });
    if (!resp.ok) return;
    const data = (await resp.json()) as { ok?: boolean; account?: AffiliateAccountPublic; portal?: PortalSummary };
    if (data.ok && data.account && data.portal) {
      setAccount(data.account);
      setPortal(data.portal);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/affiliate/auth/me', { credentials: 'include' })
      .then(async (r) => {
        if (!active) return;
        if (r.ok) {
          const data = (await r.json()) as { ok?: boolean; account?: AffiliateAccountPublic };
          if (data.ok && data.account) {
            setAccount(data.account);
            await loadPortal();
          }
        }
      })
      .catch(() => null)
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const campaignUrl = useMemo(() => {
    if (!account) return '';
    const params = new URLSearchParams({ ref: account.referralCode });
    if (utmSource.trim()) params.set('utm_source', utmSource.trim());
    if (utmCampaign.trim()) params.set('utm_campaign', utmCampaign.trim());
    if (utmSubId.trim()) params.set('sub_id', utmSubId.trim());
    return `${window.location.origin}/app?${params.toString()}`;
  }, [account, utmSource, utmCampaign, utmSubId]);

  useEffect(() => {
    if (!campaignUrl || tab !== 'campaigns') return;
    let active = true;
    fetch(`/api/affiliate/portal/qr?url=${encodeURIComponent(campaignUrl)}`, { credentials: 'include' })
      .then(async (r) => {
        if (!r.ok || !active) return;
        const data = (await r.json()) as { svg?: string };
        if (active && data.svg) setQrSvg(data.svg);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [campaignUrl, tab]);

  const agreementPreview = useMemo(
    () =>
      buildStateLocalizedAffiliateAgreement({
        partnerName: fullName || 'Applicant',
        stateOfResidence,
        referralCode: (referralCode || 'PROB8PARTNER').toUpperCase(),
      }),
    [fullName, stateOfResidence, referralCode]
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setBusy(true);
    try {
      if (authMode === 'forgot') {
        await fetch('/api/affiliate/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
          body: JSON.stringify({ email }),
        });
        setAuthNotice('If an affiliate account exists for that email, reset instructions will be sent.');
        return;
      }
      const endpoint = authMode === 'signin' ? '/api/affiliate/auth/login' : '/api/affiliate/auth/register';
      const body =
        authMode === 'signin'
          ? { email, password }
          : {
              fullName,
              email,
              password,
              stateOfResidence,
              referralCode,
              payoutMethod,
              payoutDestination,
              taxFormType,
              signedFullName,
              signedStateAgreement,
              signedFtcDisclosure,
              signedTaxForm,
            };
      const resp = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify(body),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        account?: AffiliateAccountPublic;
      };
      if (!resp.ok || !data.ok || !data.account) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setAccount(data.account);
      await loadPortal();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await fetch('/api/affiliate/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    }).catch(() => null);
    setAccount(null);
    setPortal(null);
    setAuthMode('signin');
    setPassword('');
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    setDisputeStatus(null);
    const resp = await fetch('/api/affiliate/portal/dispute', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ subject: disputeSubject, message: disputeMessage }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !data.ok) {
      setDisputeStatus(data.error || 'Could not submit dispute.');
      return;
    }
    setDisputeSubject('');
    setDisputeMessage('');
    setDisputeStatus('Dispute submitted to Partner Support.');
    await loadPortal();
  };

  const handleExportCsv = () => {
    if (!portal || !account) return;
    const rows = [
      ['Date', 'Amount USD', 'Method', 'Reference'].join(','),
      ...portal.payoutHistory.map((p) => [p.paidAt, p.amountUsd.toFixed(2), p.method, p.reference || ''].join(',')),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prob8-affiliate-ledger-${account.referralCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadQr = () => {
    if (!qrSvg || !account) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prob8-ref-${account.referralCode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#050911] text-[#08101C] dark:text-white flex flex-col">
      {/* Isolated Affiliate Portal Header — never links to Investor Login */}
      <header className="sticky top-0 z-40 border-b border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF]/95 dark:bg-[#050911]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/pwa-192x192.png" alt="Prob8 Partners" className="h-7 w-7 rounded-lg shrink-0" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap">
              Prob8 Partners
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] text-[#08101C] dark:text-[#8DF4D6]"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {account && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-rose-600 dark:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 space-y-6">
        {checking ? (
          <div className="h-48 animate-pulse rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#08101C]" />
        ) : !account ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 shadow-sm space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold flex items-center gap-2">
                <Award className="h-6 w-6 text-[#0B6B56] dark:text-[#8DF4D6]" />
                Affiliate Partner Portal
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Isolated partner session ({AFFILIATE_PRO_RECURRING_PCT}% recurring Pro · ${AFFILIATE_LIFETIME_FLAT_USD} flat Lifetime · {AFFILIATE_COOKIE_DAYS}-day attribution).
              </p>
            </div>

            <div className="grid grid-cols-3 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-1 text-xs font-semibold">
              {(['signin', 'signup', 'forgot'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setAuthMode(m);
                    setAuthError(null);
                    setAuthNotice(null);
                  }}
                  className={`min-h-[40px] rounded-lg transition-colors ${
                    authMode === m
                      ? 'bg-white dark:bg-[#0E1B2E] text-[#08101C] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m === 'signin' ? 'Sign In' : m === 'signup' ? 'Join Program' : 'Reset'}
                </button>
              ))}
            </div>

            {authError && (
              <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {authError}
              </p>
            )}
            {authNotice && (
              <p className="rounded-xl border border-[#0B6B56]/35 bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 px-3.5 py-2.5 text-xs font-medium text-[#0B6B56] dark:text-[#8DF4D6]">
                {authNotice}
              </p>
            )}

            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3.5">
              {authMode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Legal Name"
                    className="h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                  />
                  <select
                    value={stateOfResidence}
                    onChange={(e) => setStateOfResidence(e.target.value)}
                    aria-label="Jurisdiction of residence"
                    className="h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                  >
                    {US_JURISDICTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              )}

              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Partner Email"
                className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
              />

              {authMode !== 'forgot' && (
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 8 chars + letter & number/symbol)"
                  className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                />
              )}

              {authMode === 'signup' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      required
                      type="text"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                      placeholder="Unique Referral Code (e.g. ALEX26)"
                      className="h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm"
                    />
                    <select
                      value={taxFormType}
                      onChange={(e) => setTaxFormType(e.target.value as 'W-9' | 'W-8BEN')}
                      aria-label="IRS Tax Form"
                      className="h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                    >
                      <option value="W-9">US Partner — IRS W-9</option>
                      <option value="W-8BEN">Non-US — IRS W-8BEN</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value as 'PayPal' | 'ACH Bank Transfer')}
                      aria-label="Payout method"
                      className="h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                    >
                      <option value="PayPal">PayPal</option>
                      <option value="ACH Bank Transfer">ACH Bank Transfer</option>
                    </select>
                    <input
                      required
                      type="text"
                      value={payoutDestination}
                      onChange={(e) => setPayoutDestination(e.target.value)}
                      placeholder="PayPal email or ACH routing note"
                      className="h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                    />
                  </div>

                  <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-3 text-[11px] max-h-32 overflow-y-auto whitespace-pre-wrap font-mono text-slate-600 dark:text-slate-300">
                    {agreementPreview}
                  </div>

                  <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    <label className="flex items-start gap-2">
                      <input type="checkbox" checked={signedStateAgreement} onChange={(e) => setSignedStateAgreement(e.target.checked)} className="mt-0.5 accent-[#0B6B56]" />
                      <span>I accept the {stateOfResidence} Affiliate Partner Agreement.</span>
                    </label>
                    <label className="flex items-start gap-2">
                      <input type="checkbox" checked={signedFtcDisclosure} onChange={(e) => setSignedFtcDisclosure(e.target.checked)} className="mt-0.5 accent-[#0B6B56]" />
                      <span>I will include FTC 16 CFR Part 255 material-connection disclosures on all promotions.</span>
                    </label>
                    <label className="flex items-start gap-2">
                      <input type="checkbox" checked={signedTaxForm} onChange={(e) => setSignedTaxForm(e.target.checked)} className="mt-0.5 accent-[#0B6B56]" />
                      <span>I certify my {taxFormType} tax status for annual $600 1099-NEC tracking.</span>
                    </label>
                  </div>

                  <input
                    required
                    type="text"
                    value={signedFullName}
                    onChange={(e) => setSignedFullName(e.target.value)}
                    placeholder="Electronic Signature (Type Full Legal Name)"
                    className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm"
                  />
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] text-sm font-bold text-white dark:text-[#050911] disabled:opacity-60"
              >
                {busy
                  ? 'Processing...'
                  : authMode === 'signin'
                    ? 'Sign In to Partner Portal'
                    : authMode === 'signup'
                      ? 'Create Partner Account'
                      : 'Send Reset Instructions'}
              </button>
            </form>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Dedicated HttpOnly session (`prob8_affiliate_session`) — strictly separate from Investor Login.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Active Partner · {account.stateOfResidence} · Code <span className="font-mono">{account.referralCode}</span>
                </p>
                <h1 className="font-display text-2xl font-bold">{account.fullName}</h1>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {(['overview', 'campaigns', 'assets', 'payouts', 'disputes'] as PortalTab[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold capitalize whitespace-nowrap ${
                      tab === t
                        ? 'bg-[#08101C] dark:bg-[#4ECBA8] text-white dark:text-[#050911]'
                        : 'border border-[#E2EBEB] dark:border-[#172A46] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {tab === 'overview' && portal && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
                    <p className="text-xs text-slate-500">Referral Clicks</p>
                    <p className="font-mono text-2xl font-bold tabular-nums">{portal.clicks}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
                    <p className="text-xs text-slate-500">Free Signups</p>
                    <p className="font-mono text-2xl font-bold tabular-nums">{portal.signups}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
                    <p className="text-xs text-slate-500">Paid Pro / Lifetime</p>
                    <p className="font-mono text-2xl font-bold tabular-nums">
                      {portal.activeProConversions} / {portal.lifetimeConversions}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
                    <p className="text-xs text-slate-500">Owed / Paid</p>
                    <p className="font-mono text-xl font-bold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                      {formatCurrency(portal.commissionsOwedUsd)} / {formatCurrency(portal.totalPaidUsd)}
                    </p>
                  </div>
                </div>

                {/* $600 1099-NEC Annual Threshold Tracker & Tax-Hold Guard */}
                <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold flex items-center gap-1.5">
                      <FileSignature className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                      IRS $600 1099-NEC Annual Threshold Tracker ({account.taxFormType})
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(portal.tax1099.projectedAnnualUsd)} / ${portal.tax1099.thresholdUsd} ({portal.tax1099.progressPct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#172A46]">
                    <div className="h-full bg-[#0B6B56] dark:bg-[#4ECBA8] transition-all" style={{ width: `${portal.tax1099.progressPct}%` }} />
                  </div>
                  <p className={`text-xs ${portal.tax1099.taxHoldActive ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-600 dark:text-slate-400'}`}>
                    {portal.tax1099.reason}
                  </p>
                </section>

                {/* Attribution Timeline */}
                <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-2">
                  <h2 className="text-sm font-bold">Attribution &amp; Commission Timeline</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    1. <strong>?ref={account.referralCode}</strong> cookie set ({AFFILIATE_COOKIE_DAYS}d window) → 2. Free-Tier Signup attributed → 3. Paid Pro ($79/mo → 30% recurring) or Lifetime ($699 → ${AFFILIATE_LIFETIME_FLAT_USD} flat) converted → 4. Refund / chargeback reversal automatically adjusts net owed balance.
                  </p>
                </section>
              </div>
            )}

            {tab === 'campaigns' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Link2 className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    UTM Sub-ID &amp; Campaign Builder
                  </h2>
                  <input value={utmSource} onChange={(e) => setUtmSource(e.target.value)} placeholder="utm_source (e.g. youtube)" className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs" />
                  <input value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} placeholder="utm_campaign" className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs" />
                  <input value={utmSubId} onChange={(e) => setUtmSubId(e.target.value)} placeholder="Optional sub_id" className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs" />
                  <code className="block break-all rounded-xl bg-[#F6F9FA] dark:bg-[#050911] p-3 font-mono text-[11px]">
                    {campaignUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(campaignUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] px-4 text-xs font-bold text-white dark:text-[#050911]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy Campaign URL'}
                  </button>
                </div>

                <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <QrCode className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    Offline SVG QR Code
                  </h2>
                  {qrSvg ? (
                    <div className="flex flex-col items-start gap-3">
                      <img
                        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`}
                        alt="Affiliate referral QR code"
                        className="h-[220px] w-[220px] rounded-xl bg-white p-2 border border-[#E2EBEB]"
                      />
                      <button type="button" onClick={handleDownloadQr} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3.5 text-xs font-semibold">
                        <Download className="h-3.5 w-3.5" />
                        Download SVG QR
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Generating offline SVG QR code...</p>
                  )}
                </div>
              </div>
            )}

            {tab === 'assets' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-2">
                  <h2 className="text-sm font-bold">FTC-Compliant Email Swipe</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
{`Subject: Nationwide probate filings synced twice daily (M-F)

Disclosure: I am an affiliate partner for Prob8 and may earn a commission at no extra cost to you.

If you invest in probate real estate, Prob8 monitors public dockets across 3,143 US counties with built-in multi-strategy underwriting and no credit traps.

Start free: ${campaignUrl || `https://prob8.app/app?ref=${account.referralCode}`}`}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-2">
                  <h2 className="text-sm font-bold">Banner &amp; Social Ad Copy</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
{`Ad Headline: Stop Paying Per-Click Credits for Probate Data
Body: Track 3,143 counties with M–F 11 AM & 4 PM syncs, assessor data, and transparent LOIs. (Affiliate link — I may earn a commission.)`}
                  </p>
                </div>
              </div>
            )}

            {tab === 'payouts' && portal && (
              <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">Monthly Payout Ledger</h2>
                  <button type="button" onClick={handleExportCsv} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold">
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
                {portal.payoutHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No payouts issued yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2EBEB] dark:border-[#172A46] text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Method</th>
                          <th className="py-2">Reference</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2EBEB] dark:divide-[#172A46]">
                        {portal.payoutHistory.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 pr-3 font-mono">{p.paidAt.slice(0, 10)}</td>
                            <td className="py-2 pr-3 font-mono font-bold tabular-nums">{formatCurrency(p.amountUsd)}</td>
                            <td className="py-2 pr-3">{p.method}</td>
                            <td className="py-2 font-mono">{p.reference || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'disputes' && portal && (
              <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
                <h2 className="text-sm font-bold">Payout Dispute Support Desk</h2>
                <form onSubmit={(e) => void handleSubmitDispute(e)} className="space-y-3">
                  <input required value={disputeSubject} onChange={(e) => setDisputeSubject(e.target.value)} placeholder="Subject (e.g. Missing Pro conversion attribution)" className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs" />
                  <textarea required rows={3} value={disputeMessage} onChange={(e) => setDisputeMessage(e.target.value)} placeholder="Describe the referral code, date, or payout discrepancy..." className="w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] p-3 text-xs" />
                  <button type="submit" className="h-10 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] px-4 text-xs font-bold text-white dark:text-[#050911]">
                    Submit Dispute
                  </button>
                </form>
                {disputeStatus && <p className="text-xs font-medium text-[#0B6B56] dark:text-[#8DF4D6]">{disputeStatus}</p>}
                {portal.disputes.length > 0 && (
                  <div className="divide-y divide-[#E2EBEB] dark:divide-[#172A46] border-t border-[#E2EBEB] dark:border-[#172A46] pt-2">
                    {portal.disputes.map((d) => (
                      <div key={d.id} className="py-2 text-xs">
                        <p className="font-semibold">{d.subject} <span className="font-mono text-slate-400">({d.status})</span></p>
                        <p className="text-slate-600 dark:text-slate-400">{d.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
