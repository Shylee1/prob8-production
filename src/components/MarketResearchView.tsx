import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Copy,
  FileText,
  Home,
  Landmark,
  MapPin,
  Scale,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { CountyResource, PropertyRecord } from '../types';
import { fetchCountyResourcesRemote } from '../services/engineClient';
import { formatCurrency, formatDateShort } from '../utils/formatters';
import { resolveSmartPropertyMedia } from '../utils/mediaGallery';
import { OpenMap } from './OpenMap';

interface MarketResearchViewProps {
  property: PropertyRecord;
  onBack: () => void;
  onOpenDossier: (property: PropertyRecord) => void;
  onSaveToPipeline: (property: PropertyRecord) => void;
  isSaved: boolean;
}

export const MarketResearchView: React.FC<MarketResearchViewProps> = ({
  property,
  onBack,
  onOpenDossier,
  onSaveToPipeline,
  isSaved,
}) => {
  const [countyRes, setCountyRes] = useState<CountyResource | null>(null);

  useEffect(() => {
    let active = true;
    void fetchCountyResourcesRemote<CountyResource>(property)
      .then((res) => {
        if (active && res) setCountyRes(res);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [property]);
  const media = useMemo(
    () => resolveSmartPropertyMedia(property.zillowData.photos, property.redfinData.photos),
    [property.zillowData.photos, property.redfinData.photos]
  );

  const avgCompPriceSqft = useMemo(() => {
    if (!property.comps.length) return Math.round(property.avmValue / Math.max(1, property.sqft));
    const sum = property.comps.reduce((acc, c) => acc + c.pricePerSqft, 0);
    return Math.round(sum / property.comps.length);
  }, [property]);

  const projectedRent = property.zillowData.rentEstimate || Math.round(property.avmValue * 0.0075);
  const annualGrossRent = projectedRent * 12;
  const estNetOperatingIncome = Math.max(
    0,
    annualGrossRent * 0.68 - property.assessorData.annualTaxes
  );
  const estCapRate = ((estNetOperatingIncome / Math.max(1, property.probatePrice)) * 100).toFixed(2);
  const spreadToArv = property.avmValue - property.probatePrice;

  const [copiedCoords, setCopiedCoords] = useState(false);
  const handleCopyParcelCoords = () => {
    void navigator.clipboard?.writeText(`${property.lat.toFixed(6)}, ${property.lng.toFixed(6)}`);
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 1800);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-6 py-6 space-y-6">
      {/* Top Research Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2EBEB] dark:border-[#172A46] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#0B6B56] dark:text-[#8DF4D6]">
              MARKET RESEARCH · {property.county.toUpperCase()}, {property.state} · {property.zip}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
              {property.address}, {property.city}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenDossier(property)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-xs font-semibold text-slate-800 dark:text-white"
          >
            <FileText className="h-3.5 w-3.5" />
            Open Dossier
          </button>
          <button
            type="button"
            disabled={isSaved}
            onClick={() => onSaveToPipeline(property)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
          >
            {isSaved ? 'Saved in Pipeline' : '+ Save to Pipeline'}
          </button>
          <button
            type="button"
            onClick={handleCopyParcelCoords}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#08101C] dark:bg-slate-800 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {copiedCoords ? <Check className="h-3.5 w-3.5 text-[#8DF4D6]" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedCoords ? 'Parcel GPS Copied' : `${property.lat.toFixed(4)}, ${property.lng.toFixed(4)}`}
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">ARV / Valuation</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(property.avmValue)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
            Spread +{formatCurrency(spreadToArv)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Comps $/SqFt Avg</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            ${avgCompPriceSqft}/sf
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Subject {property.sqft.toLocaleString()} sqft
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Market Rent &amp; Cap</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(projectedRent)}/mo
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
            Est. Cap {estCapRate}%
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">County Velocity</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {(countyRes?.countyMarketMetrics.medianDaysOnMarket ?? 0) > 0
              ? `${countyRes?.countyMarketMetrics.medianDaysOnMarket} DOM`
              : 'Verify MLS'}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-[#8DF4D6] tabular-nums">
            {(countyRes?.countyMarketMetrics.yoyAppreciationPct ?? 0) !== 0
              ? `+${countyRes?.countyMarketMetrics.yoyAppreciationPct}% YoY`
              : `${property.county}, ${property.state}`}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">County Assessor / Probate Court</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {(countyRes?.countyMarketMetrics.investorSharePct ?? 0) > 0
              ? `${countyRes?.countyMarketMetrics.investorSharePct}%`
              : countyRes?.state || property.state}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {(countyRes?.countyMarketMetrics.medianSalePrice ?? 0) > 0
              ? `Median ${formatCurrency(countyRes?.countyMarketMetrics.medianSalePrice ?? 0)}`
              : countyRes?.probateCourtClerk.officeName || `${property.county} Probate Clerk`}
          </p>
        </div>
      </div>

      {/* Comps + Map / Visual Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="h-4 w-4 shrink-0 text-[#0B6B56] dark:text-[#8DF4D6]" />
                Verified Comparable Sales Nearby
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {property.comps.length} comps analyzed
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-xs">
                <thead>
                  <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-left text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Comparable Address</th>
                    <th className="py-2 px-2">Specs</th>
                    <th className="py-2 px-2 text-right">SqFt</th>
                    <th className="py-2 px-2 text-right">Sold Price</th>
                    <th className="py-2 px-2 text-right">$/SqFt</th>
                    <th className="py-2 pl-2 text-right">Distance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {property.comps.map((comp, i) => (
                    <tr key={i}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                        {comp.address}
                        <span className="block text-[11px] font-normal text-slate-500">
                          Sold {formatDateShort(comp.soldDate)}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300 tabular-nums">
                        {comp.beds}bd / {comp.baths}ba
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        {comp.sqft.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                        {formatCurrency(comp.soldPrice)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                        ${comp.pricePerSqft}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono text-slate-500 tabular-nums">
                        {comp.distanceMiles} mi
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Assessor Tax & Portal Valuation Divergence */}
          <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Portal Estimates, Assessor Taxes &amp; Neighborhood Signals
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
                <p className="text-slate-500">Zillow Estimate</p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(property.zillowData.estimate)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Walk Score {property.zillowData.walkScore ?? 68}/100
                </p>
              </div>
              <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
                <p className="text-slate-500">Redfin Estimate</p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(property.redfinData.estimate)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  District: {property.zillowData.schoolDistrict || `${property.county} USD`}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] p-3">
                <p className="text-slate-500">County Assessed</p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(property.assessorData.assessedValue)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Taxes {formatCurrency(property.assessorData.annualTaxes)}/yr · {property.assessorData.zoning}
                </p>
              </div>
            </div>
          </div>

          {/* Court Clerk Notes & Docket History */}
          <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-500" />
              Court Clerk Notes &amp; Probate Rules ({property.state})
            </h2>
            {property.courtClerkNotes && property.courtClerkNotes.length > 0 ? (
              <div className="space-y-2">
                {property.courtClerkNotes.map((cn) => (
                  <div
                    key={cn.id}
                    className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-50 dark:bg-[#050911] p-3 text-xs"
                  >
                    <p className="font-mono text-[11px] text-[#0B6B56] dark:text-[#8DF4D6]">
                      {formatDateShort(cn.date)} · {cn.author}
                    </p>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{cn.note}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Court: <strong>{property.courtName}</strong> · Administration: {countyRes?.stateProbateRules.administrationTypes || 'Loading...'} · Creditor Window: {countyRes?.stateProbateRules.creditorClaimWindow || 'Verify local docket'}.
              </p>
            )}
          </div>
        </div>

        {/* Right: Parcel Aerial Satellite + Street Photo + Jurisdiction Directory */}
        <div className="lg:col-span-5 space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-950 h-[300px]">
            <OpenMap
              center={{ lat: property.lat, lng: property.lng }}
              zoom={18}
              mapMode="hybrid"
              markers={[
                {
                  id: property.id,
                  lat: property.lat,
                  lng: property.lng,
                  title: property.address,
                  color: '#0B6B56',
                  scale: 1.15,
                },
              ]}
              className="h-full w-full min-h-[300px]"
              ariaLabel={`Aerial Parcel Research Map for ${property.address}`}
            />
          </div>

          {media.mode === 'photos' && media.photos[0] && (
            <div className="overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C]">
              <img
                src={media.photos[0]}
                alt={`${property.address} exterior research view`}
                referrerPolicy="no-referrer"
                className="h-48 w-full object-cover"
              />
              <p className="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                Source: {media.reason}
              </p>
            </div>
          )}

          <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3 text-xs">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              County Clerk &amp; Tax Assessor Research Links
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              <strong>{countyRes?.probateCourtClerk.officeName || `${property.county} Probate Court`}</strong>{countyRes?.probateCourtClerk.phone ? ` · ${countyRes.probateCourtClerk.phone}` : ''}
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              <strong>{countyRes?.taxAssessor.officeName || `${property.county} Tax Assessor`}</strong>{countyRes?.taxAssessor.millageSummary ? ` · ${countyRes.taxAssessor.millageSummary}` : ''}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={property.zillowData.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B6B56]"
              >
                <Home className="h-3.5 w-3.5" /> Zillow
              </a>
              <a
                href={property.redfinData.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B6B56]"
              >
                <MapPin className="h-3.5 w-3.5" /> Redfin
              </a>
              {countyRes?.probateCourtClerk.portalUrl && (
                <a
                  href={countyRes.probateCourtClerk.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B6B56]"
                >
                  <Calendar className="h-3.5 w-3.5" /> Clerk Portal
                </a>
              )}
              {countyRes?.taxAssessor.portalUrl && (
                <a
                  href={countyRes.taxAssessor.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B6B56]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Tax Assessor
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
