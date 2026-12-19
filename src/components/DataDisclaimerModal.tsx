import React, { useState } from 'react';
import { Camera, CheckCircle2, Scale, ShieldAlert, X } from 'lucide-react';
import { apiFetch } from '../services/dataService';

interface DataDisclaimerModalProps {
  propertyAddress?: string;
  onClose: () => void;
  onOpenLegalHub: () => void;
}

const UPVOTE_KEY = 'prob8_upvote_ai_photo_inspection';

export const DataDisclaimerModal: React.FC<DataDisclaimerModalProps> = ({
  propertyAddress,
  onClose,
  onOpenLegalHub,
}) => {
  const [hasUpvoted, setHasUpvoted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(UPVOTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [upvoteMessage, setUpvoteMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleUpvote = async () => {
    if (hasUpvoted || busy) return;
    setBusy(true);
    try {
      const resp = await apiFetch('/api/features/upvote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feature: 'ai_photo_inspection_verification' }),
      }).catch(() => null);
      if (resp && resp.ok) {
        setUpvoteMessage('Recorded your request for AI Photo-Inspection Verification.');
      } else {
        setUpvoteMessage('Saved your vote locally. AI photo checks are optional and would adjust tier pricing.');
      }
      try {
        window.localStorage.setItem(UPVOTE_KEY, '1');
      } catch {
        // ignore storage restrictions
      }
      setHasUpvoted(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Data and ARV Disclaimer"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050911]/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#08101C] dark:text-white">
                Data &amp; ARV Disclaimer
              </h2>
              {propertyAddress && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[340px]">
                  {propertyAddress}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close disclaimer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-3.5 space-y-1.5">
            <p className="font-semibold text-[#08101C] dark:text-white">
              1. Algorithmic Data &amp; Valuation Tool
            </p>
            <p>
              Prob8 aggregates public courthouse filings and third-party listing records. Software lacks human eyeballs to verify interior photos, structural defects, or unrecorded liens. Nothing is certified or guaranteed—use at your own risk. Investors carry 100% responsibility for independent inspections, title checks, and underwriting math.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#050911] p-3.5 space-y-1.5">
            <p className="font-semibold text-[#08101C] dark:text-white">
              2. Contact &amp; OSINT Lookup Accuracy
            </p>
            <p>
              OSINT and Google Dorking lookups cannot achieve 100% phone or email accuracy when numbers change, disconnect, or remain unpublished. Prob8 does not place calls to pre-verify contacts, and users remain solely responsible for TCPA, state mini-TCPA, and DNC compliance before outreach.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#0B6B56]/25 dark:border-[#4ECBA8]/30 bg-[#E8FAF4]/60 dark:bg-[#4ECBA8]/10 p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="text-xs text-[#08101C] dark:text-slate-200">
              <p className="font-semibold flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                Optional Add-On Feedback
              </p>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                Adding automated AI photo-inspection verification would increase monthly tier pricing due to vision compute costs.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={hasUpvoted || busy}
            onClick={() => void handleUpvote()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#0B6B56] dark:border-[#4ECBA8] bg-[#FFFFFF] dark:bg-[#08101C] px-4 py-2 text-xs font-bold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#0B6B56] hover:text-white dark:hover:bg-[#4ECBA8] dark:hover:text-[#050911] disabled:opacity-70 transition-colors"
          >
            {hasUpvoted ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Upvoted: AI Photo-Inspection Verification
              </>
            ) : (
              'Request AI Photo-Inspection Verification'
            )}
          </button>
          {upvoteMessage && (
            <p className="text-[11px] text-[#0B6B56] dark:text-[#8DF4D6] font-medium">{upvoteMessage}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLegalHub();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Scale className="h-3.5 w-3.5" />
            Open Legal &amp; Service Agreements
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] px-5 text-xs font-bold text-white dark:text-[#050911]"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};
