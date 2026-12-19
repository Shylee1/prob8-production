import React, { useState } from 'react';
import { Globe2, MapPin, ShieldCheck } from 'lucide-react';
import { US_STATES } from '../utils/usStates';

interface StateOnboardingModalProps {
  userName: string;
  initialState?: string;
  detectedState?: string;
  onComplete: (homeState: string) => void;
}

export const StateOnboardingModal: React.FC<StateOnboardingModalProps> = ({
  userName,
  initialState,
  detectedState,
  onComplete,
}) => {
  const [selectedState, setSelectedState] = useState<string>(initialState || detectedState || 'OH');
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const selectedLabel = US_STATES.find((s) => s.code === selectedState)?.name || selectedState;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedState) {
      setError('Select your primary US Home State to continue.');
      return;
    }
    if (!acceptedTerms) {
      setError(`Confirm the ${selectedLabel} privacy & TCPA compliance acknowledgment.`);
      return;
    }
    onComplete(selectedState);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Home State & Jurisdiction Compliance Onboarding"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 shadow-2xl space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 text-[#0B6B56] dark:text-[#8DF4D6]">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Select Your Home State
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Welcome, <span className="font-semibold text-slate-900 dark:text-white">{userName}</span>. Prob8 centers Discover on your Home State and enforces federal + {selectedLabel} statutory privacy, TCPA, and probate disclosures automatically.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="onboarding-home-state"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <Globe2 className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Primary Investment / Domicile State (Required)
            </label>
            <select
              id="onboarding-home-state"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              data-agent-action="onboarding.select_home_state"
              data-testid="onboarding-home-state"
              className="mt-1.5 w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-sm font-medium text-slate-900 dark:text-white"
            >
              {US_STATES.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.name} ({st.code}) · {st.timezone}
                </option>
              ))}
            </select>
            {detectedState && (
              <p className="mt-1 text-[11px] text-[#0B6B56] dark:text-[#8DF4D6]">
                Geo-detected jurisdiction hint: {detectedState}. Adjust anytime in Settings.
              </p>
            )}
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-3 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              data-agent-action="onboarding.accept_compliance_terms"
              className="mt-0.5 h-4 w-4 rounded accent-[#0B6B56]"
            />
            <span>
              I acknowledge Prob8&apos;s <strong className="text-slate-900 dark:text-white">{selectedLabel}</strong> &amp; federal TCPA, state privacy act, and non-solicitation/bereavement guardrails for probate estate outreach.
            </span>
          </label>

          <button
            type="submit"
            data-agent-action="onboarding.complete"
            data-testid="onboarding-complete-btn"
            className="w-full h-11 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] text-sm font-bold text-white dark:text-[#050911] hover:bg-[#085443] dark:hover:bg-[#8DF4D6] transition-colors flex items-center justify-center gap-2"
          >
            <ShieldCheck className="h-4 w-4" />
            Save Home State &amp; Enter Prob8
          </button>
        </form>
      </div>
    </div>
  );
};
