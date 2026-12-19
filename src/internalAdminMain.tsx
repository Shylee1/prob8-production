import React, { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Loader2, Moon, ShieldAlert, Sun } from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ErrorBoundary, reportClientErrorTelemetry } from './components/ErrorBoundary';
import { apiFetch, loadPaymentSettings } from './services/dataService';
import type {
  AffiliatePayoutRecord,
  AffiliateReferral,
  CustomIntegration,
  IntegrationRequest,
  LedgerTransaction,
  PaymentProcessorConfig,
  PromoCode,
  RegisteredUserRecord,
  StagedAffiliateBatch,
  SubscriptionTier,
  SupportTicket,
  SupportTicketStatus,
} from './types';
import { isEligibleForAffiliatePayout } from './utils/paymentAdapter';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (evt) => {
    reportClientErrorTelemetry(evt.message || 'Unhandled admin window error', evt.error?.stack);
  });
  window.addEventListener('unhandledrejection', (evt) => {
    const reason =
      evt.reason instanceof Error ? evt.reason : new Error(String(evt.reason || 'Unhandled admin promise rejection'));
    reportClientErrorTelemetry(reason.message, reason.stack);
  });
}

const THEME_STORAGE_KEY = 'prob8_theme';

const InternalAdminApp: React.FC = () => {
  const [authState, setAuthState] = useState<'loading' | 'authorized' | 'forbidden'>('loading');
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    } catch {
      return true;
    }
  });

  const [users, setUsers] = useState<RegisteredUserRecord[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [affiliates, setAffiliates] = useState<AffiliateReferral[]>([]);
  const [stagedBatches, setStagedBatches] = useState<StagedAffiliateBatch[]>([]);
  const [integrationRequests, setIntegrationRequests] = useState<IntegrationRequest[]>([]);
  const [customIntegrations, setCustomIntegrations] = useState<CustomIntegration[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentProcessorConfig>(() => loadPaymentSettings());
  const [ledgerTransactions, setLedgerTransactions] = useState<LedgerTransaction[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const loadAll = useCallback(async () => {
    const [
      usersRes,
      promosRes,
      affRes,
      batchesRes,
      reqRes,
      customRes,
      payRes,
      ledgerRes,
      ticketsRes,
    ] = await Promise.all([
      apiFetch('/api/users').catch(() => null),
      apiFetch('/api/promos').catch(() => null),
      apiFetch('/api/affiliates').catch(() => null),
      apiFetch('/api/admin/payout-batches').catch(() => null),
      apiFetch('/api/integrations/requests').catch(() => null),
      apiFetch('/api/integrations/custom').catch(() => null),
      apiFetch('/api/billing/settings').catch(() => null),
      apiFetch('/api/ledger').catch(() => null),
      apiFetch('/api/admin/support/tickets').catch(() => null),
    ]);

    if (usersRes?.ok) {
      const data = (await usersRes.json()) as { users?: RegisteredUserRecord[] };
      if (Array.isArray(data.users)) setUsers(data.users);
    }
    if (promosRes?.ok) {
      const data = (await promosRes.json()) as { promoCodes?: PromoCode[]; promos?: PromoCode[] };
      const list = data.promoCodes || data.promos;
      if (Array.isArray(list)) setPromoCodes(list);
    }
    if (affRes?.ok) {
      const data = (await affRes.json()) as { affiliates?: AffiliateReferral[] };
      if (Array.isArray(data.affiliates)) setAffiliates(data.affiliates);
    }
    if (batchesRes?.ok) {
      const data = (await batchesRes.json()) as { batches?: StagedAffiliateBatch[] };
      if (Array.isArray(data.batches)) setStagedBatches(data.batches);
    }
    if (reqRes?.ok) {
      const data = (await reqRes.json()) as { requests?: IntegrationRequest[] };
      if (Array.isArray(data.requests)) setIntegrationRequests(data.requests);
    }
    if (customRes?.ok) {
      const data = (await customRes.json()) as { integrations?: CustomIntegration[] };
      if (Array.isArray(data.integrations)) setCustomIntegrations(data.integrations);
    }
    if (payRes?.ok) {
      const data = (await payRes.json()) as { settings?: PaymentProcessorConfig };
      if (data.settings) setPaymentSettings(data.settings);
    }
    if (ledgerRes?.ok) {
      const data = (await ledgerRes.json()) as { transactions?: LedgerTransaction[] };
      if (Array.isArray(data.transactions)) setLedgerTransactions(data.transactions);
    }
    if (ticketsRes?.ok) {
      const data = (await ticketsRes.json()) as { tickets?: SupportTicket[] };
      if (Array.isArray(data.tickets)) setSupportTickets(data.tickets);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/auth/status');
        if (!res.ok) {
          window.location.assign('/login?next=%2Finternal-admin');
          return;
        }
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: { email?: string; role?: string };
        };
        if (!data.authenticated || !data.user?.email) {
          window.location.assign('/login?next=%2Finternal-admin');
          return;
        }
        const isFounder = data.user.role === 'founder_admin' || data.user.role === 'admin';
        if (!isFounder) {
          if (!cancelled) setAuthState('forbidden');
          return;
        }
        if (!cancelled) {
          setAdminEmail(data.user.email);
          setAuthState('authorized');
        }
        await loadAll();
      } catch {
        if (!cancelled) setAuthState('forbidden');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const persistUsers = async (next: RegisteredUserRecord[]) => {
    setUsers(next);
    await apiFetch('/api/users', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ users: next }),
    }).catch(() => null);
  };

  const handleChangeUserTier = (userId: string, tier: SubscriptionTier) => {
    const next = users.map((u) => (u.id === userId ? { ...u, subscriptionTier: tier } : u));
    setUsers(next);
    void apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/tier`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
    }).catch(() => null);
  };

  const handleToggleUserStatus = (userId: string) => {
    const next = users.map((u) =>
      u.id === userId
        ? { ...u, status: (u.status === 'suspended' ? 'active' : 'suspended') as RegisteredUserRecord['status'] }
        : u
    );
    void persistUsers(next);
  };

  const handleTriggerPasswordReset = (userId: string) => {
    const next = users.map((u) => (u.id === userId ? { ...u, forcePasswordChange: true } : u));
    void persistUsers(next);
  };

  const handleCreatePromoCode = (promo: Omit<PromoCode, 'id' | 'timesUsed'>) => {
    const created: PromoCode = {
      ...promo,
      id: `promo-${Date.now().toString(36)}`,
      timesUsed: 0,
    };
    const next = [created, ...promoCodes];
    setPromoCodes(next);
    void apiFetch('/api/promos', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promoCodes: next }),
    }).catch(() => null);
  };

  const handleTogglePromoActive = (promoId: string) => {
    const next = promoCodes.map((p) => (p.id === promoId ? { ...p, isActive: !p.isActive } : p));
    setPromoCodes(next);
    void apiFetch('/api/promos', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promoCodes: next }),
    }).catch(() => null);
  };

  const handleMarkAffiliatePaid = (affiliateId: string) => {
    const now = new Date().toISOString();
    const next = affiliates.map((aff) => {
      if (aff.id !== affiliateId || aff.commissionsOwedUsd <= 0) return aff;
      const paidAmount = Number(aff.commissionsOwedUsd.toFixed(2));
      const payoutRecord: AffiliatePayoutRecord = {
        id: `pay-${Date.now().toString(36)}`,
        paidAt: now,
        amountUsd: paidAmount,
        method: aff.payoutMethod,
        referenceNote: `Monthly Batch (${aff.referralCode})`,
      };
      return {
        ...aff,
        commissionsOwedUsd: 0,
        monthlyPayoutUsd: 0,
        totalPaidUsd: Number((aff.totalPaidUsd + paidAmount).toFixed(2)),
        payoutHistory: [payoutRecord, ...aff.payoutHistory],
      };
    });
    setAffiliates(next);
    void apiFetch('/api/affiliates', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ affiliates: next }),
    }).catch(() => null);
  };

  const handleGenerateStagedAffiliateBatch = () => {
    const eligible = affiliates.filter((a) => isEligibleForAffiliatePayout(a));
    if (eligible.length === 0) return;
    const items = eligible.map((a) => ({
      affiliateId: a.id,
      partnerName: a.partnerName,
      partnerEmail: a.partnerEmail,
      referralCode: a.referralCode,
      method: a.payoutMethod,
      payoutDestination: a.payoutDestination,
      taxFormReady: a.signedTaxForm,
      conversions: a.activeProConversions + a.lifetimeConversions,
      amountUsd: Number(a.commissionsOwedUsd.toFixed(2)),
    }));
    const batch: StagedAffiliateBatch = {
      id: `batch-${Date.now().toString(36)}`,
      periodLabel: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      createdAt: new Date().toISOString(),
      status: 'awaiting_approval',
      totalUsd: Number(items.reduce((s, x) => s + x.amountUsd, 0).toFixed(2)),
      items,
    };
    const next = [batch, ...stagedBatches];
    setStagedBatches(next);
    void apiFetch('/api/admin/payout-batches', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batches: next }),
    }).catch(() => null);
  };

  const handleApproveStagedAffiliateBatch = (batchId: string) => {
    const target = stagedBatches.find((b) => b.id === batchId);
    if (!target || target.status === 'approved_disbursed') return;
    target.items.forEach((item) => handleMarkAffiliatePaid(item.affiliateId));
    const next: StagedAffiliateBatch[] = stagedBatches.map((b) =>
      b.id === batchId
        ? {
            ...b,
            status: 'approved_disbursed' as const,
            approvedAt: new Date().toISOString(),
          }
        : b
    );
    setStagedBatches(next);
    void apiFetch('/api/admin/payout-batches', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batches: next }),
    }).catch(() => null);
  };

  const handleUpdateIntegrationRequestStatus = (id: string, status: IntegrationRequest['status']) => {
    const next = integrationRequests.map((r) => (r.id === id ? { ...r, status } : r));
    setIntegrationRequests(next);
    void apiFetch(`/api/integrations/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }).catch(() => null);
  };

  const handleAddCustomIntegration = (integration: Omit<CustomIntegration, 'id'>) => {
    const next = [{ ...integration, id: `ci-${Date.now().toString(36)}` }, ...customIntegrations];
    setCustomIntegrations(next);
    void apiFetch('/api/integrations/custom', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ integrations: next }),
    }).catch(() => null);
  };

  const handleToggleCustomIntegration = (id: string) => {
    const next = customIntegrations.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));
    setCustomIntegrations(next);
    void apiFetch('/api/integrations/custom', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ integrations: next }),
    }).catch(() => null);
  };

  const handleUpdateCustomIntegrationStatus = (id: string, statusText: string) => {
    const next = customIntegrations.map((c) => (c.id === id ? { ...c, statusText } : c));
    setCustomIntegrations(next);
    void apiFetch('/api/integrations/custom', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ integrations: next }),
    }).catch(() => null);
  };

  const handleDeleteCustomIntegration = (id: string) => {
    const next = customIntegrations.filter((c) => c.id !== id);
    setCustomIntegrations(next);
    void apiFetch('/api/integrations/custom', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ integrations: next }),
    }).catch(() => null);
  };

  const handleSavePaymentSettings = (cfg: PaymentProcessorConfig) => {
    setPaymentSettings(cfg);
    void apiFetch('/api/billing/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cfg),
    }).catch(() => null);
  };

  const handleUpdateSupportTicket = async (
    ticketId: string,
    patch: { status: SupportTicketStatus; adminResponse?: string }
  ) => {
    const resp = await apiFetch(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (resp.ok) {
      setSupportTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                status: patch.status,
                adminResponse: patch.adminResponse ?? t.adminResponse,
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
    }
  };

  const handleIssueRefund = async (input: {
    transactionId?: string;
    externalOrderId?: string;
    ticketId?: string;
    userEmail?: string;
    amountUsd?: number;
    reason?: string;
    downgradeToFree?: boolean;
  }): Promise<{ ok: boolean; message: string }> => {
    const resp = await apiFetch('/api/admin/refunds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
    if (!resp.ok || !data.ok) {
      return { ok: false, message: data.error || `Refund failed (HTTP ${resp.status}).` };
    }
    await loadAll();
    return { ok: true, message: data.message || 'Refund processed successfully.' };
  };

  if (authState === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] dark:bg-[#050911] text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[#0B6B56] dark:text-[#8DF4D6]" />
          Verifying founder admin session...
        </div>
      </div>
    );
  }

  if (authState === 'forbidden') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] dark:bg-[#050911] p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/30 p-6 text-center space-y-3">
          <ShieldAlert className="h-8 w-8 text-rose-600 dark:text-rose-400 mx-auto" />
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Founder Admin Access Required
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            This isolated surface is restricted exclusively to verified founder administrator accounts.
          </p>
          <a
            href="/app"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to App
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#050911] text-[#08101C] dark:text-white">
      <header className="sticky top-0 z-40 h-14 border-b border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF]/95 dark:bg-[#050911]/95 backdrop-blur px-4 md:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <a
            href="/app"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B6B56]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Investor App
          </a>
          <span className="font-display text-sm font-bold tracking-tight">
            Prob8 <span className="text-[#0B6B56] dark:text-[#8DF4D6]">Internal Admin</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {adminEmail}
          </span>
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label="Toggle theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2EBEB] dark:border-[#172A46] text-slate-600 dark:text-slate-300"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="pb-12">
        <ErrorBoundary fallbackTitle="Admin Command Center Error">
          <AdminDashboardView
            adminEmail={adminEmail}
            users={users}
            promoCodes={promoCodes}
            affiliates={affiliates}
            stagedBatches={stagedBatches}
            integrationRequests={integrationRequests}
            customIntegrations={customIntegrations}
            paymentSettings={paymentSettings}
            ledgerTransactions={ledgerTransactions}
            supportTickets={supportTickets}
            onChangeUserTier={handleChangeUserTier}
            onToggleUserStatus={handleToggleUserStatus}
            onTriggerPasswordReset={handleTriggerPasswordReset}
            onCreatePromoCode={handleCreatePromoCode}
            onTogglePromoActive={handleTogglePromoActive}
            onMarkAffiliatePaid={handleMarkAffiliatePaid}
            onGenerateStagedAffiliateBatch={handleGenerateStagedAffiliateBatch}
            onApproveStagedAffiliateBatch={handleApproveStagedAffiliateBatch}
            onUpdateIntegrationRequestStatus={handleUpdateIntegrationRequestStatus}
            onAddCustomIntegration={handleAddCustomIntegration}
            onToggleCustomIntegration={handleToggleCustomIntegration}
            onUpdateCustomIntegrationStatus={handleUpdateCustomIntegrationStatus}
            onDeleteCustomIntegration={handleDeleteCustomIntegration}
            onSavePaymentSettings={handleSavePaymentSettings}
            onUpdateSupportTicket={handleUpdateSupportTicket}
            onIssueRefund={handleIssueRefund}
          />
        </ErrorBoundary>
      </main>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <InternalAdminApp />
  </StrictMode>
);
