import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  FolderKanban,
  Plus,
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
} from '../types';
import { formatCurrency } from '../utils/formatters';

interface PartnerPortfoliosViewProps {
  myHandle: string;
  portfolios: PartnerPortfolio[];
  deals: PipelineDeal[];
  onCreatePortfolio: (input: { name: string; description: string; defaultEquitySplitPct: number }) => void;
  onAddPortfolioMember: (portfolioId: string, handle: string, role: DealPartnerShare['role']) => Promise<{ ok: boolean; message: string }>;
  onUpdateDealStage: (dealId: string, stage: PipelineStage) => void;
  onArchiveDeal: (dealId: string, archive: boolean) => void;
  onRemoveDeal: (dealId: string) => void;
  onSelectProperty: (property: PropertyRecord) => void;
  onOpenMarketResearch: (property: PropertyRecord) => void;
  onGoToPipeline: () => void;
}

export const PartnerPortfoliosView: React.FC<PartnerPortfoliosViewProps> = ({
  myHandle,
  portfolios,
  deals,
  onCreatePortfolio,
  onAddPortfolioMember,
  onUpdateDealStage,
  onArchiveDeal,
  onRemoveDeal,
  onSelectProperty,
  onOpenMarketResearch,
  onGoToPipeline,
}) => {
  const [selectedPortfolioId, setSelectedPortfolioId] = useState<string>(() => portfolios[0]?.id || '');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSplit, setNewSplit] = useState(50);
  const [memberHandle, setMemberHandle] = useState('');
  const [memberRole, setMemberRole] = useState<DealPartnerShare['role']>('co_owner');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activePortfolio = useMemo(
    () => portfolios.find((p) => p.id === selectedPortfolioId) ?? portfolios[0] ?? null,
    [portfolios, selectedPortfolioId]
  );

  const portfolioDeals = useMemo(() => {
    if (!activePortfolio) return [];
    return deals.filter((d) => d.partnerPortfolioId === activePortfolio.id && !d.isArchived);
  }, [deals, activePortfolio]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreatePortfolio({
      name: newName.trim(),
      description: newDesc.trim() || 'Joint probate acquisitions & underwriting portfolio',
      defaultEquitySplitPct: newSplit,
    });
    setNewName('');
    setNewDesc('');
    setStatusMsg('Created shared Partner Portfolio.');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2EBEB] dark:border-[#172A46] pb-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
            Shared Partner Portfolios &amp; Co-Invest Pipelines
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your Partner Handle: <strong className="font-mono text-[#0B6B56] dark:text-[#8DF4D6]">@{myHandle.replace(/^@+/, '')}</strong> — create ongoing joint portfolios and operate live pipelines together in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToPipeline}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          Back to Full Pipeline
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Create Portfolio & Switcher */}
        <div className="lg:col-span-4 space-y-4">
          <form
            onSubmit={handleCreate}
            className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Create Partner Portfolio
            </h2>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Midwest Probate JV Fund I"
              className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Focus criteria / partner split notes..."
              className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="partner-split" className="text-slate-600 dark:text-slate-300 whitespace-nowrap">
                Default Equity Split %:
              </label>
              <input
                id="partner-split"
                type="number"
                min={1}
                max={99}
                value={newSplit}
                onChange={(e) => setNewSplit(Number(e.target.value) || 50)}
                className="w-20 h-9 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#0B6B56] text-xs font-semibold text-white hover:bg-[#085443]"
            >
              Create Shared Portfolio
            </button>
          </form>

          <div className="space-y-2">
            {portfolios.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E2EBEB] dark:border-[#172A46] p-4 text-xs text-slate-500 text-center">
                No Partner Portfolios yet. Create one above to co-run deals with repeat partners.
              </p>
            ) : (
              portfolios.map((pf) => {
                const count = deals.filter((d) => d.partnerPortfolioId === pf.id && !d.isArchived).length;
                const active = activePortfolio?.id === pf.id;
                return (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setSelectedPortfolioId(pf.id)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                      active
                        ? 'border-[#0B6B56] bg-[#0B6B56]/10 dark:bg-emerald-500/10'
                        : 'border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {pf.name}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                        {count} deals
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {pf.members.length} members · {pf.defaultEquitySplitPct}% split
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Partner Portfolio Shared Pipeline */}
        <div className="lg:col-span-8 space-y-4">
          {activePortfolio ? (
            <>
              <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {activePortfolio.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activePortfolio.description} · Owner @{activePortfolio.ownerHandle.replace(/^@+/, '')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Users className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    {activePortfolio.members.map((m) => (
                      <span
                        key={m.id}
                        className="font-mono text-[11px] text-slate-700 dark:text-slate-300"
                      >
                        @{m.handle.replace(/^@+/, '')} ({m.role.replace('_', ' ')})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <input
                    type="text"
                    value={memberHandle}
                    onChange={(e) => setMemberHandle(e.target.value)}
                    placeholder="Invite partner @handle or email..."
                    className="flex-1 min-w-[180px] h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as DealPartnerShare['role'])}
                    className="h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="co_owner">Co-Owner</option>
                    <option value="capital_partner">Capital Partner</option>
                    <option value="acquisitions">Acquisitions</option>
                    <option value="view_only">View Only</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await onAddPortfolioMember(activePortfolio.id, memberHandle, memberRole);
                      setStatusMsg(res.message);
                      if (res.ok) setMemberHandle('');
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] px-3.5 text-xs font-semibold text-white"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add Partner
                  </button>
                </div>
                {statusMsg && (
                  <p className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{statusMsg}</p>
                )}
              </div>

              {portfolioDeals.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#E2EBEB] dark:border-[#172A46] p-8 text-center text-xs text-slate-500">
                  No deals linked to <strong>{activePortfolio.name}</strong> yet. Open Pipeline and assign any property to this Partner Portfolio to collaborate live.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {portfolioDeals.map((deal) => {
                    const unavailable = Boolean(deal.isNoLongerAvailable || deal.property.status === 'no_longer_available');
                    return (
                      <div
                        key={deal.id}
                        className={`rounded-2xl border p-4 space-y-3 ${
                          unavailable
                            ? 'border-2 border-rose-500 bg-rose-50/80 dark:bg-rose-950/30'
                            : 'border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C]'
                        }`}
                      >
                        {unavailable && (
                          <div className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4" />
                            NO LONGER AVAILABLE
                          </div>
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            disabled={unavailable}
                            onClick={() => onSelectProperty(deal.property)}
                            className="text-left min-w-0 disabled:opacity-50"
                          >
                            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                              {deal.property.address}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {deal.property.city}, {deal.property.state} · {deal.property.probateCaseNumber}
                            </p>
                          </button>
                          <span className="font-mono text-xs font-bold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                            {formatCurrency(deal.property.avmValue)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-2">
                          <select
                            disabled={unavailable}
                            value={deal.stage}
                            onChange={(e) => onUpdateDealStage(deal.id, e.target.value as PipelineStage)}
                            className="flex-1 h-8 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2 text-xs text-slate-800 dark:text-white disabled:opacity-40"
                          >
                            {PIPELINE_STAGES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={unavailable}
                            onClick={() => onOpenMarketResearch(deal.property)}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#0B6B56]/30 dark:border-[#4ECBA8]/30 px-2.5 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] disabled:opacity-35"
                          >
                            <TrendingUp className="h-3 w-3" /> Research
                          </button>
                          <button
                            type="button"
                            onClick={() => onArchiveDeal(deal.id, !deal.isArchived)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-600 hover:bg-amber-500/10"
                          >
                            {deal.isArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveDeal(deal.id)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#E2EBEB] dark:border-[#172A46] p-10 text-center text-sm text-slate-500">
              Create your first Partner Portfolio on the left to start co-investing and sharing real-time pipelines.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
