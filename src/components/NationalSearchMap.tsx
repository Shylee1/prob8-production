import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Globe2, Layers, LocateFixed, MapPin, Navigation, Search, TrendingUp, X } from 'lucide-react';
import type { PropertyRecord } from '../types';
import { formatCurrency } from '../utils/formatters';
import type { MapViewportBounds } from '../utils/viewportFilter';
import { OpenMap, type OpenMapMarker } from './OpenMap';

interface NationalSearchMapProps {
  properties: PropertyRecord[];
  selectedProperty: PropertyRecord | null;
  center: { lat: number; lng: number; zoomLevel?: number; boundingBox?: [number, number, number, number] };
  isNationalBrowse: boolean;
  onSelectProperty: (property: PropertyRecord) => void;
  onOpenMarketResearch: (property: PropertyRecord) => void;
  onSearchLocation: (query: string) => void;
  onUseMyLocation: () => void;
  onViewportChange?: (bounds: MapViewportBounds) => void;
  isSearching: boolean;
  savedPropertyIds: Set<string>;
  hideMapOnMobile?: boolean;
}

type MapVisualMode = 'roadmap' | 'satellite' | 'hybrid';

interface GeoSuggestionItem {
  label: string;
  query: string;
}

const US_CENTER = { lat: 39.8283, lng: -98.5795 };

export const NationalSearchMap: React.FC<NationalSearchMapProps> = ({
  properties,
  selectedProperty,
  center,
  isNationalBrowse,
  onSelectProperty,
  onOpenMarketResearch,
  onSearchLocation,
  onUseMyLocation,
  onViewportChange,
  isSearching,
  savedPropertyIds,
  hideMapOnMobile = false,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [mapMode, setMapMode] = useState<MapVisualMode>('roadmap');
  const [hoveredProp, setHoveredProp] = useState<PropertyRecord | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<GeoSuggestionItem[]>([]);
  const [visiblePinCount, setVisiblePinCount] = useState<number>(properties.length);

  useEffect(() => {
    if (properties.length === 0) {
      setVisiblePinCount(0);
    }
  }, [properties.length]);

  useEffect(() => {
    if (isNationalBrowse) {
      setSearchInput('');
      setSuggestions([]);
    }
  }, [isNationalBrowse]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/geo/autocomplete?q=${encodeURIComponent(trimmed)}`)
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data: { suggestions?: GeoSuggestionItem[] }) => {
          if (!cancelled) setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchInput]);

  const handleSubmitSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!searchInput.trim()) return;
      setShowSuggestions(false);
      onSearchLocation(searchInput.trim());
    },
    [searchInput, onSearchLocation]
  );

  const handleSelectSuggestion = useCallback(
    (suggestion: GeoSuggestionItem) => {
      setSearchInput(suggestion.label);
      setShowSuggestions(false);
      onSearchLocation(suggestion.query || suggestion.label);
    },
    [onSearchLocation]
  );

  const mapMarkers: OpenMapMarker[] = useMemo(
    () =>
      properties.map((prop) => {
        const isSaved = savedPropertyIds.has(prop.id);
        const isSelected = selectedProperty?.id === prop.id || hoveredProp?.id === prop.id;
        const pinColor = isSelected
          ? '#35A98A'
          : prop.status === 'reentered_probate'
            ? '#D97706'
            : isSaved
              ? '#0B6B56'
              : '#08101C';
        return {
          id: prop.id,
          lat: prop.lat,
          lng: prop.lng,
          title: `${prop.address}, ${prop.city}, ${prop.state} · Est ${formatCurrency(prop.avmValue)}`,
          color: pinColor,
          scale: isSelected ? 1.3 : 0.94,
          onClick: () => {
            setHoveredProp(prop);
          },
        };
      }),
    [properties, savedPropertyIds, selectedProperty?.id, hoveredProp?.id]
  );

  const [copiedPinId, setCopiedPinId] = useState<string | null>(null);
  const handleCopyPinCoords = (prop: PropertyRecord) => {
    void navigator.clipboard?.writeText(`${prop.lat.toFixed(6)}, ${prop.lng.toFixed(6)}`);
    setCopiedPinId(prop.id);
    setTimeout(() => setCopiedPinId(null), 1800);
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      <form onSubmit={handleSubmitSearch} className="relative z-20 flex flex-wrap sm:flex-nowrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <label htmlFor="national-probate-search" className="sr-only">
            Search any US State, County, City, or Zip Code
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            id="national-probate-search"
            type="text"
            value={searchInput}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setShowSuggestions(true);
            }}
            placeholder="Search any US State, County, City, or Zip (e.g., Columbus OH, Maricopa AZ, 33133)..."
            className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] pl-10 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 shadow-xs focus:border-[#0B6B56] focus:outline-none focus:ring-2 focus:ring-[#0B6B56]/20"
          />

          {showSuggestions && suggestions.length > 0 && (
            <ul className="absolute left-0 right-0 top-12 z-30 max-h-64 overflow-y-auto rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] py-1.5 shadow-lg">
              {suggestions.map((s, idx) => (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    <span className="truncate">{s.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="submit"
            disabled={isSearching}
            className="h-11 rounded-xl bg-[#0B6B56] px-4 text-sm font-semibold text-white hover:bg-[#085443] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {isSearching ? 'Searching...' : 'Search US'}
          </button>
          <button
            type="button"
            onClick={onUseMyLocation}
            disabled={isSearching}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <LocateFixed className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
            <span className="hidden sm:inline">Near Me</span>
          </button>
        </div>
      </form>

      <div
        className={`${
          hideMapOnMobile ? 'hidden lg:flex' : 'flex h-[480px] sm:h-[580px]'
        } relative flex-col lg:h-auto lg:flex-1 min-h-[440px] lg:min-h-[460px] overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-950`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-2 z-10">
          <div
            role="group"
            aria-label="Map View Mode"
            className="inline-flex max-w-full overflow-x-auto items-center gap-1 rounded-xl border border-slate-700 bg-[#050911] p-1"
          >
            {(
              [
                { id: 'roadmap', label: 'Map', icon: <Globe2 className="h-3.5 w-3.5" /> },
                { id: 'satellite', label: 'Satellite', icon: <Layers className="h-3.5 w-3.5" /> },
                { id: 'hybrid', label: 'Hybrid', icon: <Navigation className="h-3.5 w-3.5" /> },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setMapMode(mode.id)}
                className={`inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mapMode === mode.id
                    ? 'bg-[#0B6B56] text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {mode.icon}
                <span>{mode.label}</span>
              </button>
            ))}
          </div>

          <span
            data-testid="visible-pins-count"
            className="hidden sm:inline font-mono text-[11px] text-slate-300 tabular-nums"
          >
            Visible Pins: {visiblePinCount.toLocaleString()}
          </span>
        </div>

        <div className="relative flex-1 min-h-0">
          <OpenMap
            center={isNationalBrowse ? US_CENTER : center}
            zoom={isNationalBrowse ? 4 : center.zoomLevel ?? 11}
            boundingBox={isNationalBrowse ? undefined : center.boundingBox}
            mapMode={mapMode}
            markers={mapMarkers}
            fitToMarkers={!isNationalBrowse && mapMarkers.length > 0}
            maxFitZoom={13}
            onViewportChange={onViewportChange}
            onVisiblePinCountChange={setVisiblePinCount}
            className="h-full w-full min-h-[400px]"
            ariaLabel="Interactive Nationwide Viewport Probate Parcel Map"
          />

          {hoveredProp && (
            <div className="absolute left-3 bottom-7 z-[450] w-[280px] rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-3 text-slate-900 dark:text-white shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold truncate">{hoveredProp.address}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {hoveredProp.city}, {hoveredProp.state} {hoveredProp.zip}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHoveredProp(null)}
                  aria-label="Close map pin summary"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1.5 font-mono text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] tabular-nums">
                Est {formatCurrency(hoveredProp.avmValue)} · Ask {formatCurrency(hoveredProp.probatePrice)}
              </p>
              <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => onSelectProperty(hoveredProp)}
                  className="shrink-0 rounded-lg bg-[#0B6B56] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#085443] whitespace-nowrap"
                >
                  Dossier
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMarketResearch(hoveredProp)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <TrendingUp className="h-3 w-3" />
                  Research
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyPinCoords(hoveredProp)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Copy className="h-3 w-3" />
                  {copiedPinId === hoveredProp.id ? 'GPS Copied' : 'Copy GPS'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
