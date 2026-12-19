import React, { useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  Network,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../services/dataService';

interface SyncStatusResponse {
  ok: boolean;
  slot?: string;
  courthouseSyncPaused?: boolean;
  activePaidCount?: number;
  adapterCount?: number;
  statesCovered?: number;
  countiesScanned?: number;
  totalCountiesUs?: number;
  timezoneSchedule?: Array<{ tz: 'ET' | 'CT' | 'MT' | 'PT'; label?: string; slots?: string[] }>;
  totalNationwideActive?: number;
  newFilingsIngested?: number;
  existingPropertiesUpdated?: number;
  soldPropertiesPurged?: number;
  lastSyncedAt?: string;
  nextScheduledWindow?: string;
  autoRunsCompleted?: number;
  syncHistory?: Array<{
    id?: string;
    slot?: string;
    ranAt?: string;
    countiesScanned?: number;
    newFilings?: number;
    updated?: number;
    purged?: number;
  }>;
}

interface PortalAdapterRow {
  id: string;
  stateCode: string;
  countyName: string;
  timezone: 'ET' | 'CT' | 'MT' | 'PT';
  adapterType?: string;
  lastStatus?: string;
  lastCrawledAt?: string;
  activeListingsCount?: number;
  crawlEnabled?: boolean;
  probateSearchUrl?: string;
}

interface GraphNode {
  id: string;
  title: string;
  vaultScope: string;
  nodeType: string;
  summary: string;
  stateCode: string;
  countyName: string;
  tags: string[];
  wikilinks: string[];
  lintStatus: string;
}

interface GraphLink {
  source: string;
  target: string;
  type: string;
}

interface VaultLintReport {
  totalNodes: number;
  byScope: Record<string, number>;
  brokenWikilinks: Array<{ sourcePath: string; targetPath: string }>;
  missingRequiredFields: Array<{ vaultPath: string; missing: string[] }>;
  soldPruneCandidates: string[];
  reenteredRestored: string[];
}

const SCOPE_COLORS: Record<string, string> = {
  properties: '#0B6B56',
  users: '#3B82F6',
  affiliates: '#EC4899',
  admin: '#F59E0B',
  maps: '#8B5CF6',
  system: '#64748B',
};

const TZ_CARDS: Array<{ tz: 'ET' | 'CT' | 'MT' | 'PT'; name: string; windows: string }> = [
  { tz: 'ET', name: 'Eastern Time', windows: '11:00 AM & 4:00 PM ET' },
  { tz: 'CT', name: 'Central Time', windows: '11:00 AM & 4:00 PM CT' },
  { tz: 'MT', name: 'Mountain Time', windows: '11:00 AM & 4:00 PM MT' },
  { tz: 'PT', name: 'Pacific Time', windows: '11:00 AM & 4:00 PM PT' },
];

export const AdminCrawlerGraphPanel: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [syncStatus, setSyncStatus] = useState<SyncStatusResponse | null>(null);
  const [portals, setPortals] = useState<PortalAdapterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [retryingKey, setRetryingKey] = useState<string | null>(null);
  const [adapterFilter, setAdapterFilter] = useState<'all' | 'issues' | 'healthy'>('all');
  const [adapterSearch, setAdapterSearch] = useState('');

  const [graphScope, setGraphScope] = useState<string>('');
  const [graphNodes, setGraphNodes] = useState<GraphNode[]>([]);
  const [graphLinks, setGraphLinks] = useState<GraphLink[]>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [lintReport, setLintReport] = useState<VaultLintReport | null>(null);
  const [runningLint, setRunningLint] = useState(false);

  const graphWrapRef = useRef<HTMLDivElement | null>(null);
  const [graphWidth, setGraphWidth] = useState<number>(640);

  useEffect(() => {
    const el = graphWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 120) setGraphWidth(Math.floor(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const loadSyncData = async () => {
    setLoading(true);
    try {
      const [statusResp, adapterResp] = await Promise.all([
        apiFetch('/api/county-sync/status').catch(() => null),
        apiFetch('/api/county-sync/adapters').catch(() => null),
      ]);
      if (statusResp?.ok) {
        const s = (await statusResp.json()) as SyncStatusResponse;
        setSyncStatus(s);
      }
      if (adapterResp?.ok) {
        const a = (await adapterResp.json()) as { portals?: PortalAdapterRow[] };
        if (Array.isArray(a.portals)) setPortals(a.portals);
      }
    } finally {
      setLoading(false);
    }
  };

  const loadGraph = async (scope = graphScope) => {
    const qs = scope ? `?scope=${encodeURIComponent(scope)}` : '';
    const resp = await apiFetch(`/api/admin/vaults/graph${qs}`).catch(() => null);
    if (!resp?.ok) return;
    const data = (await resp.json()) as { nodes?: GraphNode[]; links?: GraphLink[] };
    setGraphNodes(Array.isArray(data.nodes) ? data.nodes : []);
    setGraphLinks(Array.isArray(data.links) ? data.links : []);
  };

  const handleRunVaultLint = async () => {
    setRunningLint(true);
    try {
      const resp = await apiFetch('/api/admin/vaults/lint');
      if (!resp.ok) {
        onNotify?.('Failed to run vault_lint.');
        return;
      }
      const data = (await resp.json()) as { report?: VaultLintReport };
      if (data.report) {
        setLintReport(data.report);
        onNotify?.(
          `vault_lint complete: ${data.report.totalNodes} nodes · ${data.report.brokenWikilinks.length} broken link(s).`
        );
      }
    } finally {
      setRunningLint(false);
    }
  };

  useEffect(() => {
    void loadSyncData();
    void handleRunVaultLint();
  }, []);

  useEffect(() => {
    void loadGraph(graphScope);
  }, [graphScope]);

  const handleRetryAdapter = async (params: {
    key: string;
    stateCode?: string;
    countyName?: string;
    timezone?: 'ET' | 'CT' | 'MT' | 'PT';
  }) => {
    setRetryingKey(params.key);
    try {
      const resp = await apiFetch('/api/county-sync/retry-adapter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stateCode: params.stateCode,
          countyName: params.countyName,
          timezone: params.timezone,
        }),
      });
      if (!resp.ok) {
        onNotify?.(`Retry failed (HTTP ${resp.status}).`);
        return;
      }
      const data = (await resp.json()) as { label?: string };
      onNotify?.(`${data.label || 'Adapter retry'} completed.`);
      await loadSyncData();
    } finally {
      setRetryingKey(null);
    }
  };

  const isPortalHealthy = (p: PortalAdapterRow) => {
    const st = (p.lastStatus || 'ok').toLowerCase();
    return !st.includes('error') && !st.includes('fail') && !st.includes('timeout') && !st.includes('blocked');
  };

  const filteredPortals = useMemo(() => {
    const q = adapterSearch.trim().toLowerCase();
    return portals
      .filter((p) => {
        if (adapterFilter === 'issues' && isPortalHealthy(p)) return false;
        if (adapterFilter === 'healthy' && !isPortalHealthy(p)) return false;
        if (!q) return true;
        return (
          p.countyName.toLowerCase().includes(q) ||
          p.stateCode.toLowerCase().includes(q) ||
          (p.adapterType || '').toLowerCase().includes(q) ||
          (p.lastStatus || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 80);
  }, [portals, adapterFilter, adapterSearch]);

  const issueCount = useMemo(() => portals.filter((p) => !isPortalHealthy(p)).length, [portals]);

  const graphData = useMemo(
    () => ({
      nodes: graphNodes.map((n) => ({ ...n })),
      links: graphLinks.map((l) => ({ ...l })),
    }),
    [graphNodes, graphLinks]
  );

  return (
    <div className="space-y-6" data-testid="admin-crawler-graph-panel">
      {/* Section 1: Twice-Daily Timezone Crawl Monitor */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Twice-Daily Timezone Crawl Monitor (50 States + D.C.)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {syncStatus?.courthouseSyncPaused ? 'Scheduled crawl paused (pre-revenue guard active)' : 'Live scheduled crawls active'} ·{' '}
              {syncStatus?.countiesScanned ?? 0} / {syncStatus?.totalCountiesUs ?? 3143} counties ·{' '}
              {syncStatus?.adapterCount ?? 0} adapters · {syncStatus?.activePaidCount ?? 0} paid subscribers
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSyncData()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TZ_CARDS.map((item) => (
            <div
              key={item.tz}
              className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {item.tz} — {item.name}
                </span>
                <Clock className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{item.windows}</p>
              <button
                type="button"
                disabled={retryingKey === `tz:${item.tz}`}
                onClick={() => void handleRetryAdapter({ key: `tz:${item.tz}`, timezone: item.tz })}
                data-agent-action={`admin.retry_tz_${item.tz.toLowerCase()}`}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0B6B56] px-3 text-[11px] font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
              >
                <Play className="h-3 w-3" />
                {retryingKey === `tz:${item.tz}` ? 'Running...' : `Run ${item.tz} Sync Now`}
              </button>
            </div>
          ))}
        </div>

        {syncStatus?.syncHistory && syncStatus.syncHistory.length > 0 && (
          <div className="border-t border-[#E2EBEB] dark:border-[#172A46] pt-3 space-y-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
            <p className="font-sans text-xs font-semibold text-slate-700 dark:text-slate-200">Recent Crawl Runs</p>
            {syncStatus.syncHistory.slice(0, 5).map((run, idx) => (
              <div key={run.id || idx} className="flex flex-wrap items-center justify-between gap-2">
                <span className="truncate">{run.slot || 'Scheduled Crawl'}</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {run.countiesScanned ?? 0} counties · +{run.newFilings ?? 0} new · {run.purged ?? 0} purged ·{' '}
                  {run.ranAt ? new Date(run.ranAt).toLocaleString() : '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: County Adapters & Retry Queue */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              County Adapter Registry &amp; Retry Queue ({portals.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {issueCount} adapter(s) reporting errors or needing retry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'issues', 'healthy'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAdapterFilter(f)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  adapterFilter === f
                    ? 'bg-[#0B6B56] border-[#0B6B56] text-white'
                    : 'border-[#E2EBEB] dark:border-[#172A46] text-slate-600 dark:text-slate-300'
                }`}
              >
                {f === 'all' ? 'All' : f === 'issues' ? `Issues (${issueCount})` : 'Healthy'}
              </button>
            ))}
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={adapterSearch}
                onChange={(e) => setAdapterSearch(e.target.value)}
                placeholder="Filter county or state..."
                className="h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] pl-8 pr-3 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto overflow-x-auto border border-[#E2EBEB] dark:border-[#172A46] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#F6F9FA] dark:bg-[#050911] border-b border-[#E2EBEB] dark:border-[#172A46] text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2 px-3">County / State</th>
                <th className="py-2 px-3">TZ</th>
                <th className="py-2 px-3">Adapter</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2EBEB] dark:divide-[#172A46]">
              {filteredPortals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                    No county adapters match this filter.
                  </td>
                </tr>
              ) : (
                filteredPortals.map((p) => {
                  const healthy = isPortalHealthy(p);
                  const key = `${p.stateCode}:${p.countyName}`;
                  return (
                    <tr key={p.id}>
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                        {p.countyName}, {p.stateCode}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">{p.timezone}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {p.adapterType || 'portal'}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            healthy
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {healthy ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                          {p.lastStatus || 'ready'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          disabled={retryingKey === key}
                          onClick={() =>
                            void handleRetryAdapter({
                              key,
                              stateCode: p.stateCode,
                              countyName: p.countyName,
                              timezone: p.timezone,
                            })
                          }
                          className="rounded border border-[#0B6B56]/40 px-2.5 py-1 text-[10px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50"
                        >
                          {retryingKey === key ? 'Retrying...' : 'Retry'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: vault_lint & Second Brain Knowledge Graph */}
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Network className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Second Brain Knowledge Graph Explorer &amp; vault_lint
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {graphNodes.length} nodes · {graphLinks.length} links rendered across Prob8 vaults.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter vault scope"
              value={graphScope}
              onChange={(e) => setGraphScope(e.target.value)}
              className="h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs font-semibold"
            >
              <option value="">All Vaults (V1–V5)</option>
              <option value="properties">V1: Properties</option>
              <option value="users">V2: Investor Users</option>
              <option value="affiliates">V3: Affiliates</option>
              <option value="admin">V4: Admin / Audit</option>
              <option value="maps">V5: Maps &amp; Geo</option>
            </select>
            <button
              type="button"
              disabled={runningLint}
              onClick={() => void handleRunVaultLint()}
              data-agent-action="admin.run_vault_lint"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {runningLint ? 'Linting...' : 'Run vault_lint'}
            </button>
          </div>
        </div>

        {lintReport && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
              <p className="text-slate-500 dark:text-slate-400">Total Nodes</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">{lintReport.totalNodes}</p>
            </div>
            <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
              <p className="text-slate-500 dark:text-slate-400">Broken Wikilinks</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-amber-600 dark:text-amber-400">
                {lintReport.brokenWikilinks.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
              <p className="text-slate-500 dark:text-slate-400">Missing Fields</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-rose-600 dark:text-rose-400">
                {lintReport.missingRequiredFields.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
              <p className="text-slate-500 dark:text-slate-400">Sold Prune Queue</p>
              <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                {lintReport.soldPruneCandidates.length}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            ref={graphWrapRef}
            className="lg:col-span-8 h-[420px] rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#050911] overflow-hidden flex items-center justify-center"
          >
            {graphNodes.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 space-y-1">
                <Network className="h-6 w-6 mx-auto text-slate-500" />
                <p>No Second Brain vault nodes indexed in this scope yet.</p>
                <p>Run a county sync or open a property vault to populate live nodes and wikilinks.</p>
              </div>
            ) : (
              <ForceGraph2D
                width={graphWidth}
                height={420}
                backgroundColor="#050911"
                graphData={graphData}
                nodeLabel={(n) => `${(n as GraphNode).title} (${(n as GraphNode).vaultScope})`}
                nodeColor={(n) => SCOPE_COLORS[(n as GraphNode).vaultScope] || '#94A3B8'}
                linkColor={() => 'rgba(141,244,214,0.35)'}
                linkDirectionalArrowLength={3.5}
                linkDirectionalArrowRelPos={1}
                onNodeClick={(node) => setSelectedNode(node as GraphNode)}
              />
            )}
          </div>

          <aside className="lg:col-span-4 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-4 space-y-3 text-xs">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500">
              Selected Node Inspector
            </h4>
            {!selectedNode ? (
              <p className="text-slate-500 dark:text-slate-400">
                Click any node in the graph to inspect its vault path, scope, summary, tags, and outgoing wikilinks.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{selectedNode.title}</p>
                <p className="font-mono text-[10px] text-[#0B6B56] dark:text-[#8DF4D6] break-all">{selectedNode.id}</p>
                <p className="text-slate-600 dark:text-slate-300">
                  Scope: <strong>{selectedNode.vaultScope}</strong> · Type: <strong>{selectedNode.nodeType}</strong>
                </p>
                {selectedNode.summary && <p className="text-slate-600 dark:text-slate-300">{selectedNode.summary}</p>}
                {selectedNode.tags.length > 0 && (
                  <p className="font-mono text-[10px] text-slate-500">Tags: {selectedNode.tags.join(', ')}</p>
                )}
                {selectedNode.wikilinks.length > 0 && (
                  <div className="pt-1 border-t border-[#E2EBEB] dark:border-[#172A46] space-y-1">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      Wikilinks ({selectedNode.wikilinks.length})
                    </p>
                    <ul className="space-y-0.5 font-mono text-[10px] text-slate-500 max-h-32 overflow-y-auto">
                      {selectedNode.wikilinks.map((wl) => (
                        <li key={wl} className="truncate">
                          [[{wl}]]
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            <div className="pt-2 border-t border-[#E2EBEB] dark:border-[#172A46] flex flex-wrap gap-2 text-[10px] font-mono">
              {Object.entries(SCOPE_COLORS).map(([k, color]) => (
                <span key={k} className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                  {k}
                </span>
              ))}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
};
