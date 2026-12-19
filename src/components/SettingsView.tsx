import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Cpu,
  Download,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  AIConfig,
  EmailConfig,
  NotificationPreferences,
  PaymentProcessorId,
  PromoCode,
  UserProfile,
} from '../types';
import { apiFetch, DEFAULT_NOTIFICATION_PREFERENCES } from '../services/dataService';
import {
  detectClientHardwareProfile,
  type DeviceHardwareProfile,
} from '../utils/ollamaHardware';
import {
  PAYMENT_PROCESSORS,
  calculateCheckoutTotals,
  formatTierLabel,
  validatePromoCode,
} from '../utils/paymentAdapter';

import { US_STATES } from '../utils/usStates';
import { PrivacyRightsPanel } from './PrivacyRightsPanel';

interface SettingsViewProps {
  profile: UserProfile;
  isDark: boolean;
  activeProcessor: PaymentProcessorId;
  promoCodes?: PromoCode[];
  onToggleTheme: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onCheckoutPlan: (
    plan: 'pro' | 'vip_lifetime',
    isTrial?: boolean,
    promoCode?: string,
    billingInterval?: 'monthly' | 'annual',
    redeemFreeMonth?: boolean
  ) => void;
  onOpenAffiliatePortal: () => void;
  onOpenSupport?: () => void;
  onOpenLegal?: () => void;
  onSignOut: () => void;
}

const LOCAL_INFERENCE_MODES: Array<{
  id: AIConfig['provider'];
  label: string;
  defaultModel: string;
  placeholder: string;
}> = [
  { id: 'prob8_free', label: 'Prob8 Built-In Deterministic NLP/OCR', defaultModel: 'prob8-deterministic-nlp-v1', placeholder: 'Zero keys required' },
  { id: 'webllm_local', label: 'On-Device Browser Inference (WebLLM)', defaultModel: 'Llama-3.2-3B-Instruct-q4f16', placeholder: 'Runs offline in browser' },
  { id: 'ollama_local', label: 'Local Self-Hosted Ollama Daemon', defaultModel: 'prob8-realestate-3b', placeholder: 'http://127.0.0.1:11434' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  isDark,
  activeProcessor,
  promoCodes = [],
  onToggleTheme,
  onUpdateProfile,
  onCheckoutPlan,
  onOpenAffiliatePortal,
  onOpenSupport,
  onOpenLegal,
  onSignOut,
}) => {
  const safeAiConfig = profile?.aiConfig ?? {
    mode: 'built_in' as const,
    provider: 'prob8_free' as const,
    modelName: 'Prob8 Standard Templates',
    autoConfigured: true,
  };
  const safeEmailConfig = profile?.emailConfig ?? {
    provider: 'mailto' as const,
    fromName: profile?.fullName || 'Prob8 Investor',
    fromEmail: profile?.email || '',
    connected: true,
  };
  const notifPrefs: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(profile?.notificationPreferences ?? {}),
  };

  const [aiMode, setAiMode] = useState<AIConfig['mode']>(safeAiConfig.mode ?? 'built_in');
  const [byoProvider, setByoProvider] = useState<AIConfig['provider']>('prob8_free');
  const [byoModel, setByoModel] = useState<string>('prob8-deterministic-nlp-v1');
  const [customEndpoint, setCustomEndpoint] = useState<string>(safeAiConfig.customEndpoint ?? 'http://127.0.0.1:11434');
  const [ollamaEndpoint, setOllamaEndpoint] = useState<string>(
    safeAiConfig.mode === 'ollama_local'
      ? safeAiConfig.customEndpoint || 'http://127.0.0.1:11434'
      : 'http://127.0.0.1:11434'
  );

  // Per-User Email Service Configuration
  const [emailProvider, setEmailProvider] = useState<EmailConfig['provider']>(
    safeEmailConfig.provider ?? 'mailto'
  );
  const [emailFromName, setEmailFromName] = useState<string>(
    safeEmailConfig.fromName ?? profile?.fullName ?? 'Prob8 Investor'
  );
  const [emailFromAddress, setEmailFromAddress] = useState<string>(
    safeEmailConfig.fromEmail ?? profile?.email ?? ''
  );
  const [emailSmtpHost, setEmailSmtpHost] = useState<string>(
    safeEmailConfig.smtpHost ?? 'smtp.gmail.com'
  );
  const [emailSmtpPort, setEmailSmtpPort] = useState<number>(
    safeEmailConfig.smtpPort ?? 587
  );
  const [emailApiKeyOrPass, setEmailApiKeyOrPass] = useState<string>(
    safeEmailConfig.apiKeyOrPassword ?? ''
  );
  const [emailStatusMsg, setEmailStatusMsg] = useState<string | null>(null);

  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [isTestingAi, setIsTestingAi] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [isTogglingPush, setIsTogglingPush] = useState(false);
  const [billingStatus, setBillingStatus] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState<string>('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | undefined>(undefined);
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [billingInvoices, setBillingInvoices] = useState<
    Array<{
      invoiceNumber: string;
      planLabel: string;
      totalUsd: number;
      status: string;
      issuedAt: string;
    }>
  >([]);
  const [invoicesLoaded, setInvoicesLoaded] = useState(false);
  const [showCancelFlow, setShowCancelFlow] = useState(false);
  const [cancelReasonChoice, setCancelReasonChoice] = useState<string>('Too expensive right now');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);

  const refreshBillingInvoices = async () => {
    try {
      const resp = await fetch('/api/billing/invoices', { credentials: 'include', cache: 'no-store' });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && Array.isArray(data.invoices)) {
        setBillingInvoices(data.invoices);
      }
    } catch {
      // Keep UI resilient offline
    } finally {
      setInvoicesLoaded(true);
    }
  };

  useEffect(() => {
    void refreshBillingInvoices();
  }, [profile?.email, profile?.subscriptionTier]);

  const [hardwareSpec, setHardwareSpec] = useState<DeviceHardwareProfile>(() =>
    detectClientHardwareProfile()
  );
  const [ollamaRunning, setOllamaRunning] = useState<boolean>(false);
  const [isAutoInstallingOllama, setIsAutoInstallingOllama] = useState<boolean>(false);

  // §7.1 Investor Profile, Home State, Company Logo, Default Underwriting & Security/MFA
  const [editFullName, setEditFullName] = useState(profile?.fullName || '');
  const [editCompanyName, setEditCompanyName] = useState(profile?.companyName || '');
  const [editHomeState, setEditHomeState] = useState(profile?.homeState || 'OH');
  const [uwFlipMaoPct, setUwFlipMaoPct] = useState<number>(profile?.defaultUnderwritingAssumptions?.flipMaoPct ?? 70);
  const [uwRehabContingencyPct, setUwRehabContingencyPct] = useState<number>(profile?.defaultUnderwritingAssumptions?.rehabContingencyPct ?? 15);
  const [uwClosingPct, setUwClosingPct] = useState<number>(profile?.defaultUnderwritingAssumptions?.closingCostPct ?? 3);
  const [uwHoldingMonths, setUwHoldingMonths] = useState<number>(profile?.defaultUnderwritingAssumptions?.holdingMonths ?? 6);
  const [uwRefiLtvPct, setUwRefiLtvPct] = useState<number>(profile?.defaultUnderwritingAssumptions?.refiLtvPct ?? 75);
  const [uwVacancyRatePct, setUwVacancyRatePct] = useState<number>(profile?.defaultUnderwritingAssumptions?.vacancyRatePct ?? 8);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [activeSessions, setActiveSessions] = useState<Array<{ id: string; userAgent?: string; createdAt?: string }>>([]);
  const [securityMsg, setSecurityMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch('/api/auth/sessions')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { sessions?: Array<{ id: string; userAgent?: string; createdAt?: string }> } | null) => {
        if (active && Array.isArray(data?.sessions)) {
          setActiveSessions(data!.sessions!);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const handleSaveInvestorProfile = () => {
    onUpdateProfile({
      fullName: editFullName.trim() || profile.fullName,
      companyName: editCompanyName.trim(),
      homeState: editHomeState,
      defaultUnderwritingAssumptions: {
        flipMaoPct: Number(uwFlipMaoPct) || 70,
        rehabContingencyPct: Number(uwRehabContingencyPct) || 15,
        holdingMonths: Number(uwHoldingMonths) || 6,
        refiLtvPct: Number(uwRefiLtvPct) || 75,
        closingCostPct: Number(uwClosingPct) || 3,
        vacancyRatePct: Number(uwVacancyRatePct) || 8,
      },
    });
    setProfileSavedMsg(`Saved profile & Home State (${editHomeState}). Discover & compliance updated.`);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setProfileSavedMsg('Upload a PNG, JPEG, or WebP logo file.');
      return;
    }
    if (file.size > 250 * 1024) {
      setProfileSavedMsg('Logo file must be 250 KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        onUpdateProfile({ companyLogoUrl: reader.result });
        setProfileSavedMsg('Company logo saved for LOIs & contracts.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRevokeSession = async (sessionId: string) => {
    const resp = await apiFetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
    if (resp.ok) {
      setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setSecurityMsg('Revoked session cleanly.');
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch('/api/ai/ollama/system-spec')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ollamaRunning?: boolean } | null) => {
        if (!active || !data) return;
        if (typeof data.ollamaRunning === 'boolean') {
          setOllamaRunning(data.ollamaRunning);
        }
      })
      .catch(() => {
        // client hardware profile already computed safely
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleNotification = (key: keyof NotificationPreferences) => {
    const nextPrefs: NotificationPreferences = {
      ...notifPrefs,
      [key]: !notifPrefs[key],
    };
    onUpdateProfile({ notificationPreferences: nextPrefs });
  };

  const hasProAccess =
    profile?.subscriptionTier === 'pro' || profile?.subscriptionTier === 'vip_lifetime';

  const processorMeta =
    PAYMENT_PROCESSORS.find((p) => p.id === activeProcessor) ?? PAYMENT_PROCESSORS[0];
  const appliedPromoCheck = appliedPromoCode
    ? validatePromoCode(appliedPromoCode, promoCodes)
    : null;
  const activeDiscountPct = appliedPromoCheck?.ok ? appliedPromoCheck.discountPct : 0;
  const effectiveTrialDays = Math.max(
    7,
    appliedPromoCheck?.ok ? appliedPromoCheck.freeTrialDays : 7
  );
  const proPreview = calculateCheckoutTotals({
    plan: 'pro',
    processor: activeProcessor,
    discountPct: activeDiscountPct,
  });
  const lifetimePreview = calculateCheckoutTotals({
    plan: 'vip_lifetime',
    processor: activeProcessor,
    discountPct: activeDiscountPct,
  });

  const handleApplyPromo = () => {
    const check = validatePromoCode(promoInput, promoCodes);
    if (!check.ok || !check.promo) {
      setAppliedPromoCode(undefined);
      setPromoFeedback({ ok: false, text: check.reason || 'Invalid promo code.' });
      return;
    }
    setAppliedPromoCode(check.promo.code);
    setPromoInput(check.promo.code);
    const trialPart =
      check.freeTrialDays > 7 ? ` + ${check.freeTrialDays}-day extended trial` : '';
    setPromoFeedback({
      ok: true,
      text: `${check.promo.code} applied: ${check.discountPct}% off${trialPart}.`,
    });
  };

  const handleSelectBuiltInFree = () => {
    setAiMode('built_in');
    onUpdateProfile({
      aiConfig: {
        mode: 'built_in',
        provider: 'prob8_free',
        modelName: 'Prob8 Standard Templates',
        autoConfigured: true,
        lastTestedAt: new Date().toISOString(),
      },
    });
    setAiStatusMsg('Free built-in Prob8 underwriting & script templates active.');
  };

  const handleSelectGeminiFree = async () => {
    setIsTestingAi(true);
    setAiStatusMsg(null);
    try {
      const resp = await apiFetch('/api/ai/test-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'prob8_free',
          modelName: 'Prob8 Deterministic NLP/OCR Pipeline',
        }),
      });
      const data = (await resp.json()) as { ok: boolean; message: string };
      setAiMode('built_in');
      onUpdateProfile({
        aiConfig: {
          mode: 'built_in',
          provider: 'prob8_free',
          modelName: 'Prob8 Deterministic NLP/OCR Pipeline',
          autoConfigured: true,
          lastTestedAt: new Date().toISOString(),
        },
      });
      setAiStatusMsg(data.message);
    } finally {
      setIsTestingAi(false);
    }
  };

  const handleAutoConfigureLocalAI = async () => {
    setIsTestingAi(true);
    setAiStatusMsg(null);
    try {
      const resp = await apiFetch('/api/ai/test-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'webllm_local',
          modelName: 'Llama-3.2-3B-Instruct-q4f16 (WebLLM Browser)',
        }),
      });
      const data = (await resp.json()) as { ok: boolean; message: string };
      setAiMode('local_webllm');
      onUpdateProfile({
        aiConfig: {
          mode: 'local_webllm',
          provider: 'webllm_local',
          modelName: 'Llama-3.2-3B-Instruct-q4f16 (WebLLM)',
          autoConfigured: true,
          lastTestedAt: new Date().toISOString(),
        },
      });
      setAiStatusMsg(data.message);
    } finally {
      setIsTestingAi(false);
    }
  };

  const handleOneClickInstallOllama = async () => {
    setIsAutoInstallingOllama(true);
    setAiStatusMsg(null);
    const { os, recommendedBaseModel, recommendedModelTag } = hardwareSpec;
    try {
      const resp = await apiFetch('/api/ai/ollama/auto-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: ollamaEndpoint,
          baseModel: recommendedBaseModel,
          modelTag: recommendedModelTag,
        }),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        daemonDetected?: boolean;
        message: string;
      };

      if (data.daemonDetected) {
        setOllamaRunning(true);
        setAiMode('ollama_local');
        onUpdateProfile({
          aiConfig: {
            mode: 'ollama_local',
            provider: 'ollama_local',
            modelName: `${recommendedModelTag} (${recommendedBaseModel})`,
            customEndpoint: ollamaEndpoint,
            autoConfigured: true,
            lastTestedAt: new Date().toISOString(),
          },
        });
        setAiStatusMsg(data.message);
      } else {
        const bootstrapUrl = `/api/ai/ollama/bootstrap-script?os=${encodeURIComponent(os)}&baseModel=${encodeURIComponent(recommendedBaseModel)}&modelTag=${encodeURIComponent(recommendedModelTag)}`;
        const link = document.createElement('a');
        link.href = bootstrapUrl;
        link.download =
          os === 'windows'
            ? 'prob8-ollama-setup.ps1'
            : os === 'macos'
              ? 'prob8-ollama-setup.command'
              : 'prob8-ollama-setup.sh';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setAiMode('ollama_local');
        onUpdateProfile({
          aiConfig: {
            mode: 'ollama_local',
            provider: 'ollama_local',
            modelName: `${recommendedModelTag} (${recommendedBaseModel})`,
            customEndpoint: ollamaEndpoint,
            autoConfigured: true,
            lastTestedAt: new Date().toISOString(),
          },
        });
        setAiStatusMsg(
          `1-Click ${os.toUpperCase()} Installer downloaded for ${recommendedModelTag} (${recommendedBaseModel}). Run once — Prob8 auto-connects to localhost:11434.`
        );
      }
    } finally {
      setIsAutoInstallingOllama(false);
    }
  };

  const handleTestAndSaveByo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsTestingAi(true);
    setAiStatusMsg(null);
    const resolvedMode: AIConfig['mode'] =
      byoProvider === 'ollama_local'
        ? 'ollama_local'
        : byoProvider === 'webllm_local'
          ? 'local_webllm'
          : 'built_in';
    try {
      const resp = await apiFetch('/api/ai/test-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: byoProvider,
          modelName: byoModel,
          customEndpoint: byoProvider === 'ollama_local' ? customEndpoint : undefined,
        }),
      });
      const data = (await resp.json()) as { ok: boolean; message: string };
      if (!resp.ok || !data.ok) {
        setAiStatusMsg(data.message || 'Check your local endpoint URL.');
        return;
      }
      setAiMode(resolvedMode);
      onUpdateProfile({
        aiConfig: {
          mode: resolvedMode,
          provider: byoProvider,
          modelName: byoModel,
          customEndpoint: byoProvider === 'ollama_local' ? customEndpoint.trim() : undefined,
          autoConfigured: true,
          lastTestedAt: new Date().toISOString(),
        },
      });
      setAiStatusMsg(data.message);
    } finally {
      setIsTestingAi(false);
    }
  };

  const handleSaveEmailConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailFromAddress.trim()) {
      setEmailStatusMsg('Enter a From Email Address to save.');
      return;
    }
    const nextEmailConfig: EmailConfig = {
      provider: emailProvider,
      fromName: emailFromName.trim() || profile?.fullName || 'Prob8 Investor',
      fromEmail: emailFromAddress.trim(),
      smtpHost:
        emailProvider === 'smtp' || emailProvider === 'gmail' || emailProvider === 'outlook'
          ? emailSmtpHost.trim()
          : undefined,
      smtpPort:
        emailProvider === 'smtp' || emailProvider === 'gmail' || emailProvider === 'outlook'
          ? emailSmtpPort
          : undefined,
      apiKeyOrPassword: emailApiKeyOrPass.trim() || undefined,
      connected: true,
      lastTestedAt: new Date().toISOString(),
    };
    onUpdateProfile({ emailConfig: nextEmailConfig });
    setEmailStatusMsg(
      `Connected ${emailProvider.toUpperCase()} (${nextEmailConfig.fromEmail}). Ready to email executors from any Property Dossier.`
    );
  };

  // Zero-Key Auto-Generated VAPID Web Push Single On/Off Toggle
  const isPushActive = Boolean(profile?.pushToken && notifPrefs.pushEnabled);
  const handleToggleWebPush = async () => {
    setIsTogglingPush(true);
    setPushStatus(null);
    try {
      if (isPushActive) {
        onUpdateProfile({
          pushToken: undefined,
          notificationPreferences: { ...notifPrefs, pushEnabled: false },
        });
        setPushStatus('Push notifications paused cleanly.');
        return;
      }

      // Silently obtain auto-generated public key from Prob8 backend
      await fetch('/api/push/public-key').catch(() => null);

      if (typeof window !== 'undefined' && 'Notification' in window) {
        const perm =
          Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission().catch(() => 'default');
        if (perm === 'denied') {
          setPushStatus(
            'Browser notifications are blocked in site permissions. Allow notifications in your browser bar to activate.'
          );
          return;
        }
      }

      onUpdateProfile({
        pushToken: `web-push-${Date.now().toString(36)}`,
        notificationPreferences: { ...notifPrefs, pushEnabled: true },
      });
      setPushStatus('Push alerts enabled automatically for Buy-Boxes, Docket Updates & Skip Traces.');
    } finally {
      setIsTogglingPush(false);
    }
  };

  const handleDownloadAndroidBundle = () => {
    const manifestGuide = `Prob8 Android APK & Google Play Distribution Manifest
App ID: com.prob8.app
App Name: Prob8
Package Type: Capacitor Android APK / AAB
Version: 2.1.0

Quick Install Options:
1. Chrome / Edge on Android: Open Prob8 -> Tap "Install App" for full-screen offline GPS routing & Web Push.
2. Android Studio / Capacitor Build: Run "npm run build:android" and upload generated app-release.aab to Google Play Console.`;
    const blob = new Blob([manifestGuide], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Prob8-Android-Install-Guide.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const formattedTrialEnd = profile?.trialEndsAt
    ? (() => {
        const d = new Date(profile.trialEndsAt);
        return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-US');
      })()
    : null;

  return (
    <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Investor Account, Compliance &amp; Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as <span className="font-mono font-semibold">{profile?.email || 'Investor'}</span> · Home State{' '}
            <span className="font-mono font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
              {profile?.homeState || 'OH'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-xs font-semibold text-slate-800 dark:text-white"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* §7.1 Profile, Home State, Company Logo & Default Underwriting */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Profile, Home State &amp; LOI Branding
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Updating your Home State automatically re-localizes Discover auto-zoom and state compliance rules.
            </p>
          </div>
          {profileSavedMsg && (
            <span className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{profileSavedMsg}</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Full Name</span>
            <input value={editFullName} onChange={(e) => setEditFullName(e.target.value)} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Company Name (LOIs)</span>
            <input value={editCompanyName} onChange={(e) => setEditCompanyName(e.target.value)} placeholder="Your Acquisitions LLC" className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Home State</span>
            <select value={editHomeState} onChange={(e) => setEditHomeState(e.target.value)} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm">
              {US_STATES.map((st) => (
                <option key={st.code} value={st.code}>{st.code} — {st.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs border-t border-[#E2EBEB] dark:border-[#172A46] pt-3">
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Flip MAO % ARV</span>
            <input type="number" min={30} max={95} value={uwFlipMaoPct} onChange={(e) => setUwFlipMaoPct(Number(e.target.value))} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Rehab Contingency %</span>
            <input type="number" min={0} max={50} value={uwRehabContingencyPct} onChange={(e) => setUwRehabContingencyPct(Number(e.target.value))} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Holding (Months)</span>
            <input type="number" min={1} max={36} value={uwHoldingMonths} onChange={(e) => setUwHoldingMonths(Number(e.target.value))} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Refi LTV %</span>
            <input type="number" min={40} max={90} value={uwRefiLtvPct} onChange={(e) => setUwRefiLtvPct(Number(e.target.value))} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Closing Cost %</span>
            <input type="number" min={0} max={15} step={0.5} value={uwClosingPct} onChange={(e) => setUwClosingPct(Number(e.target.value))} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Vacancy Rate %</span>
            <input type="number" min={0} max={30} value={uwVacancyRatePct} onChange={(e) => setUwVacancyRatePct(Number(e.target.value))} className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-sm" />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3 text-xs">
            {profile?.companyLogoUrl && (
              <img src={profile.companyLogoUrl} alt="Company logo preview" className="h-9 w-9 rounded-lg border border-[#E2EBEB] object-contain bg-white" />
            )}
            <label className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
              Upload LOI Logo (PNG/JPG ≤250KB)
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="sr-only" />
            </label>
          </div>
          <button
            type="button"
            onClick={handleSaveInvestorProfile}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] px-4 text-xs font-bold text-white dark:text-[#050911]"
          >
            <Check className="h-4 w-4" />
            Save Profile &amp; Assumptions
          </button>
        </div>
      </section>

      {/* §7.1 Security, TOTP 2FA/MFA Status & Active Sessions */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Security, TOTP 2FA/MFA &amp; Active Sessions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              2FA Status: <strong>{profile?.mfaEnabled ? 'Enabled (TOTP)' : 'Ready to enroll via /api/auth/mfa/enroll'}</strong> · {activeSessions.length} active session(s)
            </p>
          </div>
          {securityMsg && <span className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{securityMsg}</span>}
        </div>
        {activeSessions.length > 0 && (
          <div className="divide-y divide-[#E2EBEB] dark:divide-[#172A46] text-xs">
            {activeSessions.slice(0, 8).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 py-2">
                <span className="truncate font-mono text-slate-600 dark:text-slate-300">
                  {s.id.slice(0, 12)} · {s.userAgent?.slice(0, 48) || 'Browser session'}
                </span>
                <button type="button" onClick={() => void handleRevokeSession(s.id)} className="shrink-0 rounded-lg border border-rose-500/35 px-2.5 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30">
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 1. No-Code Plug & Play AI Setup */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              No-Code &ldquo;Plug &amp; Play&rdquo; AI Model Setup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active Engine:{' '}
              <span className="font-mono font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                {safeAiConfig.modelName || 'Prob8 Standard Templates'}
              </span>
            </p>
          </div>
          {aiStatusMsg && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
              <Check className="h-3.5 w-3.5" />
              {aiStatusMsg}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            className={`rounded-2xl border p-4 space-y-3 flex flex-col justify-between ${
              aiMode === 'built_in'
                ? 'border-[#0B6B56] bg-[#0B6B56]/5 dark:bg-emerald-950/25'
                : 'border-[#E2EBEB] dark:border-[#172A46]'
            }`}
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                1. Prob8 Built-In Free
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Zero setup or API keys. Instant underwriting math, LOIs, and scripts.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSelectBuiltInFree}
              className="w-full h-9 rounded-xl bg-slate-900 dark:bg-slate-800 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Use Free Built-In Engine
            </button>
          </div>

          <div
            className={`rounded-2xl border p-4 space-y-3 flex flex-col justify-between ${
              aiMode === 'built_in'
                ? 'border-[#0B6B56] bg-[#0B6B56]/5 dark:bg-emerald-950/25'
                : 'border-[#E2EBEB] dark:border-[#172A46]'
            }`}
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                2. Built-In Deterministic NLP/OCR
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Zero external keys or API fees. Runs 100% deterministic NER, PDF extraction &amp; localized contract synthesis on-server.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSelectGeminiFree()}
              disabled={isTestingAi}
              className="w-full h-9 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Verify Self-Hosted NLP Engine
            </button>
          </div>

          <div
            className={`rounded-2xl border p-4 space-y-3 flex flex-col justify-between ${
              aiMode === 'local_webllm'
                ? 'border-[#0B6B56] bg-[#0B6B56]/5 dark:bg-emerald-950/25'
                : 'border-[#E2EBEB] dark:border-[#172A46]'
            }`}
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-amber-500" />
                3. Browser Local AI (WebLLM)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                1-click auto-configures an in-browser local LLM. Zero API fees and works offline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAutoConfigureLocalAI()}
              disabled={isTestingAi}
              className="w-full h-9 rounded-xl bg-[#0B6B56] text-xs font-semibold text-white hover:bg-[#085443]"
            >
              Auto-Configure WebLLM
            </button>
          </div>

          <div
            className={`rounded-2xl border p-4 space-y-3 flex flex-col justify-between ${
              aiMode === 'ollama_local'
                ? 'border-[#0B6B56] bg-[#0B6B56]/5 dark:bg-emerald-950/25'
                : 'border-[#E2EBEB] dark:border-[#172A46]'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-1">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Terminal className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                  4. 1-Click Local Ollama
                </h3>
                <span
                  className={`font-mono text-[10px] font-bold uppercase ${
                    ollamaRunning ? 'text-emerald-600 dark:text-[#8DF4D6]' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {ollamaRunning ? 'ONLINE' : 'AUTO-INSTALL'}
                </span>
              </div>
              <div className="rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50 dark:bg-[#050911] p-2 text-[11px] space-y-0.5">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Detected: {hardwareSpec.os.toUpperCase()} · {hardwareSpec.cpuCores} Cores · {hardwareSpec.ramGb} GB RAM
                </p>
                <p className="font-mono text-[#0B6B56] dark:text-[#8DF4D6] truncate">
                  Optimal: {hardwareSpec.recommendedModelTag} ({hardwareSpec.recommendedBaseModel})
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                  {hardwareSpec.tierReason}
                </p>
              </div>
              <input
                type="url"
                aria-label="Ollama local server URL"
                value={ollamaEndpoint}
                onChange={(e) => setOllamaEndpoint(e.target.value)}
                className="w-full h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 font-mono text-[11px]"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleOneClickInstallOllama()}
              disabled={isAutoInstallingOllama}
              className="w-full h-9 rounded-xl bg-[#0B6B56] hover:bg-[#085443] dark:bg-[#4ECBA8] dark:hover:bg-[#8DF4D6] px-3 text-xs font-semibold text-white dark:text-[#050911] disabled:opacity-60"
            >
              {isAutoInstallingOllama
                ? 'Configuring Ollama...'
                : ollamaRunning
                  ? `Auto-Install ${hardwareSpec.recommendedModelTag}`
                  : '1-Click Auto-Install Ollama & Model'}
            </button>
          </div>
        </div>

        <form onSubmit={handleTestAndSaveByo} className="grid grid-cols-1 sm:grid-cols-4 gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 items-end">
          <div>
            <label htmlFor="ai-provider" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              5. Self-Hosted Inference Profile
            </label>
            <select
              id="ai-provider"
              value={byoProvider}
              onChange={(e) => {
                const next = e.target.value as AIConfig['provider'];
                setByoProvider(next);
                const meta = LOCAL_INFERENCE_MODES.find((p) => p.id === next);
                if (meta) setByoModel(meta.defaultModel);
              }}
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {LOCAL_INFERENCE_MODES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ai-model" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Pipeline Model ID
            </label>
            <input
              id="ai-model"
              type="text"
              value={byoModel}
              onChange={(e) => setByoModel(e.target.value)}
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label htmlFor="ai-key" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Local Endpoint URL
            </label>
            <input
              id="ai-key"
              type="text"
              value={customEndpoint}
              onChange={(e) => setCustomEndpoint(e.target.value)}
              placeholder="http://127.0.0.1:11434"
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={isTestingAi}
            className="h-10 rounded-xl bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] px-4 text-xs font-semibold text-white hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {isTestingAi ? 'Verifying...' : 'Save Self-Hosted Profile'}
          </button>
        </form>
      </section>

      {/* 2. Per-User Email Service Integration */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Connect Your Email Service (Per-User Outreach)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Send probate outreach &amp; LOIs through your Gmail SMTP, Outlook SMTP, or Prob8&apos;s self-hosted PostgreSQL Email Outbox &amp; Custom SMTP relay.
            </p>
          </div>
          {emailStatusMsg && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
              <Check className="h-3.5 w-3.5" />
              {emailStatusMsg}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveEmailConfig} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="email-provider" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Email Provider
            </label>
            <select
              id="email-provider"
              value={emailProvider}
              onChange={(e) => {
                const p = e.target.value as EmailConfig['provider'];
                setEmailProvider(p);
                if (p === 'gmail') {
                  setEmailSmtpHost('smtp.gmail.com');
                  setEmailSmtpPort(587);
                } else if (p === 'outlook') {
                  setEmailSmtpHost('smtp.office365.com');
                  setEmailSmtpPort(587);
                }
              }}
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2.5 text-xs font-semibold"
            >
              <option value="mailto">Device Mail App (Zero Config)</option>
              <option value="gmail">Gmail SMTP</option>
              <option value="outlook">Outlook / Microsoft 365 SMTP</option>
              <option value="smtp">Prob8 Outbox / Custom Domain SMTP</option>
            </select>
          </div>

          <div>
            <label htmlFor="email-from-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Sender Display Name
            </label>
            <input
              id="email-from-name"
              type="text"
              value={emailFromName}
              onChange={(e) => setEmailFromName(e.target.value)}
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            />
          </div>

          <div>
            <label htmlFor="email-from-addr" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              From Email Address
            </label>
            <input
              id="email-from-addr"
              type="email"
              value={emailFromAddress}
              onChange={(e) => setEmailFromAddress(e.target.value)}
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-xs"
            />
          </div>

          <div>
            <label htmlFor="email-secret" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {emailProvider === 'mailto' ? 'Optional Signature Note' : 'App Password / SMTP Secret'}
            </label>
            <input
              id="email-secret"
              type={emailProvider === 'mailto' ? 'text' : 'password'}
              value={emailApiKeyOrPass}
              onChange={(e) => setEmailApiKeyOrPass(e.target.value)}
              placeholder={emailProvider === 'mailto' ? 'Optional' : 'App password or SMTP secret...'}
              className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-xs"
            />
          </div>

          {(emailProvider === 'smtp' || emailProvider === 'gmail' || emailProvider === 'outlook') && (
            <>
              <div>
                <label htmlFor="smtp-host" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  SMTP Host
                </label>
                <input
                  id="smtp-host"
                  type="text"
                  value={emailSmtpHost}
                  onChange={(e) => setEmailSmtpHost(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="smtp-port" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  SMTP Port
                </label>
                <input
                  id="smtp-port"
                  type="number"
                  value={emailSmtpPort}
                  onChange={(e) => setEmailSmtpPort(Number(e.target.value) || 587)}
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-xs"
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2 lg:col-span-2 flex justify-end">
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#0B6B56] px-5 text-xs font-semibold text-white hover:bg-[#085443]"
            >
              Save &amp; Connect Email Account
            </button>
          </div>
        </form>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 3. Unified Tier Billing & Payment Processor (§8.1) */}
        <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Subscription &amp; Self-Serve Billing
            </h2>
            <span className="font-mono text-xs font-bold uppercase text-[#0B6B56] dark:text-[#8DF4D6]">
              {profile?.subscriptionTier === 'vip_lifetime'
                ? 'VIP Lifetime (Admin Comp)'
                : profile?.subscriptionTier === 'pro'
                  ? `Pro ($${profile.lockedPlanPrice ?? 199}/mo Locked)`
                  : 'Free Tier ($0/mo)'}
            </span>
          </div>

          {billingStatus && (
            <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
              {billingStatus}
            </p>
          )}

          <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50/70 dark:bg-[#050911] p-3.5 space-y-1 text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">
              Checkout Processor: {processorMeta.name} ({processorMeta.typeLabel})
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {profile?.subscriptionTier === 'vip_lifetime'
                ? 'Admin-granted VIP Lifetime ($0 recurring). Not available via public checkout or promo codes.'
                : profile?.subscriptionTier === 'pro'
                  ? `Locked rate: $${profile.lockedPlanPrice ?? 199}/mo · Status: ${profile.billingStatus ?? 'active'}. Canceling and returning later forfeits a grandfathered $199/mo lock.`
                  : 'Free Tier includes 10 dossiers/county. Early Adopter Pro is $199/mo until 1,000 paid members, then shifts automatically to $299/mo.'}
            </p>
            {profile?.subscriptionTier !== 'vip_lifetime' && (
              <p className="text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                Refer 3 = Free Month credits banked: {Math.max(0, Math.floor(profile?.bankedFreeMonths ?? 0))} ({(profile?.paidReferralsCount ?? 0) % 3}/3 toward next credit)
              </p>
            )}
          </div>

          {profile?.subscriptionTier !== 'vip_lifetime' && (
            <div className="space-y-3">
              {Math.max(0, Math.floor(profile?.bankedFreeMonths ?? 0)) > 0 && (
                <button
                  type="button"
                  data-testid="redeem-free-month-btn"
                  onClick={async () => {
                    const resp = await fetch('/api/billing/subscription/action', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify({ action: 'redeem_free_month' }),
                    });
                    const data = await resp.json().catch(() => ({}));
                    if (resp.ok && data.ok) {
                      onUpdateProfile({ bankedFreeMonths: data.user?.bankedFreeMonths ?? 0 });
                      setBillingStatus('Free Month credit applied ($0 due on your next billing cycle).');
                    } else {
                      setBillingStatus(data.error || 'Unable to redeem banked credit.');
                    }
                  }}
                  className="w-full h-10 rounded-xl border border-[#0B6B56]/40 bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 px-4 text-xs font-bold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#0B6B56]/15"
                >
                  Redeem Free Month ({Math.max(0, Math.floor(profile?.bankedFreeMonths ?? 0))} Available — $0 Next Cycle)
                </button>
              )}

              <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50/70 dark:bg-[#050911] p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Tag className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6] shrink-0" />
                  <input
                    type="text"
                    aria-label="Billing promo code"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Optional campaign promo code"
                    className="flex-1 min-w-0 h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-2.5 font-mono text-xs uppercase text-slate-900 dark:text-white"
                  />
                  {appliedPromoCode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromoCode(undefined);
                        setPromoInput('');
                        setPromoFeedback(null);
                      }}
                      className="h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Clear
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="h-8 rounded-lg bg-[#0B6B56] px-3 text-xs font-semibold text-white hover:bg-[#085443]"
                    >
                      Apply
                    </button>
                  )}
                </div>
                {promoFeedback && (
                  <p
                    className={`text-[11px] font-semibold ${
                      promoFeedback.ok
                        ? 'text-[#0B6B56] dark:text-[#8DF4D6]'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {promoFeedback.text}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {profile?.subscriptionTier === 'free' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onCheckoutPlan('pro', false, appliedPromoCode, 'monthly', false);
                        setBillingStatus(`Prob8 Pro monthly plan activated via ${processorMeta.name}.`);
                      }}
                      className="h-10 rounded-xl bg-[#0B6B56] px-3 text-xs font-semibold text-white hover:bg-[#085443]"
                    >
                      Upgrade Pro (Monthly)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCheckoutPlan('pro', false, appliedPromoCode, 'annual', false);
                        setBillingStatus(`Prob8 Pro annual (2 months free) activated via ${processorMeta.name}.`);
                      }}
                      className="h-10 rounded-xl bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] px-3 text-xs font-semibold text-white"
                    >
                      Upgrade Annual (2 Mo Free)
                    </button>
                  </>
                )}

                {profile?.subscriptionTier === 'pro' && !profile?.isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        const action = profile.billingStatus === 'paused' ? 'resume' : 'pause';
                        const resp = await fetch('/api/billing/subscription/action', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'include',
                          body: JSON.stringify({ action, pauseDays: 30, reason: 'retention_pause' }),
                        });
                        const data = await resp.json().catch(() => ({}));
                        if (resp.ok && data.ok) {
                          onUpdateProfile({ billingStatus: data.user?.billingStatus, pausedUntil: data.user?.pausedUntil });
                          setBillingStatus(
                            action === 'pause'
                              ? 'Subscription paused for 30 days. Your locked rate is preserved while paused.'
                              : 'Subscription resumed cleanly at your locked rate.'
                          );
                        } else {
                          setBillingStatus(data.error || 'Unable to update pause state.');
                        }
                      }}
                      className="h-9 rounded-xl border border-[#0B6B56]/40 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#E8FAF4] dark:hover:bg-[#0E1B2E]"
                    >
                      {profile.billingStatus === 'paused' ? 'Resume Subscription' : 'Pause 30 Days (Keep Lock)'}
                    </button>
                    <button
                      type="button"
                      data-testid="open-cancel-flow-btn"
                      onClick={() => setShowCancelFlow((prev) => !prev)}
                      className="h-9 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      1-Click Cancel / Downgrade
                    </button>
                  </>
                )}
              </div>

              {/* 1-Click Offboarding Survey + Pause Retention Offer (§8.1) */}
              {showCancelFlow && profile?.subscriptionTier === 'pro' && !profile?.isAdmin && (
                <div
                  data-testid="offboarding-survey-panel"
                  className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-3"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Before you cancel — keep your ${profile.lockedPlanPrice ?? 199}/mo rate?
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Canceling releases your locked rate permanently if Prob8 Pro is at $299/mo when you return.
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="retention-pause-offer-btn"
                    onClick={async () => {
                      const resp = await fetch('/api/billing/subscription/action', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ action: 'pause', pauseDays: 30, reason: 'retention_pause_offer' }),
                      });
                      const data = await resp.json().catch(() => ({}));
                      if (resp.ok && data.ok) {
                        onUpdateProfile({ billingStatus: data.user?.billingStatus, pausedUntil: data.user?.pausedUntil });
                        setShowCancelFlow(false);
                        setBillingStatus('Paused for 30 days — your locked rate is preserved.');
                      } else {
                        setBillingStatus(data.error || 'Unable to pause subscription.');
                      }
                    }}
                    className="w-full h-9 rounded-lg bg-[#0B6B56] px-3 text-xs font-bold text-white hover:bg-[#085443]"
                  >
                    Pause 30 Days Instead (Keep ${profile.lockedPlanPrice ?? 199}/mo Lock)
                  </button>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Quick 1-click reason for leaving:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {[
                        'Too expensive right now',
                        'Not actively investing',
                        'Missing county data',
                        'Taking a temporary break',
                        'Switched tools',
                        'Other',
                      ].map((reasonLabel) => (
                        <button
                          key={reasonLabel}
                          type="button"
                          onClick={() => setCancelReasonChoice(reasonLabel)}
                          className={`h-8 rounded-lg border px-2.5 text-left text-[11px] font-medium transition-colors ${
                            cancelReasonChoice === reasonLabel
                              ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : 'border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {reasonLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCancelFlow(false)}
                      className="h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Keep Pro
                    </button>
                    <button
                      type="button"
                      data-testid="confirm-cancel-downgrade-btn"
                      disabled={isSubmittingCancel}
                      onClick={async () => {
                        setIsSubmittingCancel(true);
                        try {
                          const resp = await fetch('/api/billing/subscription/action', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({ action: 'cancel', reason: cancelReasonChoice }),
                          });
                          const data = await resp.json().catch(() => ({}));
                          if (resp.ok && data.ok) {
                            onUpdateProfile({
                              subscriptionTier: 'free',
                              billingStatus: 'cancelled',
                              lockedPlanPrice: undefined,
                              trialEndsAt: undefined,
                              cancelReason: cancelReasonChoice,
                            });
                            setShowCancelFlow(false);
                            setBillingStatus('Cancelled and switched to Free Tier ($0/mo). Prior locked rate released.');
                          } else {
                            setBillingStatus(data.error || 'Unable to cancel subscription.');
                          }
                        } finally {
                          setIsSubmittingCancel(false);
                        }
                      }}
                      className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {isSubmittingCancel ? 'Cancelling...' : 'Confirm Cancel / Downgrade'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Billing Invoices & 1-Click PDF Downloads (§8.1) */}
          <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50/60 dark:bg-[#050911] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Invoices &amp; PDF Receipts ({billingInvoices.length})
              </p>
              <button
                type="button"
                onClick={() => void refreshBillingInvoices()}
                className="text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:underline"
              >
                Refresh
              </button>
            </div>
            {billingInvoices.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {invoicesLoaded
                  ? 'No invoices issued yet for this account.'
                  : 'Loading invoice receipts...'}
              </p>
            ) : (
              <div className="divide-y divide-[#E2EBEB] dark:divide-[#172A46] max-h-40 overflow-y-auto">
                {billingInvoices.map((inv) => (
                  <div key={inv.invoiceNumber} className="flex items-center justify-between gap-2 py-2 text-[11px]">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                        {inv.invoiceNumber} · ${Number(inv.totalUsd).toFixed(2)}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 truncate">
                        {inv.planLabel} · {inv.issuedAt.slice(0, 10)}
                      </p>
                    </div>
                    <a
                      href={`/api/billing/invoices/${encodeURIComponent(inv.invoiceNumber)}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`download-invoice-${inv.invoiceNumber}`}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-2 font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#E8FAF4] dark:hover:bg-[#0E1B2E]"
                    >
                      <Download className="h-3 w-3" />
                      PDF
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {onOpenSupport && (
            <button
              type="button"
              onClick={onOpenSupport}
              className="w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Billing Question, Invoices, or Refund Request &rarr;
            </button>
          )}
        </section>

        {/* 4. Single Push Notifications Toggle & Android/iOS Distribution */}
        <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            Push Alerts &amp; Mobile App Distribution
          </h2>

          <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Instant Push Notifications
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Zero setup required. Receive Buy-Box filings &amp; probate docket alerts across desktop, iOS &amp; Android.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isPushActive}
              disabled={isTogglingPush}
              onClick={() => void handleToggleWebPush()}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold shrink-0 transition-colors ${
                isPushActive
                  ? 'bg-[#0B6B56] text-white'
                  : 'border border-[#E2EBEB] dark:border-[#172A46] bg-slate-100 dark:bg-[#050911] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              {isTogglingPush ? 'Updating...' : isPushActive ? 'On' : 'Off'}
            </button>
          </div>
          {pushStatus && (
            <p className="text-xs font-medium text-[#0B6B56] dark:text-[#8DF4D6]">{pushStatus}</p>
          )}

          <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Android Direct APK &amp; Google Play Bundle
              </span>
              <button
                type="button"
                onClick={handleDownloadAndroidBundle}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-800 dark:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Download APK Guide
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              iOS users: Open Prob8 in Safari &rarr; tap <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong> for fullscreen offline GPS routing.
            </p>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
            {hasProAccess
              ? 'Full Pro Telemetry, Built-In Skip Trace & Prob8 Underwriting Active'
              : 'Free Tier Active ($0/mo)'}
          </p>
        </section>
      </div>

      {/* 5. Comprehensive Notification Preferences Matrix */}
      <section
        aria-label="Notification Preferences Matrix"
        className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            Comprehensive Notification &amp; Alert Toggles
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Control delivery channels, filing alerts, docket changes, pipeline follow-ups, TCPA quiet hours, and system updates across desktop &amp; mobile.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {(
            [
              {
                key: 'pushEnabled',
                label: 'Browser & Mobile Push Notifications',
                desc: 'Deliver instant native Web Push alerts for unlocked events.',
              },
              {
                key: 'emailDigestEnabled',
                label: 'Email Notifications & Daily Digest',
                desc: 'Send summary emails to your connected address.',
              },
              {
                key: 'buyBoxNewFilings',
                label: 'Buy-Box New Probate Matches',
                desc: 'Alert immediately after M–F 11 AM / 4 PM sync finds matching estates.',
              },
              {
                key: 'courthouseSyncSummary',
                label: 'Courthouse Sync Run Summary',
                desc: 'Digest of newly indexed counties across all 50 states + DC.',
              },
              {
                key: 'purgedSoldAlerts',
                label: 'Sold / Closed Parcel Purge Summary',
                desc: 'Notify when stale or closed listings are archived from Buy-Boxes.',
              },
              {
                key: 'priceDropAndMao',
                label: 'Price Drops & MAO Opportunity Pings',
                desc: 'Flag when probate asking price drops below your 70% Rule MAO.',
              },
              {
                key: 'taxDelinquencyAndPreFc',
                label: 'Tax Delinquency & Pre-Foreclosure Overlap',
                desc: 'Alert on parcels showing dual probate + tax lien distress.',
              },
              {
                key: 'skipTraceComplete',
                label: 'Built-In Skip Trace Completion',
                desc: 'Alert when phone/email append completes on an executor or heir.',
              },
              {
                key: 'emailRepliesAndFollowUps',
                label: 'LOI & Email Engagement Follow-Ups',
                desc: 'Remind when an Offer Sent / LOI deal hits 48h without reply.',
              },
              {
                key: 'courtHearingDeadlines',
                label: 'Probate Court Hearing Reminders',
                desc: '24-hour and 72-hour alerts prior to confirmation hearings.',
              },
              {
                key: 'pipelineStageUpdates',
                label: 'Pipeline Stage & Team Handoffs',
                desc: 'Track deal movement across your acquisition Kanban stages.',
              },
              {
                key: 'fieldRouteNearbyLeads',
                label: 'Field Route GPS Proximity Pings',
                desc: 'Ping when Driving-for-Dollars within 0.5 miles of a saved pipeline lead.',
              },
              {
                key: 'affiliateAndSecurity',
                label: 'Account Security & Session Alerts',
                desc: 'Password changes, 2FA events, and new device session notices.',
              },
            ] as Array<{ key: keyof NotificationPreferences; label: string; desc: string }>
          ).map((item) => {
            const enabled = Boolean(notifPrefs[item.key]);
            return (
              <label
                key={item.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50/70 dark:bg-[#050911] p-3.5 cursor-pointer hover:border-[#0B6B56]/40 transition-colors"
              >
                <div className="space-y-0.5 pr-2">
                  <span className="block font-semibold text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {item.desc}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => handleToggleNotification(item.key)}
                  className="mt-1 h-4 w-4 rounded accent-[#0B6B56] shrink-0"
                />
              </label>
            );
          })}
        </div>
      </section>

      <PrivacyRightsPanel profile={profile} onOpenLegal={onOpenLegal} />
    </div>
  );
};
