import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Briefcase,
  Building,
  Compass,
  Download,
  FolderKanban,
  LayoutGrid,
  List,
  RotateCcw,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  PIPELINE_STAGES,
  type DealPartnerShare,
  type PartnerPortfolio,
  type PipelineDeal,
  type PipelineStage,
  type PropertyRecord,
  type SubscriptionTier,
} from '../types';
import { exportPipelineToCsv, formatCurrency, formatDateShort } from '../utils/formatters';

interface PipelineViewProps {
  deals: PipelineDeal[];
  partnerPortfolios: PartnerPortfolio[];
  subscriptionTier: SubscriptionTier;
  onSelectProperty: (property: PropertyRecord) => void;
  onOpenMarketResearch: (property: PropertyRecord) => void;
  onUpdateStage: (dealId: string, stage: PipelineStage) => void;
  onArchiveDeal: (dealId: string, archive: boolean) => void;
  onRemoveDeal: (dealId: string) => void;
  onPromoteToPortfolio: (deal: PipelineDeal) => void;
  onAddPartnerToDeal: (dealId: string, handle: string, role: DealPartnerShare['role']) => Promise<{ ok: boolean; message: string }>;
  onAssignPartnerPortfolio: (dealId: string, portfolioId: string) => void;
  onGoToDiscover: () => void;
  onOpenUpgradeModal: () => void;
}

export const PipelineView: React.FC<PipelineViewProps> = ({
  deals,
  partnerPortfolios,
  subscriptionTier,
  onSelectProperty,
  onOpenMarketResearch,
  onUpdateStage,
  onArchiveDeal,
  onRemoveDeal,
  onPromoteToPortfolio,
  onAddPartnerToDeal,
  onAssignPartnerPortfolio,
  onGoToDiscover,
  onOpenUpgradeModal,
}) => {
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [showArchived, setShowArchived] = useState(false);
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<PipelineStage | null>(null);
  const [partnerModalDealId, setPartnerModalDealId] = useState<string | null>(null);
  const [partnerHandleInput, setPartnerHandleInput] = useState('');
  const [partnerRole, setPartnerRole] = useState<DealPartnerShare['role']>('co_owner');
  const [partnerStatusMsg, setPartnerStatusMsg] = useState<string | null>(null);
  const [bulkTargetStage, setBulkTargetStage] = useState<PipelineStage>('Contacted');
  const [trashedDeals, setTrashedDeals] = useState<Array<{ deal: PipelineDeal; deletedAt: string }>>([]);

  const hasProAccess = subscriptionTier === 'pro' || subscriptionTier === 'vip_lifetime';

  const activeDeals = useMemo(() => deals.filter((d) => !d.isArchived), [deals]);
  const archivedDeals = useMemo(() => deals.filter((d) => Boolean(d.isArchived)), [deals]);
  const visibleDeals = showArchived ? archivedDeals : activeDeals;

  const handleBulkMoveStage = () => {
    for (const d of activeDeals) {
      if (!d.isNoLongerAvailable && d.stage !== bulkTargetStage) {
        onUpdateStage(d.id, bulkTargetStage);
      }
    }
  };

  const handleSoftDelete = (deal: PipelineDeal) => {
    setTrashedDeals((prev) => [
      { deal, deletedAt: new Date().toISOString() },
      ...prev.filter((item) => item.deal.id !== deal.id),
    ].slice(0, 50));
    onRemoveDeal(deal.id);
  };

  const handleRestoreFromTrash = (entry: { deal: PipelineDeal; deletedAt: string }) => {
    setTrashedDeals((prev) => prev.filter((item) => item.deal.id !== entry.deal.id));
    onArchiveDeal(entry.deal.id, false);
  };

  const reenteredAlerts = useMemo(
    () => archivedDeals.filter((d) => Boolean(d.reenteredProbateAt)),
    [archivedDeals]
  );

  const handleExportCsv = () => {
    if (!hasProAccess) {
      onOpenUpgradeModal();
      return;
    }
    const csv = exportPipelineToCsv(visibleDeals);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prob8-pipeline-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (deals.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-16 px-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B6B56]/10 dark:bg-[#4ECBA8]/15 text-[#0B6B56] dark:text-[#8DF4D6]">
          <Briefcase className="h-7 w-7" />
        </div>
        <h2 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Your Property Pipeline is Empty
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Search any US county in Discover and save qualified probate parcels to track offers, Prob8 Underwriter MAO numbers, partner co-investments, and court clerk docket alerts.
        </p>
        <button
          type="button"
          onClick={onGoToDiscover}
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B6B56] px-5 text-sm font-semibold text-white hover:bg-[#085443] transition-colors"
        >
          <Compass className="h-4 w-4" />
          Search National Probate Records
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-6 py-6 space-y-5">
      {reenteredAlerts.length > 0 && (
        <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-500/15 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-display text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
              <RotateCcw className="h-4 w-4" />
              Re-Entered Probate Alert: {reenteredAlerts.length} Archived {reenteredAlerts.length === 1 ? 'Property is' : 'Properties are'} Active Again!
            </p>
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              {reenteredAlerts.map((d) => `${d.property.address} (${d.property.probateCaseNumber})`).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="rounded-xl bg-[#0B6B56] px-4 py-2 text-xs font-bold text-white hover:bg-[#085443]"
          >
            Review Re-Entered Properties
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Acquisitions Pipeline ({activeDeals.length} Active{archivedDeals.length > 0 ? ` · ${archivedDeals.length} Archived` : ''})
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time synced deals. Unavailable courthouse properties stay flagged in red with actions locked except Archive or Delete.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-1">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                !showArchived ? 'bg-[#0B6B56] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Active ({activeDeals.length})
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                showArchived ? 'bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              Archived ({archivedDeals.length})
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-1">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'board' ? 'bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'table' ? 'bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {!showArchived && activeDeals.length > 1 && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-2 py-1">
              <select
                aria-label="Bulk move active deals stage"
                value={bulkTargetStage}
                onChange={(e) => setBulkTargetStage(e.target.value as PipelineStage)}
                className="h-8 rounded-lg bg-transparent px-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                {PIPELINE_STAGES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkMoveStage}
                className="rounded-lg bg-[#0B6B56] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#085443] whitespace-nowrap"
              >
                Move All
              </button>
            </div>
          )}
        </div>
      </div>

      {trashedDeals.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-amber-900 dark:text-amber-200 font-medium">
            30-Day Soft-Delete Trash: {trashedDeals.length} recently removed deal(s)
          </span>
          <button
            type="button"
            onClick={() => handleRestoreFromTrash(trashedDeals[0])}
            className="rounded-lg border border-amber-600/40 px-2.5 py-1 font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20"
          >
            Undo Last Delete ({trashedDeals[0].deal.property.address})
          </button>
        </div>
      )}

      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PIPELINE_STAGES.map((stage) => {
            const stageDeals = visibleDeals.filter((d) => d.stage === stage);
            return (
              <section
                key={stage}
                aria-label={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStage !== stage) setDragOverStage(stage);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/plain') || draggedDealId;
                  const targetDeal = deals.find((d) => d.id === droppedId);
                  if (droppedId && targetDeal && !targetDeal.isNoLongerAvailable) {
                    onUpdateStage(droppedId, stage);
                  }
                  setDraggedDealId(null);
                  setDragOverStage(null);
                }}
                className={`rounded-2xl border p-3.5 flex flex-col gap-3 transition-colors ${
                  dragOverStage === stage
                    ? 'border-[#0B6B56] bg-emerald-500/10'
                    : 'border-[#E2EBEB] dark:border-[#172A46] bg-slate-50/70 dark:bg-[#0D1320]'
                }`}
              >
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold text-slate-800 dark:text-slate-200">{stage}</h2>
                  <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {stageDeals.length}
                  </span>
                </div>

                {stageDeals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E2EBEB] dark:border-[#172A46] py-6 text-center text-xs text-slate-400">
                    {showArchived ? 'No archived deals in stage' : 'Drop deal here or select stage'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {stageDeals.map((deal) => {
                      const unavailable = Boolean(
                        deal.isNoLongerAvailable ||
                          deal.property.status === 'no_longer_available' ||
                          deal.property.status === 'purged_sold'
                      );
                      const daysInStage = Math.max(
                        0,
                        Math.floor((Date.now() - Date.parse(deal.updatedAt)) / 86400000)
                      );
                      const isStale = !unavailable && daysInStage >= 7;
                      const assignedPortfolio = partnerPortfolios.find(
                        (p) => p.id === deal.partnerPortfolioId
                      );

                      return (
                        <div
                          key={deal.id}
                          draggable={!unavailable}
                          onDragStart={(e) => {
                            if (unavailable) return;
                            setDraggedDealId(deal.id);
                            e.dataTransfer.setData('text/plain', deal.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggedDealId(null);
                            setDragOverStage(null);
                          }}
                          className={`rounded-xl border p-3.5 shadow-2xs space-y-2.5 transition-opacity ${
                            unavailable
                              ? 'border-2 border-rose-500 bg-rose-50/90 dark:bg-rose-950/35'
                              : 'cursor-grab active:cursor-grabbing border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C]'
                          } ${draggedDealId === deal.id ? 'opacity-60' : ''}`}
                        >
                          {unavailable && (
                            <div className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-extrabold tracking-wide text-white shadow-sm flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                              <div>
                                <p>NO LONGER AVAILABLE</p>
                                <p className="text-[11px] font-medium text-rose-100">
                                  {deal.unavailableReason || 'Removed from courthouse probate docket. Only Archive or Delete allowed.'}
                                </p>
                              </div>
                            </div>
                          )}

                          {deal.reenteredProbateAt && deal.isArchived && (
                            <div className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white flex items-center justify-between gap-2">
                              <span>AVAILABLE AGAIN — Re-Entered Probate</span>
                              <button
                                type="button"
                                onClick={() => onArchiveDeal(deal.id, false)}
                                className="rounded bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-800"
                              >
                                Restore
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={unavailable}
                            onClick={() => onSelectProperty(deal.property)}
                            className={`w-full text-left group ${unavailable ? 'opacity-60 cursor-not-allowed' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-display text-sm font-bold text-slate-900 dark:text-white group-hover:text-[#0B6B56] dark:group-hover:text-emerald-400 truncate">
                                {deal.property.address}
                              </p>
                              {isStale && (
                                <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  {daysInStage}d stale
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {deal.property.city}, {deal.property.state} · {deal.property.probateCaseNumber}
                            </p>
                            <p className="mt-1 font-mono text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                              AVM {formatCurrency(deal.property.avmValue)} · {deal.property.equityPct}% Eq
                            </p>
                          </button>

                          {/* Partners / Shared Portfolio indicator */}
                          {((deal.partners && deal.partners.length > 0) || assignedPortfolio) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#0B6B56] dark:text-[#8DF4D6]">
                              <Users className="h-3 w-3 shrink-0" />
                              {assignedPortfolio && (
                                <span className="font-semibold">Portfolio: {assignedPortfolio.name}</span>
                              )}
                              {deal.partners?.map((pt) => (
                                <span key={pt.id} className="font-mono">
                                  @{pt.handle.replace(/^@+/, '')}
                                </span>
                              ))}
                              {deal.lastPartnerUpdatedBy && (
                                <span className="text-slate-400">· Sync: {deal.lastPartnerUpdatedBy}</span>
                              )}
                            </div>
                          )}

                          {/* Stage Selector + Scrollable Actions (Locked & Grayed Out if Unavailable except Archive & Delete) */}
                          <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-2 pb-0.5">
                            <select
                              aria-label={`Change stage for ${deal.property.address}`}
                              disabled={unavailable}
                              value={deal.stage}
                              onChange={(e) => onUpdateStage(deal.id, e.target.value as PipelineStage)}
                              className="min-w-[125px] flex-1 h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 text-xs text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {PIPELINE_STAGES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={unavailable}
                              onClick={() => onOpenMarketResearch(deal.property)}
                              title="Market Research"
                              aria-label={`Market Research for ${deal.property.address}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#085443]/10 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <TrendingUp className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={unavailable}
                              onClick={() => {
                                setPartnerModalDealId(deal.id);
                                setPartnerStatusMsg(null);
                              }}
                              title="Add Partner or Assign Partner Portfolio"
                              aria-label={`Manage partners for ${deal.property.address}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={unavailable}
                              onClick={() => onPromoteToPortfolio(deal)}
                              title="Add to Owned Portfolio"
                              aria-label={`Add ${deal.property.address} to Portfolio`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-emerald-500/10 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Building className="h-3.5 w-3.5" />
                            </button>

                            {/* Archive / Restore & Delete remain ACTIVE even when unavailable */}
                            <button
                              type="button"
                              onClick={() => onArchiveDeal(deal.id, !deal.isArchived)}
                              title={deal.isArchived ? 'Restore to Active Pipeline' : 'Archive Property'}
                              aria-label={deal.isArchived ? `Restore ${deal.property.address}` : `Archive ${deal.property.address}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                            >
                              {deal.isArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSoftDelete(deal)}
                              aria-label={`Delete ${deal.property.address} from pipeline`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="px-4 py-3">Property</th>
                <th className="px-4 py-3">County / Case</th>
                <th className="px-4 py-3">Stage &amp; Status</th>
                <th className="px-4 py-3 text-right">AVM</th>
                <th className="px-4 py-3 text-right">Est. Equity</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleDeals.map((deal) => {
                const unavailable = Boolean(deal.isNoLongerAvailable || deal.property.status === 'no_longer_available');
                return (
                  <tr key={deal.id} className={unavailable ? 'bg-rose-50/70 dark:bg-rose-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={unavailable}
                        onClick={() => onSelectProperty(deal.property)}
                        className="text-left font-semibold text-slate-900 dark:text-white hover:text-[#0B6B56] disabled:opacity-50"
                      >
                        {deal.property.address}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {deal.property.city}, {deal.property.state} {deal.property.zip}
                      </p>
                      {unavailable && (
                        <p className="mt-1 text-xs font-extrabold text-rose-600 dark:text-rose-400">
                          NO LONGER AVAILABLE
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {deal.property.county} · <span className="font-mono">{deal.property.probateCaseNumber}</span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Stage for ${deal.property.address}`}
                        disabled={unavailable}
                        value={deal.stage}
                        onChange={(e) => onUpdateStage(deal.id, e.target.value as PipelineStage)}
                        className="h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 text-xs font-medium text-slate-800 dark:text-white disabled:opacity-40"
                      >
                        {PIPELINE_STAGES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(deal.property.avmValue)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                      {formatCurrency(deal.property.estimatedEquity)} ({deal.property.equityPct}%)
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={unavailable}
                        onClick={() => onOpenMarketResearch(deal.property)}
                        className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] disabled:opacity-35"
                      >
                        Research
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchiveDeal(deal.id, !deal.isArchived)}
                        className="text-xs font-semibold text-amber-600 dark:text-amber-400"
                      >
                        {deal.isArchived ? 'Restore' : 'Archive'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSoftDelete(deal)}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Partner / Partner Portfolio Modal */}
      {partnerModalDealId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Real-Time Partner &amp; Portfolio Sync
            </h3>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Add Partner by @Username or Partner ID (Real-Time Synced)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={partnerHandleInput}
                  onChange={(e) => setPartnerHandleInput(e.target.value)}
                  placeholder="@partner_handle or email"
                  className="flex-1 h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
                />
                <select
                  value={partnerRole}
                  onChange={(e) => setPartnerRole(e.target.value as DealPartnerShare['role'])}
                  className="h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="co_owner">Co-Owner</option>
                  <option value="capital_partner">Capital Partner</option>
                  <option value="acquisitions">Acquisitions</option>
                  <option value="view_only">View Only</option>
                </select>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await onAddPartnerToDeal(partnerModalDealId, partnerHandleInput, partnerRole);
                  setPartnerStatusMsg(res.message);
                  if (res.ok) setPartnerHandleInput('');
                }}
                className="w-full h-10 rounded-xl bg-[#0B6B56] text-xs font-semibold text-white hover:bg-[#085443]"
              >
                Add Partner to Property
              </button>
            </div>

            {partnerPortfolios.length > 0 && (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <FolderKanban className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                  Move / Link into Shared Partner Portfolio
                </label>
                <select
                  defaultValue={deals.find((d) => d.id === partnerModalDealId)?.partnerPortfolioId || ''}
                  onChange={(e) => {
                    onAssignPartnerPortfolio(partnerModalDealId, e.target.value);
                    setPartnerStatusMsg('Linked property to Partner Portfolio in real time.');
                  }}
                  className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">Personal Pipeline Only</option>
                  {partnerPortfolios.map((pf) => (
                    <option key={pf.id} value={pf.id}>
                      {pf.name} ({pf.members.length} partners)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {partnerStatusMsg && (
              <p className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{partnerStatusMsg}</p>
            )}

            <button
              type="button"
              onClick={() => setPartnerModalDealId(null)}
              className="w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
