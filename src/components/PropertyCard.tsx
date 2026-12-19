import React from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Compass,
  FileText,
  Flame,
  MapPin,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { PropertyRecord } from '../types';
import { formatCurrency } from '../utils/formatters';
import { resolveSmartPropertyMedia } from '../utils/mediaGallery';
import type { MotivationScoreBreakdown } from '../utils/motivationScore';
import {
  detectMarketEdgeSignals,
  estimateProbateAcquisitionCosts,
  formatSyncStatusLabel,
} from '../utils/propertyInsights';
import { getProbateUrgencyBadge } from '../utils/probateTiming';

interface PropertyCardProps {
  property: PropertyRecord;
  isSelected: boolean;
  isSaved: boolean;
  matchedBuyBoxNames: string[];
  onOpenDossier: (property: PropertyRecord) => void;
  onOpenMarketResearch: (property: PropertyRecord) => void;
  onQuickSaveToPipeline?: (property: PropertyRecord) => void;
  onOpenDisclaimer?: (property: PropertyRecord) => void;
  motivation?: MotivationScoreBreakdown;
}

const BADGE_CLASSES: Record<'emerald' | 'amber' | 'rose' | 'indigo', string> = {
  emerald: 'bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 text-[#0B6B56] dark:text-[#8DF4D6] border-[#0B6B56]/25 dark:border-[#4ECBA8]/30',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  indigo: 'bg-[#08101C]/10 dark:bg-[#4ECBA8]/20 text-[#08101C] dark:text-[#8DF4D6] border-[#08101C]/20 dark:border-[#4ECBA8]/35',
};

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  isSelected,
  isSaved,
  matchedBuyBoxNames,
  onOpenDossier,
  onOpenMarketResearch,
  onQuickSaveToPipeline,
  onOpenDisclaimer,
  motivation: motivationProp,
}) => {
  const media = resolveSmartPropertyMedia(property.zillowData.photos, property.redfinData.photos);
  const urgency = getProbateUrgencyBadge(property.filingDate, property.status);
  const motivation: MotivationScoreBreakdown = motivationProp ?? {
    score: 0,
    tier: 'Standard',
    factors: ['Score loading from server engine...'],
  };
  const syncLabel = formatSyncStatusLabel(property.lastSyncedAt, property.state);
  const costEst = estimateProbateAcquisitionCosts(property);
  const signals = detectMarketEdgeSignals(property);
  const isUnavailable = property.status === 'no_longer_available' || property.status === 'purged_sold';

  return (
    <article
      data-agent-entity="property-card"
      data-property-id={property.id}
      className={`group w-full rounded-2xl border bg-[#FFFFFF] dark:bg-[#08101C] p-4 transition-all duration-150 ${
        isSelected
          ? 'border-[#0B6B56] dark:border-[#4ECBA8] ring-2 ring-[#0B6B56]/15 dark:ring-[#4ECBA8]/20 shadow-sm'
          : 'border-[#E2EBEB] dark:border-[#172A46] hover:border-[#0B6B56]/50 dark:hover:border-[#4ECBA8]/40 hover:shadow-sm'
      }`}
    >
      {isUnavailable && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-600/15 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          NO LONGER AVAILABLE — Removed from active probate docket
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4">
        {/* Imagery: Zillow / Redfin listing or front street-level photo, with Satellite fallback */}
        <button
          type="button"
          onClick={() => onOpenDossier(property)}
          aria-label={`Open full property dossier for ${property.address}`}
          className="relative h-40 sm:h-28 sm:w-36 shrink-0 overflow-hidden rounded-xl bg-[#050911] text-left focus-visible:outline-2 focus-visible:outline-[#0B6B56]"
        >
          {media.mode === 'photos' && media.photos[0] ? (
            <img
              src={media.photos[0]}
              alt={`${property.address} front exterior`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#08101C] to-[#050911] p-3 text-center text-white">
              <Compass className="h-5 w-5 text-[#8DF4D6]" />
              <span className="mt-1.5 text-[11px] font-medium text-slate-200 leading-tight">
                19x Satellite Parcel
              </span>
            </div>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenDossier(property)}
              className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[#0B6B56]"
            >
              <h3 className="font-display text-base font-bold text-[#08101C] dark:text-white truncate group-hover:text-[#0B6B56] dark:group-hover:text-[#8DF4D6] transition-colors">
                {property.address}
              </h3>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">
                  {property.city}, {property.state} {property.zip} · {property.county}
                </span>
              </p>
            </button>
            <div className="text-right shrink-0 pl-1">
              <p className="font-mono text-sm font-bold text-[#08101C] dark:text-white tabular-nums">
                Est. {formatCurrency(property.avmValue)}
              </p>
              <p className="font-mono text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums whitespace-nowrap">
                Ask {formatCurrency(property.probatePrice)} · {property.equityPct}% Eq
              </p>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${BADGE_CLASSES[urgency.tone]}`}
            >
              {urgency.label}
            </span>
            <span
              title={motivation.factors.join(' · ') || 'Base probate score'}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                motivation.tier === 'Hot'
                  ? 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                  : motivation.tier === 'Warm'
                    ? 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : 'border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#0E1B2E] text-slate-700 dark:text-slate-300'
              }`}
            >
              <Flame className="h-3 w-3" />
              {motivation.tier} {motivation.score}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-[#08101C] dark:text-slate-200">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              {property.propertyType}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {property.beds > 0 || property.baths > 0 ? `${property.beds}bd/${property.baths}ba` : 'Specs on Assessor'}
            </span>
            {property.sqft > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{property.sqft.toLocaleString()} sqft</span>
              </>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="truncate min-w-0">
              <span className="font-mono text-slate-700 dark:text-slate-300">{property.probateCaseNumber}</span>
              {property.taxDelinquent && <span className="text-amber-600 dark:text-amber-400 font-semibold"> · Tax Delinq</span>}
              {property.isVacant && <span className="text-[#0B6B56] dark:text-[#8DF4D6] font-semibold"> · Vacant</span>}
              {property.preForeclosureOverlap && <span className="text-rose-600 dark:text-rose-400 font-semibold"> · Pre-FC</span>}
              {matchedBuyBoxNames.length > 0 && (
                <span className="text-[#0B6B56] dark:text-[#8DF4D6] font-semibold"> · {matchedBuyBoxNames[0]}</span>
              )}
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Est. Acq+Legal: <strong className="text-[#08101C] dark:text-slate-200">{formatCurrency(costEst.totalAcquisitionEst)}</strong> · Net Spread:{' '}
              <strong className={costEst.estimatedNetSpread >= 0 ? 'text-[#0B6B56] dark:text-[#8DF4D6]' : 'text-rose-600 dark:text-rose-400'}>
                {formatCurrency(costEst.estimatedNetSpread)}
              </strong>
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {syncLabel.compact}
            </span>
          </div>

          {(signals.executorSubstitutionAlert || signals.outOfStateIntestateHeat) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold">
              {signals.executorSubstitutionAlert && (
                <span className="text-amber-700 dark:text-amber-300">
                  Executor/Attorney Substitution Alert
                </span>
              )}
              {signals.outOfStateIntestateHeat && (
                <span className="text-[#0B6B56] dark:text-[#8DF4D6]">
                  Out-of-State + Intestate Heat
                </span>
              )}
            </div>
          )}

          {/* Action Strip — wraps cleanly on narrow cards without clipping */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#E2EBEB] dark:border-[#172A46] pt-2">
            <button
              type="button"
              onClick={() => onOpenDossier(property)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#0B6B56] dark:bg-[#4ECBA8] px-2.5 py-1 text-[11px] font-bold text-[#FFFFFF] dark:text-[#050911] hover:bg-[#085443] dark:hover:bg-[#8DF4D6] whitespace-nowrap"
            >
              <FileText className="h-3 w-3" />
              Dossier
            </button>
            <button
              type="button"
              onClick={() => onOpenMarketResearch(property)}
              aria-label={`Open Market Research for ${property.address}`}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#0E1B2E] px-2.5 py-1 text-[11px] font-semibold text-[#08101C] dark:text-[#8DF4D6] hover:border-[#0B6B56] dark:hover:border-[#4ECBA8] whitespace-nowrap"
            >
              <TrendingUp className="h-3 w-3" />
              Research
            </button>
            {onQuickSaveToPipeline && (
              <button
                type="button"
                disabled={isSaved || isUnavailable}
                onClick={() => onQuickSaveToPipeline(property)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  isSaved
                    ? 'border-[#0B6B56]/30 dark:border-[#4ECBA8]/30 bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 text-[#0B6B56] dark:text-[#8DF4D6]'
                    : 'border-[#E2EBEB] dark:border-[#172A46] text-slate-700 dark:text-slate-200 hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] disabled:opacity-45'
                }`}
              >
                <Briefcase className="h-3 w-3" />
                {isSaved ? 'In Pipeline' : '+ Pipeline'}
              </button>
            )}
            {onOpenDisclaimer && (
              <button
                type="button"
                onClick={() => onOpenDisclaimer(property)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] whitespace-nowrap"
              >
                <ShieldAlert className="h-3 w-3" />
                Data &amp; ARV Disclaimer
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
