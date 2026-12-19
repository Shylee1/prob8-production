import React, { useEffect, useState } from 'react';
import { Download, Scale, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { apiFetch } from '../services/dataService';
import type { PrivacyOptOutRequest, UserProfile } from '../types';
import type { StateComplianceRule } from '../utils/stateComplianceMatrix';

interface PrivacyRightsPanelProps {
  profile: UserProfile;
  onOpenLegal?: () => void;
}

const REQUEST_LABELS: Record<PrivacyOptOutRequest['requestType'], string> = {
  data_export: 'DSAR Data Export',
  right_to_delete: 'Right to Delete / PII Scrub',
  do_not_sell_share: 'Do Not Sell or Share',
  owner_suppression: 'Owner / Heir Public Suppression',
  tcpa_global_stop: 'Global TCPA STOP Suppression',
};

export const PrivacyRightsPanel: React.FC<PrivacyRightsPanelProps> = ({
  profile,
  onOpenLegal,
}) => {
  const [rule, setRule] = useState<StateComplianceRule | null>(null);
  const [requests, setRequests] = useState<PrivacyOptOutRequest[]>([]);
  const [suppressionTarget, setSuppressionTarget] = useState('');
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const activeStateCode = (rule?.stateCode || profile.homeState || 'OH').toUpperCase();
  const activeStateName = rule?.stateName || activeStateCode;

  useEffect(() => {
    let cancelled = false;
    const code = encodeURIComponent((profile.homeState || 'OH').toUpperCase());
    void apiFetch(`/api/compliance/rules?state=${code}`)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: { rule?: StateComplianceRule | null } | null) => {
        if (!cancelled && data?.rule) setRule(data.rule);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [profile.homeState]);

  const loadRequests = async () => {
    try {
      const resp = await apiFetch('/api/compliance/dsar');
      if (resp.ok) {
        const data = (await resp.json()) as { requests?: PrivacyOptOutRequest[] };
        setRequests(Array.isArray(data.requests) ? data.requests : []);
      }
    } catch {
      // ignore offline read errors
    }
  };

  useEffect(() => {
    void loadRequests();
  }, [profile.email]);

  const submitDsar = async (requestType: PrivacyOptOutRequest['requestType'], customTarget?: string) => {
    setIsBusy(true);
    setStatusMsg(null);
    try {
      const resp = await apiFetch('/api/compliance/dsar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: activeStateCode,
          requestType,
          targetPhoneOrAddress: customTarget || suppressionTarget.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string; request?: PrivacyOptOutRequest };
      if (!resp.ok || !data.ok) {
        setStatusMsg(data.error || 'Unable to record privacy request.');
        return;
      }
      if (data.request) {
        setRequests((prev) => [data.request!, ...prev]);
      }
      setSuppressionTarget('');
      setNotes('');
      setStatusMsg(`${REQUEST_LABELS[requestType]} logged for ${activeStateName}.`);
    } catch {
      setStatusMsg('Network error while submitting privacy request.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportData = async (format: 'json' | 'csv') => {
    setIsBusy(true);
    setStatusMsg(null);
    try {
      const resp = await apiFetch(`/api/compliance/dsar/export?format=${format}`);
      if (!resp.ok) {
        setStatusMsg(`Export failed (HTTP ${resp.status}).`);
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `prob8-dsar-export-${activeStateCode.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`DSAR ${format.toUpperCase()} export downloaded.`);
      void loadRequests();
    } catch {
      setStatusMsg('Export failed. Please retry.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section
      data-testid="privacy-rights-dsar-panel"
      className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
            State Privacy Rights, DSAR &amp; Suppression Center
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active statute:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {rule ? rule.statePrivacyAct : 'Loading jurisdiction rule...'}
            </strong>
            {rule?.biometricPrivacyAct ? ` · Biometric: ${rule.biometricPrivacyAct}` : ''} ({activeStateName})
          </p>
        </div>
        {onOpenLegal && (
          <button
            type="button"
            onClick={onOpenLegal}
            data-agent-action="settings.open_legal_hub"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0B6B56]/40 bg-[#E8FAF4] dark:bg-[#0B6B56]/20 px-3 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#d4f5ea] dark:hover:bg-[#0B6B56]/30"
          >
            <Scale className="h-3.5 w-3.5" />
            Open Full Legal &amp; Agreements Hub
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-[#0B6B56]/30 bg-[#E8FAF4]/60 dark:bg-[#0B6B56]/15 px-3 py-2 text-xs font-medium text-[#0B6B56] dark:text-[#8DF4D6]">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleExportData('json')}
          data-agent-action="dsar.export_json"
          className="flex items-center justify-center gap-2 h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#0B6B56]"
        >
          <Download className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
          Export My Data (JSON)
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleExportData('csv')}
          data-agent-action="dsar.export_csv"
          className="flex items-center justify-center gap-2 h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white hover:border-[#0B6B56]"
        >
          <Download className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
          Export My Data (CSV)
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void submitDsar('do_not_sell_share')}
          data-agent-action="dsar.do_not_sell_share"
          className="flex items-center justify-center gap-2 h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white hover:border-amber-500"
        >
          <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          Do Not Sell / Share
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void submitDsar('right_to_delete')}
          data-agent-action="dsar.right_to_delete"
          className="flex items-center justify-center gap-2 h-11 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:border-rose-500"
        >
          <Trash2 className="h-4 w-4" />
          Request Deletion / PII Scrub
        </button>
      </div>

      <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-4 space-y-3">
        <p className="text-xs font-bold text-slate-900 dark:text-white">
          Owner / Heir Public Record Suppression or Global TCPA STOP
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={suppressionTarget}
            onChange={(e) => setSuppressionTarget(e.target.value)}
            placeholder="Phone number or property address"
            className="h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Reason / relationship (optional)"
            className="h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isBusy || !suppressionTarget.trim()}
              onClick={() => void submitDsar('owner_suppression')}
              className="flex-1 h-10 rounded-xl bg-[#0B6B56] px-3 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
            >
              Suppress Record
            </button>
            <button
              type="button"
              disabled={isBusy || !suppressionTarget.trim()}
              onClick={() => void submitDsar('tcpa_global_stop')}
              className="h-10 rounded-xl border border-amber-500/50 px-3 text-xs font-semibold text-amber-700 dark:text-amber-300 disabled:opacity-50"
            >
              STOP
            </button>
          </div>
        </div>
      </div>

      {requests.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Submitted Requests ({requests.length})
          </p>
          <div className="divide-y divide-[#E2EBEB] dark:divide-[#172A46] rounded-xl border border-[#E2EBEB] dark:border-[#172A46] overflow-hidden">
            {requests.slice(0, 10).map((req) => (
              <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs bg-white dark:bg-[#08101C]">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {REQUEST_LABELS[req.requestType]}
                  </span>
                  <span className="ml-2 text-slate-500 dark:text-slate-400">
                    {req.stateCode} · {new Date(req.createdAt).toLocaleDateString()}
                  </span>
                  {req.targetPhoneOrAddress && (
                    <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Target: {req.targetPhoneOrAddress}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#0B6B56] dark:text-[#8DF4D6]">
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
