import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  DollarSign,
  Gift,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiFetch } from '../services/dataService';
import type {
  AffiliateReferral,
  RegisteredUserRecord,
  StagedAffiliateBatch,
} from '../types';
import { formatCurrency, formatDateShort } from '../utils/formatters';

interface AdminInvestigationPanelProps {
  users: RegisteredUserRecord[];
  affiliates: AffiliateReferral[];
  stagedBatches: StagedAffiliateBatch[];
  onRefreshBatches?: (batches: StagedAffiliateBatch[]) => void;
  onNotify: (msg: string) => void;
}

interface PayoutEngineConfig {
  cadence: 'biweekly' | 'monthly';
  reviewWindowHours: number;
  netMaturityDays: number;
  updatedAt?: string;
}

interface AnomalyFinding {
  batchId: string;
  affiliateId?: string;
  code: string;
  severity: 'warn' | 'critical';
  message: string;
}

interface OsintResult {
  checkedAt: string;
  domainChecks: Array<{
    domain: string;
    hasMx: boolean;
    mxRecords: string[];
    aRecords: string[];
    hasSpf: boolean;
    spfRecord: string | null;
    hasDmarc: boolean;
    dmarcRecord: string | null;
    riskNote: string | null;
  }>;
  discrepancies: Array<{
    type: string;
    severity: 'info' | 'warn' | 'critical';
    detail: string;
    entities: string[];
  }>;
  asnVpnStatus: string;
  asnVpnNote: string;
  vaultCounts: {
    vault2Subscribers: number;
    vault3Affiliates: number;
  };
}

export const AdminInvestigationPanel: React.FC<AdminInvestigationPanelProps> = ({
  users,
  affiliates,
  stagedBatches: initialBatches,
  onRefreshBatches,
  onNotify,
}) => {
  const [activeVault, setActiveVault] = useState<'vault3' | 'vault2'>('vault3');
  const [selectedAffiliateId, setSelectedAffiliateId] = useState<string>(affiliates[0]?.id || '');
  const [selectedReferralEmails, setSelectedReferralEmails] = useState<Set<string>>(new Set());
  const [batches, setBatches] = useState<StagedAffiliateBatch[]>(initialBatches);

  useEffect(() => {
    setBatches(initialBatches);
  }, [initialBatches]);

  const [config, setConfig] = useState<PayoutEngineConfig>({
    cadence: 'biweekly',
    reviewWindowHours: 48,
    netMaturityDays: 30,
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [findings, setFindings] = useState<AnomalyFinding[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Manual bonus form
  const [bonusAffiliateId, setBonusAffiliateId] = useState<string>(affiliates[0]?.id || '');
  const [bonusAmount, setBonusAmount] = useState('250');
  const [bonusNote, setBonusNote] = useState('Top Q4 referral competition bonus');

  // OSINT input
  const [osintEmailsText, setOsintEmailsText] = useState('');
  const [osintDomainsText, setOsintDomainsText] = useState('');
  const [osintIpsText, setOsintIpsText] = useState('');
  const [runningOsint, setRunningOsint] = useState(false);
  const [osintResult, setOsintResult] = useState<OsintResult | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch('/api/admin/payout-batches/config');
        if (res.ok) {
          const data = (await res.json()) as { config?: PayoutEngineConfig };
          if (data.config) setConfig(data.config);
        }
      } catch {
        // leave defaults
      }
    })();
  }, []);

  const selectedAffiliate = useMemo(
    () => affiliates.find((a) => a.id === selectedAffiliateId) || null,
    [affiliates, selectedAffiliateId]
  );

  // Match referrals in Vault 2 belonging to the highlighted affiliate (by email/code hint or state cluster)
  const matchedReferrals = useMemo(() => {
    if (!selectedAffiliate) return [];
    const codeLower = selectedAffiliate.referralCode.toLowerCase();
    const emailDomain = selectedAffiliate.partnerEmail.split('@')[1]?.toLowerCase() || '';
    return users.filter((u) => {
      if (u.referredByAffiliateId && u.referredByAffiliateId === selectedAffiliate.id) return true;
      if (u.referredBy && u.referredBy.toLowerCase() === codeLower) return true;
      if (u.email.toLowerCase() === selectedAffiliate.partnerEmail.toLowerCase()) return true;
      if (emailDomain && !['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com'].includes(emailDomain)) {
        return u.email.toLowerCase().endsWith(`@${emailDomain}`);
      }
      return false;
    });
  }, [selectedAffiliate, users]);

  const handleBatchSelectAffiliateReferrals = () => {
    if (!selectedAffiliate) return;
    const emails = new Set<string>([selectedAffiliate.partnerEmail.toLowerCase()]);
    for (const u of matchedReferrals) emails.add(u.email.toLowerCase());
    setSelectedReferralEmails(emails);
    const emailList = Array.from(emails);
    setOsintEmailsText(emailList.join('\n'));
    const domains = Array.from(new Set(emailList.map((e) => e.split('@')[1]).filter(Boolean)));
    setOsintDomainsText(domains.join(', '));
    onNotify(`Batch-selected ${emails.size} account(s) tied to ${selectedAffiliate.partnerName}.`);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await apiFetch('/api/admin/payout-batches/config', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      const data = (await res.json()) as { ok?: boolean; config?: PayoutEngineConfig; error?: string };
      if (!res.ok || !data.ok) {
        onNotify(data.error || 'Failed to update payout engine config.');
        return;
      }
      if (data.config) setConfig(data.config);
      onNotify(`Saved payday cadence (${data.config?.cadence}, ${data.config?.reviewWindowHours}h review window, NET-${data.config?.netMaturityDays}).`);
    } finally {
      setSavingConfig(false);
    }
  };

  const syncBatches = (next: StagedAffiliateBatch[]) => {
    setBatches(next);
    onRefreshBatches?.(next);
  };

  const handleRunAnomalyScan = async () => {
    setScanning(true);
    try {
      const res = await apiFetch('/api/admin/payout-batches/run-anomaly-scan', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; findings?: AnomalyFinding[]; batches?: StagedAffiliateBatch[]; error?: string };
      if (!res.ok || !data.ok) {
        onNotify(data.error || 'Anomaly scan failed.');
        return;
      }
      setFindings(data.findings || []);
      if (Array.isArray(data.batches)) syncBatches(data.batches);
      onNotify(`Anomaly scan complete: ${data.findings?.length || 0} finding(s) detected.`);
    } finally {
      setScanning(false);
    }
  };

  const handleToggleBatchHalt = async (batch: StagedAffiliateBatch) => {
    setBusyKey(`batch:${batch.id}`);
    try {
      const res = await apiFetch(`/api/admin/payout-batches/${encodeURIComponent(batch.id)}/halt`, {
        method: 'POST',
        body: JSON.stringify({
          halted: !batch.halted,
          reason: !batch.halted ? 'Manual halt from Investigation Desk' : '',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; batches?: StagedAffiliateBatch[]; error?: string };
      if (!res.ok || !data.ok) {
        onNotify(data.error || 'Batch halt update failed.');
        return;
      }
      if (Array.isArray(data.batches)) syncBatches(data.batches);
      onNotify(!batch.halted ? `Halted batch ${batch.periodLabel}.` : `Resumed batch ${batch.periodLabel}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleItemAction = async (batchId: string, affiliateId: string, action: 'halt' | 'release') => {
    setBusyKey(`item:${batchId}:${affiliateId}`);
    try {
      const res = await apiFetch(
        `/api/admin/payout-batches/${encodeURIComponent(batchId)}/items/${encodeURIComponent(affiliateId)}/${action}`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: action === 'halt' ? 'Held for OSINT / tax review' : undefined }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; batches?: StagedAffiliateBatch[]; error?: string };
      if (!res.ok || !data.ok) {
        onNotify(data.error || `Failed to ${action} payout item.`);
        return;
      }
      if (Array.isArray(data.batches)) syncBatches(data.batches);
      onNotify(action === 'halt' ? 'Halted individual payout item.' : 'Released repaired payout item.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleStageBonus = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('bonus');
    try {
      const res = await apiFetch('/api/admin/payout-batches/manual-bonus', {
        method: 'POST',
        body: JSON.stringify({
          affiliateId: bonusAffiliateId,
          amountUsd: Number(bonusAmount),
          note: bonusNote,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; batches?: StagedAffiliateBatch[]; error?: string };
      if (!res.ok || !data.ok) {
        onNotify(data.error || 'Could not stage manual bonus payout.');
        return;
      }
      if (Array.isArray(data.batches)) syncBatches(data.batches);
      onNotify('Manual bonus payout staged inside review window (audit-logged).');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunOsint = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunningOsint(true);
    try {
      const emails = osintEmailsText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      const domains = osintDomainsText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      const ips = osintIpsText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
      const res = await apiFetch('/api/admin/osint/crosscheck', {
        method: 'POST',
        body: JSON.stringify({ emails, domains, ips, affiliateId: selectedAffiliateId || undefined }),
      });
      const data = (await res.json()) as OsintResult & { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onNotify(data.error || 'OSINT cross-check failed.');
        return;
      }
      setOsintResult(data);
      onNotify(`OSINT check complete: ${data.domainChecks.length} domain(s), ${data.discrepancies.length} discrepancy(s).`);
    } finally {
      setRunningOsint(false);
    }
  };

  const awaitingBatches = batches.filter((b) => b.status === 'awaiting_approval');

  return (
    <div className="space-y-6">
      {/* Staged Payday Engine Config & Anomaly Scan */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Autonomous Staged Affiliate Payday Engine
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Strict NET-30 maturation minimum (no instant payouts). Configurable 24h–72h pre-payout review window with anomaly audit scanning.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunAnomalyScan}
            disabled={scanning}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
            data-testid="run-anomaly-scan-btn"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning...' : 'Run Anomaly Scan'}
          </button>
        </div>

        <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Payout Cadence
            <select
              value={config.cadence}
              onChange={(e) => setConfig((c) => ({ ...c, cadence: e.target.value as 'biweekly' | 'monthly' }))}
              className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            >
              <option value="biweekly">Bi-Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Review Window (24h–72h)
            <input
              type="number"
              min={24}
              max={72}
              value={config.reviewWindowHours}
              onChange={(e) => setConfig((c) => ({ ...c, reviewWindowHours: Number(e.target.value) }))}
              className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            NET Maturity Days (min 30)
            <input
              type="number"
              min={30}
              max={120}
              value={config.netMaturityDays}
              onChange={(e) => setConfig((c) => ({ ...c, netMaturityDays: Math.max(30, Number(e.target.value)) }))}
              className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={savingConfig}
            className="h-9 rounded-xl border border-[#0B6B56] px-4 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#0B6B56]/10 disabled:opacity-50"
          >
            {savingConfig ? 'Saving...' : 'Save Schedule'}
          </button>
        </form>

        {findings.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-300/60 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 p-3">
            <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              Latest Scan Findings ({findings.length})
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {findings.map((f, idx) => (
                <div key={`${f.batchId}-${idx}`} className="text-xs flex items-start gap-2">
                  <span
                    className={`font-bold uppercase text-[10px] px-1.5 py-0.5 rounded ${
                      f.severity === 'critical'
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {f.severity}
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">
                    <strong>{f.code}:</strong> {f.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Staged Batches with Halt/Release */}
        <div className="space-y-3">
          {awaitingBatches.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-[#E2EBEB] dark:border-[#172A46] p-4">
              No staged payout batches awaiting approval. Generate one in Affiliates & Dossiers or stage a manual bonus below.
            </div>
          ) : (
            awaitingBatches.map((batch) => (
              <div
                key={batch.id}
                className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {batch.periodLabel}
                      {batch.halted && (
                        <span className="rounded-md bg-red-600/15 px-2 py-0.5 text-[10px] font-bold uppercase text-red-600 dark:text-red-400">
                          Batch Halted
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Total Payable: {formatCurrency(batch.totalUsd)} · Created {formatDateShort(batch.createdAt)}
                      {batch.lastAnomalyScanAt ? ` · Last Scan ${formatDateShort(batch.lastAnomalyScanAt)}` : ''}
                      {batch.reviewEndsAt ? ` · Review Window Ends ${formatDateShort(batch.reviewEndsAt)}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `batch:${batch.id}`}
                    onClick={() => handleToggleBatchHalt(batch)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${
                      batch.halted
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-red-600 text-white hover:bg-red-700'
                    }`}
                  >
                    {batch.halted ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                    {batch.halted ? 'Resume Batch' : 'Halt Entire Batch'}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-slate-500">
                        <th className="py-1.5 pr-3">Affiliate</th>
                        <th className="py-1.5 pr-3">Amount</th>
                        <th className="py-1.5 pr-3">Tax Form</th>
                        <th className="py-1.5 pr-3">Flags / Status</th>
                        <th className="py-1.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {batch.items.map((item) => {
                        const rowKey = `item:${batch.id}:${item.affiliateId}`;
                        return (
                          <tr key={item.affiliateId} className="border-b border-[#E2EBEB]/50 dark:border-[#172A46]/50">
                            <td className="py-2 pr-3">
                              <div className="font-semibold text-slate-900 dark:text-white">{item.partnerName}</div>
                              <div className="text-[11px] text-slate-500">{item.partnerEmail} · {item.payoutDestination}</div>
                            </td>
                            <td className="py-2 pr-3 font-semibold">{formatCurrency(item.amountUsd)}</td>
                            <td className="py-2 pr-3">
                              {item.taxFormReady ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Ready</span>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">Missing</span>
                              )}
                            </td>
                            <td className="py-2 pr-3">
                              <div className="flex flex-wrap gap-1">
                                {item.halted && (
                                  <span className="rounded bg-red-600/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-400">
                                    Halted
                                  </span>
                                )}
                                {item.releasedAt && !item.halted && (
                                  <span className="rounded bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                    Released
                                  </span>
                                )}
                                {item.isBonus && (
                                  <span className="rounded bg-indigo-600/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                                    Bonus
                                  </span>
                                )}
                                {(item.anomalyFlags || []).map((flag) => (
                                  <span key={flag} className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                    {flag}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-2 text-right space-x-2">
                              {item.halted ? (
                                <button
                                  type="button"
                                  disabled={busyKey === rowKey}
                                  onClick={() => handleItemAction(batch.id, item.affiliateId, 'release')}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <PlayCircle className="h-3 w-3" /> Release
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyKey === rowKey}
                                  onClick={() => handleItemAction(batch.id, item.affiliateId, 'halt')}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-500 px-2.5 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  <PauseCircle className="h-3 w-3" /> Halt
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Manual Bonus Payout Trigger */}
        <form onSubmit={handleStageBonus} className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-[#E2EBEB] dark:border-[#172A46] items-end">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Ad-Hoc Bonus Affiliate
            <select
              value={bonusAffiliateId}
              onChange={(e) => setBonusAffiliateId(e.target.value)}
              className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            >
              {affiliates.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.partnerName} ({a.referralCode})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Bonus Amount (USD)
            <input
              type="number"
              min="1"
              step="0.01"
              value={bonusAmount}
              onChange={(e) => setBonusAmount(e.target.value)}
              className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Competition / Milestone Note
            <input
              type="text"
              value={bonusNote}
              onChange={(e) => setBonusNote(e.target.value)}
              className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={busyKey === 'bonus' || !bonusAffiliateId}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Gift className="h-3.5 w-3.5" />
            Stage Bonus Payout
          </button>
        </form>
      </section>

      {/* Vault 3 vs Vault 2 Toggle + Batch Select */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Fraud Investigation Desk: Vault 3 vs. Vault 2
            </h2>
          </div>
          <div className="inline-flex rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-1">
            <button
              type="button"
              onClick={() => setActiveVault('vault3')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeVault === 'vault3'
                  ? 'bg-[#0B6B56] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              data-testid="vault3-toggle-btn"
            >
              Vault 3: Affiliate Brain ({affiliates.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveVault('vault2')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeVault === 'vault2'
                  ? 'bg-[#0B6B56] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              data-testid="vault2-toggle-btn"
            >
              Vault 2: Subscriber Brain ({users.length})
            </button>
          </div>
        </div>

        {activeVault === 'vault3' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Select affiliate to investigate"
                value={selectedAffiliateId}
                onChange={(e) => setSelectedAffiliateId(e.target.value)}
                className="h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs min-w-[260px]"
              >
                {affiliates.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.partnerName} — {a.referralCode} ({a.activeProConversions} active)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBatchSelectAffiliateReferrals}
                disabled={!selectedAffiliate}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
                data-testid="batch-select-referrals-btn"
              >
                <Users className="h-3.5 w-3.5" />
                1-Click Batch Select Referrals
              </button>
              {selectedReferralEmails.size > 0 && (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {selectedReferralEmails.size} account(s) queued for OSINT check
                </span>
              )}
            </div>
            {selectedAffiliate && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
                  <div className="text-slate-500">Partner & Payout</div>
                  <div className="font-bold mt-1">{selectedAffiliate.partnerName}</div>
                  <div className="text-slate-600 dark:text-slate-300">{selectedAffiliate.partnerEmail}</div>
                  <div className="text-slate-500 mt-1">{selectedAffiliate.payoutMethod}: {selectedAffiliate.payoutDestination}</div>
                </div>
                <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
                  <div className="text-slate-500">Performance & Tax</div>
                  <div className="font-bold mt-1">{selectedAffiliate.activeProConversions} active / {selectedAffiliate.lifetimeConversions} lifetime</div>
                  <div className="text-slate-600 dark:text-slate-300">Paid YTD: {formatCurrency(selectedAffiliate.totalPaidUsd)}</div>
                  <div className="text-slate-500 mt-1">{selectedAffiliate.taxFormType}: {selectedAffiliate.signedTaxForm ? 'Signed' : 'Pending'}</div>
                </div>
                <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
                  <div className="text-slate-500">Matched Vault 2 Accounts</div>
                  <div className="font-bold mt-1">{matchedReferrals.length} linked subscriber record(s)</div>
                  <div className="text-slate-500 mt-1">State: {selectedAffiliate.stateOfResidence}</div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-slate-500">
                  <th className="py-1.5 pr-3">Select</th>
                  <th className="py-1.5 pr-3">Email</th>
                  <th className="py-1.5 pr-3">Tier</th>
                  <th className="py-1.5 pr-3">Home State</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const checked = selectedReferralEmails.has(u.email.toLowerCase());
                  return (
                    <tr key={u.id} className="border-b border-[#E2EBEB]/50 dark:border-[#172A46]/50">
                      <td className="py-1.5 pr-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          aria-label={`Select ${u.email}`}
                          onChange={() => {
                            const next = new Set(selectedReferralEmails);
                            if (checked) next.delete(u.email.toLowerCase());
                            else next.add(u.email.toLowerCase());
                            setSelectedReferralEmails(next);
                            setOsintEmailsText(Array.from(next).join('\n'));
                          }}
                        />
                      </td>
                      <td className="py-1.5 pr-3 font-medium">{u.email}</td>
                      <td className="py-1.5 pr-3">{u.subscriptionTier}</td>
                      <td className="py-1.5 pr-3">{u.homeState || '—'}</td>
                      <td className="py-1.5">{u.status || 'active'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Built-in OSINT Cross-Check Tools */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Search className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            Open-Source OSINT Cross-Check (DNS / MX / SPF / DMARC + Graph Correlation)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Zero-API-key server-side checks via Node DNS plus internal email alias, payout destination, and Vault 2 ↔ Vault 3 correlation.
          </p>
        </div>

        <form onSubmit={handleRunOsint} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Emails (comma or newline separated)
            <textarea
              rows={3}
              value={osintEmailsText}
              onChange={(e) => setOsintEmailsText(e.target.value)}
              placeholder="alice@example.com, alice+2@example.com"
              className="mt-1 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] p-2.5 text-xs"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Domains (auto-extracted from emails)
            <textarea
              rows={3}
              value={osintDomainsText}
              onChange={(e) => setOsintDomainsText(e.target.value)}
              placeholder="example.com"
              className="mt-1 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] p-2.5 text-xs"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            IPs to Cluster-Check (optional)
            <textarea
              rows={3}
              value={osintIpsText}
              onChange={(e) => setOsintIpsText(e.target.value)}
              placeholder="203.0.113.10, 203.0.113.10"
              className="mt-1 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] p-2.5 text-xs"
            />
          </label>
          <div className="md:col-span-3 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Note: Live third-party ASN/VPN reputation feeds are not configured; DNS + internal correlation run directly on the server.
            </span>
            <button
              type="submit"
              disabled={runningOsint}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
              data-testid="run-osint-btn"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {runningOsint ? 'Checking...' : 'Run OSINT Cross-Check'}
            </button>
          </div>
        </form>

        {osintResult && (
          <div className="space-y-4 pt-2 border-t border-[#E2EBEB] dark:border-[#172A46]">
            <div className="text-[11px] text-slate-500">
              Checked {formatDateShort(osintResult.checkedAt)} · ASN/VPN Mode: <strong>{osintResult.asnVpnStatus}</strong> — {osintResult.asnVpnNote}
            </div>

            {osintResult.discrepancies.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                No cross-account alias, payout, or Vault 2 ↔ Vault 3 discrepancies detected.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Discrepancies ({osintResult.discrepancies.length})
                </div>
                {osintResult.discrepancies.map((d, idx) => (
                  <div
                    key={`${d.type}-${idx}`}
                    className="rounded-xl border border-red-300/60 dark:border-red-800/60 bg-red-50/50 dark:bg-red-950/20 p-3 text-xs"
                  >
                    <div className="font-bold text-red-700 dark:text-red-300">{d.type} ({d.severity})</div>
                    <div className="text-slate-700 dark:text-slate-200 mt-0.5">{d.detail}</div>
                    <div className="text-[11px] text-slate-500 mt-1">Entities: {d.entities.join(', ')}</div>
                  </div>
                ))}
              </div>
            )}

            {osintResult.domainChecks.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Domain DNS / MX / SPF / DMARC Checks
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {osintResult.domainChecks.map((dc) => (
                    <div key={dc.domain} className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3 text-xs space-y-1">
                      <div className="font-bold flex items-center justify-between">
                        <span>{dc.domain}</span>
                        <span className={dc.hasMx ? 'text-emerald-600' : 'text-red-600'}>
                          {dc.hasMx ? 'MX Valid' : 'No MX'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        MX: {dc.mxRecords.length > 0 ? dc.mxRecords.join('; ') : 'None'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        A: {dc.aRecords.length > 0 ? dc.aRecords.join(', ') : 'None'}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${dc.hasSpf ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                          SPF: {dc.hasSpf ? 'Present' : 'Missing'}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${dc.hasDmarc ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                          DMARC: {dc.hasDmarc ? 'Present' : 'Missing'}
                        </span>
                      </div>
                      {dc.riskNote && (
                        <div className="text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1 pt-1">
                          <ShieldCheck className="h-3 w-3" /> {dc.riskNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
