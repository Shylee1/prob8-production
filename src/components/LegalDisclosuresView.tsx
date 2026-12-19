import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  Gavel,
  Lock,
  MapPin,
  PhoneCall,
  Scale,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '../services/dataService';
import type { StateComplianceRule } from '../utils/stateComplianceMatrix';

interface LegalDisclosuresViewProps {
  homeState?: string;
}

export const LegalDisclosuresView: React.FC<LegalDisclosuresViewProps> = ({ homeState }) => {
  const targetCode = (homeState || 'OH').toUpperCase();
  const [rules, setRules] = useState<StateComplianceRule[]>([]);
  const [versionHash, setVersionHash] = useState<string>('loading');
  const [searchQuery, setSearchQuery] = useState('');
  const [consentMsg, setConsentMsg] = useState<string | null>(null);
  const [isLogging, setIsLogging] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void apiFetch('/api/compliance/rules')
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: { versionHash?: string; rules?: StateComplianceRule[] } | null) => {
        if (cancelled || !data) return;
        if (data.versionHash) setVersionHash(data.versionHash);
        if (Array.isArray(data.rules)) setRules(data.rules);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  const activeRule = useMemo<StateComplianceRule | null>(
    () => rules.find((r) => r.stateCode === targetCode) || rules[0] || null,
    [rules, targetCode]
  );

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.stateCode.toLowerCase().includes(q) ||
        r.stateName.toLowerCase().includes(q) ||
        r.statePrivacyAct.toLowerCase().includes(q) ||
        (r.biometricPrivacyAct || '').toLowerCase().includes(q)
    );
  }, [rules, searchQuery]);

  const handleLogClickwrap = async () => {
    setIsLogging(true);
    setConsentMsg(null);
    try {
      const stateCode = activeRule?.stateCode || targetCode;
      const stateName = activeRule?.stateName || stateCode;
      const resp = await apiFetch('/api/compliance/accept-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ homeState: stateCode }),
      });
      if (resp.ok) {
        setConsentMsg(
          `Logged acceptance of ${versionHash} for ${stateName} (${stateCode}).`
        );
      } else {
        setConsentMsg(`Unable to log acceptance (HTTP ${resp.status}). Sign in to record clickwrap.`);
      }
    } catch {
      setConsentMsg('Network error while recording clickwrap acceptance.');
    } finally {
      setIsLogging(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 md:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Scale className="h-6 w-6 text-[#0B6B56] dark:text-[#8DF4D6]" />
            Legal, Master Agreements &amp; 51-Jurisdiction Disclosures
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Version Hash: <code className="font-mono">{versionHash}</code> · Active Home State:{' '}
            <strong className="text-[#0B6B56] dark:text-[#8DF4D6]">
              {activeRule ? `${activeRule.stateName} (${activeRule.stateCode}) · ${activeRule.timezone}` : targetCode}
            </strong>
          </p>
        </div>
        <button
          type="button"
          disabled={isLogging}
          onClick={() => void handleLogClickwrap()}
          data-agent-action="legal.log_clickwrap_acceptance"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          Acknowledge &amp; Log Version Hash
        </button>
      </div>

      {consentMsg && (
        <div className="rounded-xl border border-[#0B6B56]/30 bg-[#E8FAF4]/60 dark:bg-[#0B6B56]/15 px-4 py-2.5 text-xs font-medium text-[#0B6B56] dark:text-[#8DF4D6]">
          {consentMsg}
        </div>
      )}

      <section
        data-testid="active-state-compliance-banner"
        className="rounded-2xl border border-[#0B6B56]/30 bg-[#E8FAF4]/60 dark:bg-[#0B6B56]/15 p-5 flex items-start gap-3"
      >
        <MapPin className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Active Jurisdiction Profile: {activeRule ? `${activeRule.stateName} (${activeRule.stateCode})` : targetCode}
          </h2>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {activeRule ? (
              <>
                <strong>Privacy Statute:</strong> {activeRule.statePrivacyAct}
                {activeRule.biometricPrivacyAct ? ` · Biometric: ${activeRule.biometricPrivacyAct}` : ''} ·{' '}
                <strong>Outreach Window:</strong> {activeRule.callingCurfewStart}–{activeRule.callingCurfewEnd}{' '}
                {activeRule.timezone}
                {activeRule.sundayCallsProhibited ? ' (Sunday Calls Prohibited)' : ''}
                {activeRule.maxCallsPer24h ? ` · Max ${activeRule.maxCallsPer24h} calls/24h` : ''} ·{' '}
                <strong>Arbitration Carve-Out:</strong> {activeRule.arbitrationCarveOut}
              </>
            ) : (
              'Loading verified 51-jurisdiction compliance matrix from server...'
            )}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-500/40 bg-amber-500/5 dark:bg-amber-950/25 p-5 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Blanket &ldquo;AS-IS / AS-AVAILABLE — USE AT YOUR OWN RISK&rdquo; Warranty Disclaimer
          </h2>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            Prob8 is provided strictly <strong>&ldquo;AS-IS&rdquo; and &ldquo;AS-AVAILABLE&rdquo;</strong> with zero warranties of merchantability, fitness for a particular purpose, accuracy, completeness, or uninterrupted availability. Software cannot visually inspect physical interiors or unrecorded defects. Prob8 makes <strong>zero guarantee</strong> regarding court docket completeness, ARV/AVM valuations, ownership status, tax liens, probate case outcomes, or contact/phone accuracy. <strong>Prob8 is a software tool only — NOT legal, appraisal, real estate brokerage, financial, or tax advice.</strong>
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <article className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-2.5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            1. Master Terms of Service &amp; Service Agreement
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            By accessing Prob8, you agree to a non-exclusive, revocable license subject to these Master Terms. Free Tier ($0/mo) includes up to 10 probate dossiers per county; Prob8 Pro (Early Adopter $199/mo, transitioning programmatically to $299/mo after 1,000 paid subscribers) unlocks nationwide 3,143-county coverage. No public Lifetime tier or Lifetime promo codes are sold.
          </p>
        </article>

        <article className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-2.5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            2. 100% Independent Due-Diligence Covenant &amp; Zero Data Harvesting
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            You accept <strong>100% independent responsibility</strong> to verify title, liens, physical condition, probate court authority, repair costs, comps, and statutory disclosures with licensed local professionals before making any offer or contract. Prob8 enforces strict tenant isolation and never sells or harvests your private CRM, pipeline, or deal underwriting data.
          </p>
        </article>

        <article className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-2.5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Gavel className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            3. Maximum Limitation of Liability &amp; Mutual Indemnification
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            To the fullest extent permitted by law, Prob8 shall not be liable for indirect, incidental, consequential, punitive, lost-profit, or investment damages arising from platform use. Aggregate liability is capped at subscription fees paid in the prior 12 months. Each party agrees to mutually indemnify and hold harmless the other against third-party claims resulting from willful misconduct or breach of applicable laws.
          </p>
        </article>

        <article className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-2.5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PhoneCall className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            4. Sole TCPA / DNC Outreach Warranty &amp; Arbitration Carve-Outs
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Users warrant <strong>sole legal responsibility</strong> for TCPA (47 U.S.C. § 227), state mini-TCPAs, National/State DNC scrubbing, bereavement buffers, STOP suppression, and CAN-SPAM compliance. Disputes are resolved through individual binding arbitration where enforceable, with explicit carve-outs for small-claims court and non-waivable state statutory remedies (e.g., CA McGill Rule, IL BIPA, MA c. 93A, NY GBL).
          </p>
        </article>
      </div>

      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Live 51-Jurisdiction Statutory Compliance Matrix (50 States + D.C.)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing {filteredRules.length} of {rules.length} jurisdictions.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter state or statute..."
              data-testid="compliance-matrix-search"
              className="w-full h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] pl-8 pr-3 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-1">
          {filteredRules.map((r) => {
            const isActive = r.stateCode === (activeRule?.stateCode || targetCode);
            return (
              <article
                key={r.stateCode}
                data-testid={`state-card-${r.stateCode}`}
                className={`rounded-xl border p-3.5 space-y-1.5 text-[11px] ${
                  isActive
                    ? 'border-[#0B6B56] bg-[#E8FAF4]/40 dark:bg-[#0B6B56]/15'
                    : 'border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA]/60 dark:bg-[#050911]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xs font-bold text-slate-900 dark:text-white">
                    {r.stateName} ({r.stateCode})
                  </h3>
                  <span className="font-mono text-[10px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                    {r.timezone} {isActive ? '· ACTIVE' : ''}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">
                  <strong>Privacy:</strong> {r.statePrivacyAct}
                </p>
                {r.biometricPrivacyAct && (
                  <p className="text-amber-700 dark:text-amber-300">
                    <strong>Biometric:</strong> {r.biometricPrivacyAct}
                  </p>
                )}
                <p className="text-slate-600 dark:text-slate-400">
                  <strong>Calls:</strong> {r.callingCurfewStart}–{r.callingCurfewEnd}
                  {r.sundayCallsProhibited ? ' · No Sundays' : ''}
                  {r.maxCallsPer24h ? ` · Max ${r.maxCallsPer24h}/24h` : ''}
                  {r.wholesalingDisclosureRequired ? ' · Wholesale Discl.' : ''}
                </p>
                <p className="text-slate-500 dark:text-slate-400 leading-snug">
                  {r.probateAdministrationNote}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
