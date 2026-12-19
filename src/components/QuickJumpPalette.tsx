import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Compass, MapPin, Search, X } from 'lucide-react';
import type { PropertyRecord } from '../types';
import type { AppView } from './TopBar';

interface QuickJumpPaletteProps {
  isOpen: boolean;
  isAdmin: boolean;
  properties: PropertyRecord[];
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onOpenProperty: (property: PropertyRecord) => void;
}

const VIEW_TARGETS: Array<{ id: AppView; label: string; hint: string; adminOnly?: boolean }> = [
  { id: 'discover', label: 'Discover', hint: 'Map & probate property search' },
  { id: 'buyboxes', label: 'Buy-Boxes & Alerts', hint: 'Saved criteria & push rules' },
  { id: 'pipeline', label: 'Property Pipeline', hint: 'Kanban, table, archive & CSV' },
  { id: 'partner_portfolios', label: 'Partner Portfolios', hint: 'Co-investor folders' },
  { id: 'people', label: 'People CRM', hint: 'Executors, heirs & attorneys' },
  { id: 'portfolio', label: 'Owned Portfolio', hint: 'Closed assets & cash flow' },
  { id: 'route', label: 'Field Route & Maps', hint: 'GPS driving-for-dollars pins' },
  { id: 'integrations', label: 'Integrations', hint: 'Webhooks & local Ollama' },
  { id: 'docs', label: 'Documentation', hint: 'Manual, formulas & compliance' },
  { id: 'support', label: 'Support & Refunds', hint: 'Contact & ticket desk' },
  { id: 'settings', label: 'Settings', hint: 'Profile, Home State & privacy' },
  { id: 'legal', label: 'Legal & Privacy', hint: '51-jurisdiction disclosures' },
  { id: 'admin', label: 'Admin Dashboard', hint: 'Operations & doc triage', adminOnly: true },
];

export const QuickJumpPalette: React.FC<QuickJumpPaletteProps> = ({
  isOpen,
  isAdmin,
  properties,
  onClose,
  onNavigate,
  onOpenProperty,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const matchingViews = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VIEW_TARGETS.filter((v) => !v.adminOnly || isAdmin).filter(
      (v) => !q || v.label.toLowerCase().includes(q) || v.hint.toLowerCase().includes(q)
    );
  }, [query, isAdmin]);

  const matchingProperties = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return properties.slice(0, 5);
    return properties
      .filter((p) =>
        `${p.address} ${p.city} ${p.state} ${p.county} ${p.probateCaseNumber} ${p.apn}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 6);
  }, [query, properties]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Jump Command Palette"
      className="fixed inset-0 z-[75] flex items-start justify-center bg-[#050911]/65 p-4 pt-16 sm:pt-24 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[#E2EBEB] dark:border-[#172A46] px-4 py-3">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page or search address, case #, APN..."
            aria-label="Quick jump search"
            className="w-full bg-transparent text-sm text-[#08101C] dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          <div>
            <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Pages
            </p>
            <div className="space-y-0.5">
              {matchingViews.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E]"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Compass className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6] shrink-0" />
                    <span className="text-xs font-semibold text-[#08101C] dark:text-white">{item.label}</span>
                    <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.hint}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {matchingProperties.length > 0 && (
            <div>
              <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Loaded Properties
              </p>
              <div className="space-y-0.5">
                {matchingProperties.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => {
                      onOpenProperty(prop);
                      onClose();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E]"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <MapPin className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6] shrink-0" />
                      <span className="truncate text-xs font-semibold text-[#08101C] dark:text-white">
                        {prop.address}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {prop.county}, {prop.state} · {prop.probateCaseNumber}
                      </span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
