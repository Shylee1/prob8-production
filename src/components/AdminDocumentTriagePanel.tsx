import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FileWarning, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../services/dataService';

interface TriageItem {
  sha256: string;
  title: string;
  documentType: string;
  stateCode: string;
  countyName: string;
  caseNumber: string;
  propertyId?: string;
  sourceUrl?: string;
  extractedTextSnippet?: string;
  extractionMethod: string;
  ocrConfidence: number;
  triageStatus: 'auto_parsed' | 'needs_triage' | 'triaged';
  filedDate?: string;
}

interface VaultLintSummary {
  totalNodes: number;
  byScope: Record<string, number>;
  brokenWikilinks: Array<{ sourcePath: string; targetPath: string }>;
  missingRequiredFields: Array<{ vaultPath: string; missing: string[] }>;
  soldPruneCandidates: string[];
  reenteredRestored: string[];
}

export const AdminDocumentTriagePanel: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [items, setItems] = useState<TriageItem[]>([]);
  const [selected, setSelected] = useState<TriageItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [caseNumberDraft, setCaseNumberDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [propertyIdDraft, setPropertyIdDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [filter, setFilter] = useState<'all' | 'needs_triage' | 'triaged'>('needs_triage');
  const [vaultLint, setVaultLint] = useState<VaultLintSummary | null>(null);

  const loadQueue = async (nextFilter = filter) => {
    setLoading(true);
    try {
      const qs = nextFilter === 'all' ? '' : `?status=${encodeURIComponent(nextFilter)}`;
      const resp = await apiFetch(`/api/admin/triage${qs}`);
      if (!resp.ok) return;
      const data = (await resp.json()) as { items?: TriageItem[] };
      const list = data.items || [];
      setItems(list);
      if (list.length > 0 && !selected) {
        selectItem(list[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadLint = async () => {
    const resp = await apiFetch('/api/admin/vaults/lint');
    if (!resp.ok) return;
    const data = (await resp.json()) as { report?: VaultLintSummary };
    if (data.report) setVaultLint(data.report);
  };

  const selectItem = (item: TriageItem) => {
    setSelected(item);
    setCaseNumberDraft(item.caseNumber || '');
    setTitleDraft(item.title || '');
    setPropertyIdDraft(item.propertyId || '');
    setNotesDraft(item.extractedTextSnippet || '');
  };

  useEffect(() => {
    void loadQueue(filter);
    void loadLint();
  }, [filter]);

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const resp = await apiFetch(`/api/admin/triage/${encodeURIComponent(selected.sha256)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseNumber: caseNumberDraft.trim() || undefined,
          title: titleDraft.trim() || undefined,
          propertyId: propertyIdDraft.trim() || undefined,
          extractedTextSnippet: notesDraft.trim() || undefined,
        }),
      });
      if (!resp.ok) {
        onNotify?.('Failed to resolve triage document.');
        return;
      }
      onNotify?.(`Triaged & assigned document ${selected.sha256.slice(0, 10)}.`);
      await loadQueue(filter);
      setSelected(null);
    } finally {
      setSaving(false);
    }
  };

  const safeHref = (raw?: string) => {
    if (!raw) return null;
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
    } catch {
      return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* 5-Vault Custodian Summary */}
      {vaultLint && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1626] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-slate-700 dark:text-slate-200">
            <span className="font-semibold text-slate-900 dark:text-white">Second Brain Vault Lint:</span>{' '}
            {vaultLint.totalNodes} nodes · V1:{vaultLint.byScope.properties || 0} V2:{vaultLint.byScope.users || 0}{' '}
            V3:{vaultLint.byScope.affiliates || 0} V4:{vaultLint.byScope.admin || 0} V5:{vaultLint.byScope.maps || 0} ·{' '}
            Broken links: {vaultLint.brokenWikilinks.length} · Missing fields: {vaultLint.missingRequiredFields.length}
          </div>
          <button
            type="button"
            onClick={() => void loadLint()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Re-run Lint
          </button>
        </section>
      )}

      {/* Triage Queue Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileWarning className="h-5 w-5 text-amber-500" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Manual Document Triage Queue (Stage 3 Fallback)
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {(['needs_triage', 'triaged', 'all'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setSelected(null);
                setFilter(status);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                filter === status
                  ? 'bg-[#0B6B56] text-white border-[#0B6B56]'
                  : 'bg-white dark:bg-[#0D1626] text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {status === 'needs_triage' ? 'Needs Triage' : status === 'triaged' ? 'Triaged' : 'All'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadQueue(filter)}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Side-by-Side Triage Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1626] divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden max-h-[540px] overflow-y-auto">
          {items.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No documents in this triage view. Failed Stage 1 &amp; Stage 2 court PDFs appear here automatically.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.sha256}
                type="button"
                onClick={() => selectItem(item)}
                className={`w-full text-left p-4 transition-colors ${
                  selected?.sha256 === item.sha256
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">{item.title}</span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      item.triageStatus === 'needs_triage'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                    }`}
                  >
                    {item.triageStatus}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {item.countyName}, {item.stateCode} · Case {item.caseNumber || 'Unassigned'} · Conf{' '}
                  {Math.round(item.ocrConfidence * 100)}%
                </div>
              </button>
            ))
          )}
        </aside>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1626] p-5 space-y-4">
          {!selected ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-slate-400" />
              Select a queued document on the left to inspect its source URL/raw text and assign it in one click.
            </div>
          ) : (
            <form onSubmit={handleResolve} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-mono text-slate-500">SHA-256: {selected.sha256.slice(0, 20)}...</div>
                {safeHref(selected.sourceUrl) && (
                  <a
                    href={safeHref(selected.sourceUrl)!}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:underline"
                  >
                    Open Source PDF / Docket <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Document Title
                  <input
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Case Number
                  <input
                    value={caseNumberDraft}
                    onChange={(e) => setCaseNumberDraft(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Assign Property ID (optional)
                <input
                  value={propertyIdDraft}
                  onChange={(e) => setPropertyIdDraft(e.target.value)}
                  placeholder="UUID or canonical property ID"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Raw Extracted Text / Founder Correction Notes
                <textarea
                  rows={6}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-5 text-sm font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Assigning...' : 'Approve & Mark Triaged'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};
