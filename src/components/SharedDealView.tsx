import React, { useEffect, useState } from 'react';
import { AlertTriangle, Building2, Calendar, ExternalLink, MapPin, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

interface SharedDealPayload {
  address: string;
  city: string;
  state: string;
  county: string;
  zip: string;
  apn: string;
  probateCaseNumber: string;
  filingDate: string;
  propertyType: string;
  beds: number;
  baths: number;
  sqft: number;
  avmValue: number;
  probatePrice: number;
  equityPct: number;
  status: string;
  estTotalAcquisition: number;
  estNetSpread: number;
  referralCode?: string;
}

export const SharedDealView: React.FC<{ token: string }> = ({ token }) => {
  const [deal, setDeal] = useState<SharedDealPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/shared/deal/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const data = (await r.json().catch(() => ({}))) as { ok?: boolean; deal?: SharedDealPayload; error?: string };
        if (!active) return;
        if (!r.ok || !data.ok || !data.deal) {
          setError(data.error || 'This shared deal link is invalid or has expired.');
        } else {
          setDeal(data.deal);
        }
      })
      .catch(() => {
        if (active) setError('Could not load shared deal summary.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const refHref = deal?.referralCode ? `/app?ref=${encodeURIComponent(deal.referralCode)}` : '/app';

  return (
    <div className="min-h-screen bg-[#F6F9FA] dark:bg-[#050911] text-[#08101C] dark:text-white px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <img src="/pwa-192x192.png" alt="Prob8" className="h-8 w-8 rounded-lg" />
            <span className="font-display text-lg font-extrabold tracking-tight">Prob8</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">· Shared Deal Summary</span>
          </div>
          <a
            href={refHref}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] px-3.5 text-xs font-bold text-white dark:text-[#050911]"
          >
            Powered by Prob8
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C]" />
        ) : error || !deal ? (
          <div className="rounded-2xl border border-rose-500/35 bg-white dark:bg-[#08101C] p-6 text-center space-y-2">
            <AlertTriangle className="mx-auto h-6 w-6 text-rose-500" />
            <h1 className="font-display text-lg font-bold">Shared Link Unavailable</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{error}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-5 shadow-sm">
            <div>
              <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                {deal.county}, {deal.state} · APN <span className="font-mono">{deal.apn}</span> · Case{' '}
                <span className="font-mono">{deal.probateCaseNumber}</span>
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight">
                {deal.address}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {deal.city}, {deal.state} {deal.zip}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-[#E2EBEB] dark:border-[#172A46] py-4">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. AVM</p>
                <p className="font-mono text-base font-bold tabular-nums">{formatCurrency(deal.avmValue)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Probate Ask</p>
                <p className="font-mono text-base font-bold tabular-nums">{formatCurrency(deal.probatePrice)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. Equity</p>
                <p className="font-mono text-base font-bold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                  {deal.equityPct}%
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. Net Spread</p>
                <p className="font-mono text-base font-bold tabular-nums">{formatCurrency(deal.estNetSpread)}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {deal.propertyType} · {deal.beds}bd/{deal.baths}ba · {deal.sqft.toLocaleString()} sqft
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Filed {deal.filingDate}
              </span>
            </div>

            <p className="flex items-start gap-2 rounded-xl bg-[#F6F9FA] dark:bg-[#050911] p-3 text-[11px] text-slate-600 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Read-only single-deal summary. Does not include account data, other properties, or underwriting guarantees. Independently verify title, condition, and figures before committing capital.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
