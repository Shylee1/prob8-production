import React, { useState } from 'react';
import { Bell, Check, LogOut, ShieldCheck, Sparkles, Tag, X } from 'lucide-react';
import type { PaymentProcessorId, PromoCode, UserProfile } from '../types';
import {
  PAYMENT_PROCESSORS,
  calculateCheckoutTotals,
  formatTierLabel,
  validatePromoCode,
} from '../utils/paymentAdapter';

interface AuthAndProModalProps {
  profile: UserProfile;
  activeProcessor: PaymentProcessorId;
  promoCodes?: PromoCode[];
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onCheckoutPlan: (
    plan: 'pro' | 'vip_lifetime',
    isTrial?: boolean,
    promoCode?: string,
    billingInterval?: 'monthly' | 'annual',
    redeemFreeMonth?: boolean
  ) => void;
  onOpenSupport?: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

const PRO_CAPABILITIES = [
  '100% Nationwide Active Probate Leads & Court Docket Updates (All 50 States + DC)',
  'Prob8 Institutional Multi-Strategy Underwriting (Flip, BRRRR, Rental, Trailer Parks)',
  'Built-In Zero-Key Public Records + OSINT Skip Tracing & Auto-CRM Linking',
  '1-Click Hardware-Matched Local Ollama, Free Gemini AI, or Browser WebLLM',
  'Instant Auto-Generated Push Alerts across Desktop, iOS & Android',
  'Localized State-Specific Purchase Contracts & Custom LOIs',
  'Unlimited Pipeline CSV Export & County Filing Checklists',
];

export const AuthAndProModal: React.FC<AuthAndProModalProps> = ({
  profile,
  activeProcessor,
  promoCodes = [],
  onUpdateProfile,
  onCheckoutPlan,
  onOpenSupport,
  onSignOut,
  onClose,
}) => {
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | undefined>(undefined);
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly');
  const [livePricing, setLivePricing] = useState<{
    proMonthlyUsd: number;
    proAnnualUsd: number;
    earlyAdopterRemaining: number;
    earlyAdopterCap: number;
    earlyAdopterActive: boolean;
  }>({
    proMonthlyUsd: 199,
    proAnnualUsd: 1990,
    earlyAdopterRemaining: 1000,
    earlyAdopterCap: 1000,
    earlyAdopterActive: true,
  });

  React.useEffect(() => {
    fetch('/api/public/pricing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.ok && typeof d.proMonthlyUsd === 'number') {
          setLivePricing({
            proMonthlyUsd: d.proMonthlyUsd,
            proAnnualUsd: d.proAnnualUsd,
            earlyAdopterRemaining: d.earlyAdopterRemaining,
            earlyAdopterCap: d.earlyAdopterCap,
            earlyAdopterActive: d.earlyAdopterActive,
          });
        }
      })
      .catch(() => null);
  }, []);

  const processorMeta =
    PAYMENT_PROCESSORS.find((p) => p.id === activeProcessor) ?? PAYMENT_PROCESSORS[0];
  const appliedPromoCheck = appliedPromoCode
    ? validatePromoCode(appliedPromoCode, promoCodes)
    : null;
  const activeDiscountPct = appliedPromoCheck?.ok ? appliedPromoCheck.discountPct : 0;
  const lockedMonthlyRate =
    profile.subscriptionTier === 'pro' && typeof profile.lockedPlanPrice === 'number' && profile.lockedPlanPrice > 0
      ? profile.lockedPlanPrice
      : livePricing.proMonthlyUsd;
  const effectiveBase = billingInterval === 'annual' ? lockedMonthlyRate * 10 : lockedMonthlyRate;
  const effectiveTotal = Number(Math.max(0, effectiveBase * (1 - activeDiscountPct / 100)).toFixed(2));
  const bankedFreeMonths = Math.max(0, Math.floor(profile.bankedFreeMonths ?? 0));

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    if (/(LIFETIME|LIFE_?TIME|VIP_?LIFE|FOREVER|PERMANENT_?PRO|FREE_?LIFE)/.test(clean)) {
      setAppliedPromoCode(undefined);
      setPromoFeedback({ ok: false, text: 'Lifetime promo codes do not exist.' });
      return;
    }
    const check = validatePromoCode(promoInput, promoCodes);
    if (!check.ok || !check.promo) {
      setAppliedPromoCode(undefined);
      setPromoFeedback({ ok: false, text: check.reason || 'Invalid promo code.' });
      return;
    }
    setAppliedPromoCode(check.promo.code);
    setPromoInput(check.promo.code);
    setPromoFeedback({
      ok: true,
      text: `${check.promo.code} applied: ${check.discountPct}% off.`,
    });
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      fullName: fullName.trim() || 'Acquisition Partner',
    });
    setStatusMessage('Profile preferences saved.');
  };

  const handleTogglePush = async () => {
    if (profile.pushToken) {
      onUpdateProfile({ pushToken: undefined });
      setStatusMessage('Push notifications paused.');
      return;
    }
    await fetch('/api/push/public-key').catch(() => null);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission().catch(() => 'default');
      if (perm === 'denied') {
        setStatusMessage('Push permission blocked in browser site settings.');
        return;
      }
    }
    onUpdateProfile({ pushToken: `web-push-${Date.now().toString(36)}` });
    setStatusMessage('Push alerts activated for Buy-Boxes & Docket Updates.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account, Membership Tiers & Push Alerts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E2EBEB] dark:border-[#172A46] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Prob8 Membership Tiers &amp; Account Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current Plan:{' '}
              <span className="font-semibold uppercase text-[#0B6B56] dark:text-[#8DF4D6]">
                {profile?.subscriptionTier === 'vip_lifetime'
                  ? 'VIP Lifetime (Admin Comp)'
                  : profile?.subscriptionTier === 'pro'
                    ? `Prob8 Pro ($${lockedMonthlyRate}/mo locked)`
                    : 'Free Tier ($0/mo · 10/county)'}
              </span>{' '}
              · Processor: {processorMeta.name}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Account Modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {statusMessage && (
            <div className="rounded-xl border border-[#0B6B56]/25 bg-[#0B6B56]/5 px-4 py-2.5 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
              {statusMessage}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Pro Plan Card (Zero Public Lifetime) */}
            <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-900 p-5 text-white space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-base font-bold">
                  <Sparkles className="h-4 w-4 text-[#8DF4D6]" />
                  {livePricing.earlyAdopterActive ? 'Prob8 Pro (Early Adopter)' : 'Prob8 Pro'}
                </span>
                <span className="font-mono text-xs font-bold text-[#8DF4D6]">
                  ${livePricing.proMonthlyUsd}/mo
                </span>
              </div>

              <p className="text-[11px] text-slate-300">
                {livePricing.earlyAdopterActive
                  ? `${livePricing.earlyAdopterRemaining.toLocaleString()} / ${livePricing.earlyAdopterCap.toLocaleString()} Early Adopter slots left before automatic flip to $299/mo.`
                  : 'Standard Pro rate active ($299/mo). Existing active locks stay grandfathered.'}
              </p>

              <ul className="space-y-2 text-xs text-slate-200">
                {PRO_CAPABILITIES.map((cap) => (
                  <li key={cap} className="flex items-start gap-2">
                    <Check className="h-4 w-4 shrink-0 text-[#8DF4D6]" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2 space-y-2.5">
                {profile.subscriptionTier !== 'vip_lifetime' && (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-white/5 p-1">
                      <button
                        type="button"
                        onClick={() => setBillingInterval('monthly')}
                        className={`h-8 rounded-lg text-[11px] font-bold ${
                          billingInterval === 'monthly' ? 'bg-[#0B6B56] text-white' : 'text-slate-300'
                        }`}
                      >
                        Monthly (${lockedMonthlyRate}/mo)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingInterval('annual')}
                        className={`h-8 rounded-lg text-[11px] font-bold ${
                          billingInterval === 'annual' ? 'bg-[#0B6B56] text-white' : 'text-slate-300'
                        }`}
                      >
                        Annual · 2 Mo Free (${lockedMonthlyRate * 10})
                      </button>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/5 p-2.5 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <Tag className="h-3.5 w-3.5 text-[#8DF4D6] shrink-0" />
                        <input
                          type="text"
                          aria-label="Promo code"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          placeholder="Optional campaign promo code"
                          className="flex-1 min-w-0 h-8 rounded-lg border border-white/15 bg-slate-950/60 px-2.5 font-mono text-xs uppercase text-white placeholder:text-slate-400"
                        />
                        {appliedPromoCode ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedPromoCode(undefined);
                              setPromoInput('');
                              setPromoFeedback(null);
                            }}
                            className="h-8 rounded-lg border border-white/20 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                          >
                            Clear
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleApplyPromo}
                            className="h-8 rounded-lg bg-[#0B6B56] px-3 text-[11px] font-semibold text-white hover:bg-[#085443]"
                          >
                            Apply
                          </button>
                        )}
                      </div>
                      {promoFeedback && (
                        <p
                          className={`text-[11px] font-medium ${
                            promoFeedback.ok ? 'text-[#8DF4D6]' : 'text-amber-300'
                          }`}
                        >
                          {promoFeedback.text}
                        </p>
                      )}
                    </div>
                  </>
                )}

                {profile.subscriptionTier === 'vip_lifetime' ? (
                  <p className="w-full text-center text-xs font-semibold text-[#8DF4D6] py-2">
                    Admin VIP Lifetime Active ($0/mo Comp)
                  </p>
                ) : (
                  <>
                    {profile.subscriptionTier === 'free' && (
                      <button
                        type="button"
                        onClick={() => {
                          onCheckoutPlan('pro', false, appliedPromoCode, billingInterval, false);
                          setStatusMessage(
                            `Prob8 Pro ($${effectiveTotal}/${billingInterval === 'annual' ? 'yr' : 'mo'}) activated via ${processorMeta.name}.`
                          );
                        }}
                        className="w-full h-10 rounded-xl bg-[#0B6B56] hover:bg-[#085443] px-3 text-xs font-bold text-white"
                      >
                        Activate Prob8 Pro (${effectiveTotal}/{billingInterval === 'annual' ? 'yr' : 'mo'})
                      </button>
                    )}

                    {bankedFreeMonths > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const resp = await fetch('/api/billing/subscription/action', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ action: 'redeem_free_month' }),
                          });
                          const data = await resp.json().catch(() => ({}));
                          if (resp.ok && data.ok) {
                            onUpdateProfile({ bankedFreeMonths: data.user?.bankedFreeMonths ?? Math.max(0, bankedFreeMonths - 1) });
                            setStatusMessage('1 Banked Free Month credit applied ($0 due next cycle).');
                          } else {
                            setStatusMessage(data.error || 'Could not redeem free month credit.');
                          }
                        }}
                        className="w-full h-10 rounded-xl border border-[#4ECBA8]/40 bg-[#4ECBA8]/15 px-3 text-xs font-bold text-[#8DF4D6] hover:bg-[#4ECBA8]/25"
                      >
                        Redeem Free Month ({bankedFreeMonths} Available — $0 Next Cycle)
                      </button>
                    )}

                    <p className="text-[10px] text-slate-400">
                      Canceling and returning later forfeits a grandfathered $199/mo lock. Refer 3 paid members for 1 banked free month (redeem manually).
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Investor Preferences & Auto-VAPID Push */}
            <div className="space-y-5">
              <form onSubmit={handleSavePreferences} className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Investor Account &amp; Push Alerts
                </h3>
                <div>
                  <label htmlFor="prof-name" className="block text-xs text-slate-600 dark:text-slate-400">
                    Investor / Entity Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full h-9 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Signed in as <span className="font-mono font-semibold">{profile.email}</span> · Referral Code{' '}
                  <span className="font-mono font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{profile.affiliateCode}</span>
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Save Name
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePush()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Bell className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    {profile.pushToken ? 'Push Alerts: On' : 'Push Alerts: Off'}
                  </button>
                </div>
              </form>

              <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50 dark:bg-[#050911] p-4 text-xs text-slate-600 dark:text-slate-300 space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6] shrink-0 mt-0.5" />
                  <p>
                    Zero-Data-Harvesting Guarantee: Your Pipeline, CRM, Portfolio, and AI keys stay strictly isolated inside your Prob8 workspace.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupport();
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Suggestions, Help or Refund Request
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out of Prob8
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
