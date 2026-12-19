import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch, fetchAdminAuditLogs } from '../services/dataService';
import type { AgentApiKeyRecord, PrivacyOptOutRequest } from '../types';
import { formatDateShort } from '../utils/formatters';

interface AdminOpsSettingsPanelProps {
  onNotify: (msg: string) => void;
}

interface AdminAlertSettings {
  webPushEnabled: boolean;
  emailEnabled: boolean;
  smsAlertsEnabled: false;
  recipientEmail: string;
  emergencyCategories: string[];
  alertLoopActive: boolean;
  activeIncident: {
    id: string;
    category: string;
    title: string;
    summary: string;
    triggeredAt: string;
    repeatCount: number;
  } | null;
  lastAlertSentAt: string | null;
  acknowledgedAt: string | null;
}

interface AuditLogRow {
  id: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  stateCode?: string;
  ipAddress?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function playEmergencyBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, 220);
  } catch {
    // audio blocked by autoplay policy
  }
}

export const AdminOpsSettingsPanel: React.FC<AdminOpsSettingsPanelProps> = ({ onNotify }) => {
  // Alerts & 5-min watchdog
  const [alertSettings, setAlertSettings] = useState<AdminAlertSettings>({
    webPushEnabled: true,
    emailEnabled: true,
    smsAlertsEnabled: false,
    recipientEmail: '',
    emergencyCategories: ['financial_anomaly', 'fraud_alert', 'mass_system_failure'],
    alertLoopActive: false,
    activeIncident: null,
    lastAlertSentAt: null,
    acknowledgedAt: null,
  });
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [outbox, setOutbox] = useState<Array<{ id: string; recipientEmail: string; subject: string; category: string; status: string; createdAt: string }>>([]);

  // AI endpoint config (write-only API key)
  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiModelId, setAiModelId] = useState('llama3.1:8b');
  const [aiApiKeyDraft, setAiApiKeyDraft] = useState('');
  const [aiApiKeyConfigured, setAiApiKeyConfigured] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

  // DSAR Queue
  const [dsarRequests, setDsarRequests] = useState<PrivacyOptOutRequest[]>([]);
  const [dsarStatusFilter, setDsarStatusFilter] = useState<'all' | PrivacyOptOutRequest['status']>('all');

  // Agent Keys
  const [agentKeys, setAgentKeys] = useState<Array<AgentApiKeyRecord & { userEmail?: string }>>([]);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [loadingOps, setLoadingOps] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadingOps(true);
    try {
      const [alertRes, outboxRes, aiRes, dsarRes, keysRes, logs] = await Promise.all([
        apiFetch('/api/admin/alerts/settings').catch(() => null),
        apiFetch('/api/admin/alerts/outbox').catch(() => null),
        apiFetch('/api/admin/ai/config').catch(() => null),
        apiFetch('/api/admin/dsar').catch(() => null),
        apiFetch('/api/admin/agent-keys').catch(() => null),
        fetchAdminAuditLogs(500).catch(() => []),
      ]);
      if (alertRes?.ok) {
        const d = (await alertRes.json()) as { settings?: AdminAlertSettings };
        if (d.settings) setAlertSettings(d.settings);
      }
      if (outboxRes?.ok) {
        const d = (await outboxRes.json()) as { messages?: typeof outbox };
        if (Array.isArray(d.messages)) setOutbox(d.messages);
      }
      if (aiRes?.ok) {
        const d = (await aiRes.json()) as { config?: { baseUrl: string; modelId: string; apiKeyConfigured: boolean } };
        if (d.config) {
          setAiBaseUrl(d.config.baseUrl || '');
          setAiModelId(d.config.modelId || 'llama3.1:8b');
          setAiApiKeyConfigured(Boolean(d.config.apiKeyConfigured));
        }
      }
      if (dsarRes?.ok) {
        const d = (await dsarRes.json()) as { requests?: PrivacyOptOutRequest[] };
        if (Array.isArray(d.requests)) setDsarRequests(d.requests);
      }
      if (keysRes?.ok) {
        const d = (await keysRes.json()) as { keys?: Array<AgentApiKeyRecord & { userEmail?: string }> };
        if (Array.isArray(d.keys)) setAgentKeys(d.keys);
      }
      setAuditLogs((logs as unknown as AuditLogRow[]) || []);
    } finally {
      setLoadingOps(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Audible 5-min reminder chime while emergency loop is active in the browser
  useEffect(() => {
    if (!alertSettings.alertLoopActive) return;
    playEmergencyBeep();
    const t = setInterval(() => playEmergencyBeep(), 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [alertSettings.alertLoopActive]);

  const handleSaveAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAlerts(true);
    try {
      const res = await apiFetch('/api/admin/alerts/settings', {
        method: 'PUT',
        body: JSON.stringify({
          webPushEnabled: alertSettings.webPushEnabled,
          emailEnabled: alertSettings.emailEnabled,
          recipientEmail: alertSettings.recipientEmail,
          emergencyCategories: alertSettings.emergencyCategories,
        }),
      });
      const d = (await res.json()) as { ok?: boolean; settings?: AdminAlertSettings; error?: string };
      if (!res.ok || !d.ok) {
        onNotify(d.error || 'Failed to save alert settings.');
        return;
      }
      if (d.settings) setAlertSettings(d.settings);
      onNotify('Saved admin alert preferences (Web Push + Email only; zero SMS).');
    } finally {
      setSavingAlerts(false);
    }
  };

  const handleTriggerTestEmergency = async () => {
    const res = await apiFetch('/api/admin/alerts/trigger-emergency', {
      method: 'POST',
      body: JSON.stringify({
        category: 'financial_anomaly',
        title: 'Test Emergency Loop Alert',
        summary: 'Verifies 5-minute alert_loop_active watchdog (Email outbox + Web Push).',
      }),
    });
    const d = (await res.json()) as { ok?: boolean; settings?: AdminAlertSettings; error?: string };
    if (res.ok && d.settings) {
      setAlertSettings(d.settings);
      onNotify('Emergency alert loop activated. Acknowledge below to stop 5-min repeats.');
      void loadAll();
    } else {
      onNotify(d.error || 'Could not trigger emergency alert.');
    }
  };

  const handleAcknowledgeIncident = async () => {
    const res = await apiFetch('/api/admin/alerts/acknowledge', { method: 'POST' });
    const d = (await res.json()) as { ok?: boolean; settings?: AdminAlertSettings; error?: string };
    if (res.ok && d.settings) {
      setAlertSettings(d.settings);
      onNotify('Emergency incident acknowledged. 5-minute alert loop cleared.');
    } else {
      onNotify(d.error || 'Could not acknowledge incident.');
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      const res = await apiFetch('/api/admin/ai/config', {
        method: 'PUT',
        body: JSON.stringify({
          baseUrl: aiBaseUrl,
          modelId: aiModelId,
          ...(aiApiKeyDraft.trim() ? { apiKey: aiApiKeyDraft.trim() } : {}),
        }),
      });
      const d = (await res.json()) as { ok?: boolean; config?: { baseUrl: string; modelId: string; apiKeyConfigured: boolean }; error?: string };
      if (!res.ok || !d.ok) {
        onNotify(d.error || 'Could not save AI endpoint config.');
        return;
      }
      if (d.config) {
        setAiBaseUrl(d.config.baseUrl);
        setAiModelId(d.config.modelId);
        setAiApiKeyConfigured(d.config.apiKeyConfigured);
      }
      setAiApiKeyDraft('');
      onNotify('AI endpoint configuration saved securely on server.');
    } finally {
      setSavingAi(false);
    }
  };

  const handleClearAiKey = async () => {
    const res = await apiFetch('/api/admin/ai/config', {
      method: 'PUT',
      body: JSON.stringify({ clearApiKey: true }),
    });
    if (res.ok) {
      setAiApiKeyConfigured(false);
      onNotify('Cleared stored AI API key.');
    }
  };

  const handleUpdateDsar = async (id: string, status: PrivacyOptOutRequest['status']) => {
    const res = await apiFetch(`/api/admin/dsar/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setDsarRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      onNotify(`Updated DSAR request status to ${status}.`);
    } else {
      onNotify('Failed to update DSAR request.');
    }
  };

  const handleRevokeKey = async (id: string) => {
    const res = await apiFetch(`/api/admin/agent-keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' });
    if (res.ok) {
      setAgentKeys((prev) => prev.map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k)));
      onNotify('Revoked scoped AI-Agent / MCP API key.');
    } else {
      onNotify('Failed to revoke agent key.');
    }
  };

  const filteredDsar = useMemo(
    () => (dsarStatusFilter === 'all' ? dsarRequests : dsarRequests.filter((r) => r.status === dsarStatusFilter)),
    [dsarRequests, dsarStatusFilter]
  );

  const filteredLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.action} ${l.actorEmail || ''} ${l.resourceType || ''} ${l.resourceId || ''} ${l.stateCode || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, auditQuery]);

  const exportAuditCsv = () => {
    const header = 'createdAt,actorEmail,actorRole,action,resourceType,resourceId,stateCode,ipAddress\n';
    const esc = (v?: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const body = filteredLogs
      .map((l) => [esc(l.createdAt), esc(l.actorEmail), esc(l.actorRole), esc(l.action), esc(l.resourceType), esc(l.resourceId), esc(l.stateCode), esc(l.ipAddress)].join(','))
      .join('\n');
    downloadFile(`prob8-audit-logs-${Date.now()}.csv`, header + body, 'text/csv;charset=utf-8');
  };

  const exportAuditJson = () => {
    downloadFile(`prob8-audit-logs-${Date.now()}.json`, JSON.stringify(filteredLogs, null, 2), 'application/json');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
          Operations, Alert Watchdog, DSAR, MCP Keys & Audit Logs
        </h2>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loadingOps}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingOps ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Emergency Alert Loop Banner */}
      {alertSettings.alertLoopActive && alertSettings.activeIncident && (
        <div className="rounded-2xl border-2 border-red-600 bg-red-50 dark:bg-red-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              alert_loop_active — {alertSettings.activeIncident.title}
            </div>
            <div className="text-xs text-red-700/90 dark:text-red-200">
              {alertSettings.activeIncident.summary} · Repeat #{alertSettings.activeIncident.repeatCount} · Repeats every 5 minutes until acknowledged.
            </div>
          </div>
          <button
            type="button"
            onClick={handleAcknowledgeIncident}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700"
            data-testid="ack-emergency-btn"
          >
            <CheckCircle2 className="h-4 w-4" />
            Acknowledge Incident
          </button>
        </div>
      )}

      {/* Toggleable Admin Alerts + AI Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Toggleable Admin Alerts (Web Push + Email Only)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Zero SMS/text alerts. Urgent incidents repeat every 5 minutes until founder acknowledgement.
            </p>
          </div>
          <form onSubmit={handleSaveAlerts} className="space-y-3 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
              <span className="font-semibold">Web Push Alerts</span>
              <input
                type="checkbox"
                checked={alertSettings.webPushEnabled}
                onChange={(e) => setAlertSettings((s) => ({ ...s, webPushEnabled: e.target.checked }))}
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
              <span className="font-semibold">Urgent Email Alerts (SMTP / Outbox)</span>
              <input
                type="checkbox"
                checked={alertSettings.emailEnabled}
                onChange={(e) => setAlertSettings((s) => ({ ...s, emailEnabled: e.target.checked }))}
              />
            </label>
            <label className="block font-semibold text-slate-600 dark:text-slate-300">
              Alert Recipient Email
              <input
                type="email"
                value={alertSettings.recipientEmail}
                onChange={(e) => setAlertSettings((s) => ({ ...s, recipientEmail: e.target.value }))}
                className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={savingAlerts}
                className="h-9 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
              >
                {savingAlerts ? 'Saving...' : 'Save Alert Settings'}
              </button>
              <button
                type="button"
                onClick={handleTriggerTestEmergency}
                className="h-9 rounded-xl border border-amber-500 px-3 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
              >
                Test 5-Min Emergency Loop
              </button>
            </div>
          </form>
          {outbox.length > 0 && (
            <div className="pt-2 border-t border-[#E2EBEB] dark:border-[#172A46] space-y-1 max-h-36 overflow-y-auto">
              <div className="text-[11px] font-bold text-slate-500">Recent Email Outbox ({outbox.length})</div>
              {outbox.slice(0, 6).map((m) => (
                <div key={m.id} className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  [{m.status}] {m.subject} → {m.recipientEmail}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Floating Admin AI Endpoint Config
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connects the universal floating Admin AI chatbox via a server-side proxy. API keys are write-only and never returned to the browser.
            </p>
          </div>
          <form onSubmit={handleSaveAiConfig} className="space-y-3 text-xs">
            <label className="block font-semibold text-slate-600 dark:text-slate-300">
              OpenAI-Compatible Base URL
              <input
                type="url"
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="https://api.example.com/v1"
                className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
              />
            </label>
            <label className="block font-semibold text-slate-600 dark:text-slate-300">
              Model ID
              <input
                type="text"
                value={aiModelId}
                onChange={(e) => setAiModelId(e.target.value)}
                placeholder="llama3.1:8b"
                className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
              />
            </label>
            <label className="block font-semibold text-slate-600 dark:text-slate-300">
              API Key {aiApiKeyConfigured ? '(configured — leave blank to keep)' : '(optional)'}
              <input
                type="password"
                value={aiApiKeyDraft}
                onChange={(e) => setAiApiKeyDraft(e.target.value)}
                placeholder={aiApiKeyConfigured ? '••••••••' : 'Enter secret key'}
                className="mt-1 w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={savingAi}
                className="h-9 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
              >
                {savingAi ? 'Saving...' : 'Save AI Config'}
              </button>
              {aiApiKeyConfigured && (
                <button
                  type="button"
                  onClick={handleClearAiKey}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-red-500 px-3 text-xs font-semibold text-red-600 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear Key
                </button>
              )}
            </div>
          </form>
        </section>
      </div>

      {/* 50-State DSAR Queue */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            50-State Privacy Opt-Out / DSAR Queue ({filteredDsar.length})
          </h3>
          <select
            aria-label="Filter DSAR status"
            value={dsarStatusFilter}
            onChange={(e) => setDsarStatusFilter(e.target.value as 'all' | PrivacyOptOutRequest['status'])}
            className="h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        {filteredDsar.length === 0 ? (
          <div className="text-xs text-slate-500">No DSAR requests matching current filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-slate-500">
                  <th className="py-1.5 pr-3">Requester</th>
                  <th className="py-1.5 pr-3">State</th>
                  <th className="py-1.5 pr-3">Type</th>
                  <th className="py-1.5 pr-3">Created</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredDsar.map((req) => (
                  <tr key={req.id} className="border-b border-[#E2EBEB]/50 dark:border-[#172A46]/50">
                    <td className="py-2 pr-3">{req.requesterEmail}</td>
                    <td className="py-2 pr-3 font-semibold">{req.stateCode}</td>
                    <td className="py-2 pr-3">{req.requestType}</td>
                    <td className="py-2 pr-3">{formatDateShort(req.createdAt)}</td>
                    <td className="py-2">
                      <select
                        aria-label={`Update DSAR ${req.id}`}
                        value={req.status}
                        onChange={(e) => void handleUpdateDsar(req.id, e.target.value as PrivacyOptOutRequest['status'])}
                        className="h-7 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 text-xs"
                      >
                        <option value="pending">Pending</option>
                        <option value="verified">Verified</option>
                        <option value="completed">Completed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* AI-Agent / MCP API Keys */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
          Scoped AI-Agent / MCP API Keys ({agentKeys.length})
        </h3>
        {agentKeys.length === 0 ? (
          <div className="text-xs text-slate-500">No agent API keys provisioned yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-slate-500">
                  <th className="py-1.5 pr-3">Label</th>
                  <th className="py-1.5 pr-3">Prefix</th>
                  <th className="py-1.5 pr-3">Scopes</th>
                  <th className="py-1.5 pr-3">Rate Limit</th>
                  <th className="py-1.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {agentKeys.map((k) => (
                  <tr key={k.id} className="border-b border-[#E2EBEB]/50 dark:border-[#172A46]/50">
                    <td className="py-2 pr-3 font-semibold">{k.label}</td>
                    <td className="py-2 pr-3 font-mono">{k.keyPrefix}…</td>
                    <td className="py-2 pr-3">{k.scopes.join(', ')}</td>
                    <td className="py-2 pr-3">{k.rateLimitRpm} rpm</td>
                    <td className="py-2 text-right">
                      {k.revokedAt ? (
                        <span className="text-slate-400">Revoked</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRevokeKey(k.id)}
                          className="rounded-lg border border-red-500 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Filterable & Exportable Immutable Audit Logs */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Immutable Audit Logs ({filteredLogs.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              placeholder="Filter action, actor, state..."
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              className="h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2.5 text-xs"
            />
            <button
              type="button"
              onClick={exportAuditCsv}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={exportAuditJson}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> JSON
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-slate-500">
                <th className="py-1.5 pr-3">Timestamp</th>
                <th className="py-1.5 pr-3">Actor</th>
                <th className="py-1.5 pr-3">Action</th>
                <th className="py-1.5 pr-3">Resource</th>
                <th className="py-1.5">State</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.slice(0, 150).map((log) => (
                <tr key={log.id} className="border-b border-[#E2EBEB]/50 dark:border-[#172A46]/50">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{formatDateShort(log.createdAt)}</td>
                  <td className="py-1.5 pr-3">{log.actorEmail || 'system'}</td>
                  <td className="py-1.5 pr-3 font-mono text-[11px]">{log.action}</td>
                  <td className="py-1.5 pr-3 text-[11px] text-slate-500">
                    {log.resourceType}{log.resourceId ? `:${log.resourceId.slice(0, 18)}` : ''}
                  </td>
                  <td className="py-1.5">{log.stateCode || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
