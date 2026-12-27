import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Compass,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  Radio,
  Route,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { FieldRouteStop, PipelineDeal, PropertyRecord } from '../types';
import { apiFetch } from '../services/dataService';
import { formatCurrency, formatDateShort } from '../utils/formatters';
import { optimizeRouteRemote } from '../services/engineClient';
import { OpenMap, type OpenMapMarker } from './OpenMap';
import { SpatialArHud } from './SpatialArHud';

interface FieldRouteViewProps {
  stops: FieldRouteStop[];
  pipelineDeals: PipelineDeal[];
  searchedProperties: PropertyRecord[];
  userHomeState?: string;
  onSavePropertyToPipeline?: (property: PropertyRecord, note?: string) => void;
  onPinCurrentGps: (input: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    address: string;
    city: string;
    state: string;
    conditionTag: FieldRouteStop['conditionTag'];
    notes: string;
  }) => void;
  onAddPropertyStop: (property: PropertyRecord, conditionTag?: FieldRouteStop['conditionTag']) => void;
  onRemoveStop: (stopId: string) => void;
  onReorderStops?: (ordered: FieldRouteStop[]) => void;
  onQuickAddToPipeline: (stop: FieldRouteStop) => void;
  onQuickAddToCrm: (stop: FieldRouteStop) => void;
  onOpenDossier: (property: PropertyRecord) => void;
  onGoToDiscover: () => void;
}

const CONDITION_TAGS: FieldRouteStop['conditionTag'][] = [
  'Vacant / Overgrown',
  'Boarded / Distressed',
  'Probate Lead',
  'Follow-Up Needed',
];

interface RouteLeg {
  fromAddress: string;
  toAddress: string;
  distanceMiles: number;
  bearing: string;
  estMinutes: number;
}

export const FieldRouteView: React.FC<FieldRouteViewProps> = ({
  stops,
  pipelineDeals,
  searchedProperties,
  userHomeState = 'OH',
  onSavePropertyToPipeline,
  onPinCurrentGps,
  onAddPropertyStop,
  onRemoveStop,
  onReorderStops,
  onQuickAddToPipeline,
  onQuickAddToCrm,
  onOpenDossier,
  onGoToDiscover,
}) => {
  const [selectedCondition, setSelectedCondition] =
    useState<FieldRouteStop['conditionTag']>('Vacant / Overgrown');
  const [quickNote, setQuickNote] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [propertyToImportId, setPropertyToImportId] = useState('');
  const [showArHud, setShowArHud] = useState(false);
  const [routePlan, setRoutePlan] = useState<{
    totalDistanceMiles: number;
    totalEstMinutes: number;
    legs: RouteLeg[];
  } | null>(null);
  const [isPlanningRoute, setIsPlanningRoute] = useState(false);

  const availableImports = useMemo(() => {
    const existingPropIds = new Set(stops.map((s) => s.property?.id).filter(Boolean));
    const combined = [...pipelineDeals.map((d) => d.property), ...searchedProperties];
    const seen = new Set<string>();
    return combined.filter((p) => {
      if (seen.has(p.id) || existingPropIds.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [stops, pipelineDeals, searchedProperties]);

  const selectedStop = useMemo(
    () => stops.find((s) => s.id === selectedStopId) ?? stops[0] ?? null,
    [stops, selectedStopId]
  );

  const mapCenter = useMemo(() => {
    if (selectedStop) return { lat: selectedStop.lat, lng: selectedStop.lng };
    return { lat: 39.8283, lng: -98.5795 };
  }, [selectedStop]);

  const routeMarkers: OpenMapMarker[] = useMemo(
    () =>
      stops.map((stop, idx) => {
        const isSel = selectedStop?.id === stop.id;
        return {
          id: stop.id,
          lat: stop.lat,
          lng: stop.lng,
          title: `Stop ${idx + 1}: ${stop.address}`,
          color: isSel ? '#B45309' : '#0B6B56',
          glyph: String(idx + 1),
          scale: isSel ? 1.2 : 1,
          onClick: () => setSelectedStopId(stop.id),
        };
      }),
    [stops, selectedStop?.id]
  );

  const routePolyline = useMemo(
    () => stops.map((s) => ({ lat: s.lat, lng: s.lng })),
    [stops]
  );

  const handleComputeTurnByTurn = async (targetStops: FieldRouteStop[]) => {
    if (targetStops.length < 2) {
      setGeoMessage('Add at least 2 stops to compute a multi-stop turn-by-turn route.');
      return;
    }
    setIsPlanningRoute(true);
    try {
      const resp = await apiFetch('/api/maps/route-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stops: targetStops.map((s) => ({ id: s.id, address: s.address, lat: s.lat, lng: s.lng })),
        }),
      });
      if (resp.ok) {
        const plan = (await resp.json()) as {
          totalDistanceMiles: number;
          totalEstMinutes: number;
          legs: RouteLeg[];
        };
        setRoutePlan(plan);
        setGeoMessage(
          `Built-in turn-by-turn manifest ready: ${plan.totalDistanceMiles} mi (~${plan.totalEstMinutes} min drive).`
        );
      }
    } finally {
      setIsPlanningRoute(false);
    }
  };

  const handleDrivePinGps = () => {
    setGeoMessage(null);
    if (!navigator.geolocation) {
      setGeoMessage('GPS geolocation unavailable on this device.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 15);
        let address = `Pinned ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        let city = 'Field Pin';
        let state = 'US';

        try {
          const resp = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (resp.ok) {
            const geo = (await resp.json()) as { city?: string; state?: string };
            if (geo.city) city = geo.city;
            if (geo.state) state = geo.state;
            address = `GPS Pin near ${city}, ${state}`;
          }
        } catch {
          // Keep raw coordinates label cleanly
        }

        onPinCurrentGps({
          lat,
          lng,
          accuracyMeters: accuracy,
          address,
          city,
          state,
          conditionTag: selectedCondition,
          notes: quickNote.trim() || `Driving-for-Dollars capture (${selectedCondition})`,
        });
        setQuickNote('');
        setIsLocating(false);
        setGeoMessage(`Logged GPS stop (${lat}, ${lng}) ±${accuracy}m`);
      },
      () => {
        setIsLocating(false);
        setGeoMessage('Location permission denied. Enable GPS to log live driving pins.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-6 py-6 space-y-5">
      <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Navigation className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Self-Hosted Field Driving Route ({stops.length} {stops.length === 1 ? 'Stop' : 'Stops'})
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pin distressed properties on the go and run Prob8&apos;s built-in shortest-loop turn-by-turn planner directly on our vector map.
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setShowArHud(true)}
              data-agent-action="field.open_spatial_ar"
              data-testid="launch-spatial-ar-btn"
              className="inline-flex shrink-0 h-10 items-center gap-2 rounded-xl border border-[#0B6B56]/40 bg-[#E8FAF4] dark:bg-[#0E1B2E] px-4 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:bg-[#d6f5ea] dark:hover:bg-[#142740] whitespace-nowrap"
            >
              <Radio className="h-4 w-4" />
              Spatial AR HUD
            </button>
            {stops.length > 0 && (
              <>
                {stops.length > 1 && onReorderStops && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await optimizeRouteRemote(stops);
                      if (!res) {
                        setGeoMessage('Unable to optimize route right now. Sign in and try again.');
                        return;
                      }
                      onReorderStops(res.ordered);
                      setGeoMessage(`Sorted ${res.ordered.length} stops (~${res.totalDistanceMiles} mi shortest loop).`);
                      void handleComputeTurnByTurn(res.ordered);
                    }}
                    className="inline-flex shrink-0 h-10 items-center gap-2 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-4 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Route className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    Optimize Order
                  </button>
                )}
                <button
                  type="button"
                  disabled={isPlanningRoute || stops.length < 2}
                  onClick={() => void handleComputeTurnByTurn(stops)}
                  className="inline-flex shrink-0 h-10 items-center gap-2 rounded-xl bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Compass className="h-4 w-4" />
                  {isPlanningRoute ? 'Calculating...' : 'Generate Route Legs'}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center border-t border-slate-100 dark:border-slate-800 pt-3">
          <div className="md:col-span-3">
            <label htmlFor="drive-condition" className="sr-only">Condition Tag</label>
            <select
              id="drive-condition"
              value={selectedCondition}
              onChange={(e) => setSelectedCondition(e.target.value as FieldRouteStop['conditionTag'])}
              className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {CONDITION_TAGS.map((tag) => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-5">
            <input
              type="text"
              aria-label="Quick driving field note"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Optional note (e.g., tarp on roof, tall grass, probate notice)..."
              className="w-full h-11 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-4 flex gap-2">
            <button
              type="button"
              onClick={handleDrivePinGps}
              disabled={isLocating}
              className="flex-1 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0B6B56] px-4 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-60"
            >
              <LocateFixed className={`h-4 w-4 ${isLocating ? 'animate-pulse' : ''}`} />
              {isLocating ? 'Locking GPS...' : 'Pin Current GPS Location'}
            </button>
          </div>
        </div>

        {availableImports.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <select
              aria-label="Import searched or pipeline property to field route"
              value={propertyToImportId}
              onChange={(e) => setPropertyToImportId(e.target.value)}
              className="flex-1 min-w-[200px] h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
            >
              <option value="">Add parcel from Discover or Pipeline...</option>
              {availableImports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address}, {p.city}, {p.state}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!propertyToImportId}
              onClick={() => {
                const found = availableImports.find((p) => p.id === propertyToImportId);
                if (found) {
                  onAddPropertyStop(found, selectedCondition);
                  setPropertyToImportId('');
                }
              }}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-3.5 text-xs font-semibold text-slate-800 dark:text-white disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Stop
            </button>
          </div>
        )}

        {geoMessage && (
          <p className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{geoMessage}</p>
        )}

        {routePlan && routePlan.legs.length > 0 && (
          <div className="rounded-xl border border-[#0B6B56]/30 bg-[#E8FAF4]/60 dark:bg-[#0E1B2E] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-slate-900 dark:text-white">
                Built-In Route Manifest · {routePlan.totalDistanceMiles} mi ({routePlan.totalEstMinutes} min)
              </span>
              <button
                type="button"
                onClick={() => setRoutePlan(null)}
                className="text-[11px] font-semibold text-slate-500 hover:underline"
              >
                Dismiss
              </button>
            </div>
            <ol className="space-y-1.5 font-mono text-[11px]">
              {routePlan.legs.map((leg, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>
                    {i + 1}. {leg.fromAddress} &rarr; {leg.toAddress}
                  </span>
                  <span className="text-[#0B6B56] dark:text-[#8DF4D6] font-bold">
                    Head {leg.bearing} · {leg.distanceMiles} mi (~{leg.estMinutes} min)
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {stops.length === 0 ? (
        <div className="mx-auto max-w-2xl py-12 px-4 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-[#08101C]/70">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B6B56]/10 dark:bg-[#4ECBA8]/15 text-[#0B6B56] dark:text-[#8DF4D6]">
            <MapPin className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
            Your Field Driving List is Empty
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Tap <strong>Pin Current GPS Location</strong> while driving or import parcels from Discover/Pipeline, then optimize your turn-by-turn route cleanly inside Prob8.
          </p>
          <button
            type="button"
            onClick={onGoToDiscover}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] px-4 text-xs font-semibold text-white"
          >
            <Compass className="h-4 w-4" />
            Browse Nationwide Probate Parcels
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {stops.map((stop, idx) => {
              const isSelected = selectedStop?.id === stop.id;
              return (
                <article
                  key={stop.id}
                  onClick={() => setSelectedStopId(stop.id)}
                  className={`cursor-pointer rounded-2xl border bg-white dark:bg-[#08101C] p-4 space-y-3 transition-all ${
                    isSelected
                      ? 'border-[#0B6B56] ring-2 ring-[#0B6B56]/20'
                      : 'border-[#E2EBEB] dark:border-[#172A46]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-bold text-[#0B6B56] dark:text-[#8DF4D6]">
                        STOP {idx + 1} · {stop.conditionTag}
                      </p>
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {stop.address}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {stop.city}, {stop.state} · {stop.lat.toFixed(4)}, {stop.lng.toFixed(4)} · {formatDateShort(stop.visitedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveStop(stop.id);
                      }}
                      aria-label={`Remove stop ${stop.address}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {stop.notes && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#050911] rounded-lg px-2.5 py-1.5">
                      {stop.notes}
                    </p>
                  )}

                  <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-2.5 pb-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedStopId(stop.id);
                      }}
                      className="inline-flex shrink-0 h-8 items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-800 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-700 whitespace-nowrap"
                    >
                      <MapPin className="h-3 w-3 text-[#8DF4D6]" />
                      Focus Pin
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickAddToPipeline(stop);
                      }}
                      className="inline-flex shrink-0 h-8 items-center gap-1 rounded-lg bg-[#0B6B56] px-2.5 text-[11px] font-semibold text-white hover:bg-[#085443] whitespace-nowrap"
                    >
                      <Briefcase className="h-3 w-3" />
                      + Pipeline
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickAddToCrm(stop);
                      }}
                      className="inline-flex shrink-0 h-8 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      <UserPlus className="h-3 w-3" />
                      + CRM
                    </button>
                    {stop.property && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (stop.property) onOpenDossier(stop.property);
                        }}
                        className="shrink-0 ml-auto text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:underline whitespace-nowrap"
                      >
                        Dossier ({formatCurrency(stop.property.avmValue)})
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="relative lg:col-span-7 min-h-[420px] lg:min-h-[580px] overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-slate-900">
            <OpenMap
              center={mapCenter}
              zoom={stops.length > 1 ? 11 : 14}
              mapMode="roadmap"
              markers={routeMarkers}
              polyline={routePolyline}
              fitToMarkers={stops.length > 0}
              maxFitZoom={15}
              className="h-full w-full min-h-[420px] lg:min-h-[580px]"
              ariaLabel="Self-Hosted Field Pins Route Map View"
            />

            {selectedStop && (
              <div className="absolute left-3 bottom-7 z-[450] w-[260px] rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-3 text-slate-900 dark:text-white shadow-xl space-y-2">
                <div>
                  <p className="font-display text-xs font-bold truncate">{selectedStop.address}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedStop.conditionTag} · {selectedStop.lat.toFixed(4)}, {selectedStop.lng.toFixed(4)}
                  </p>
                </div>
                <div className="flex gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => onQuickAddToPipeline(selectedStop)}
                    className="shrink-0 rounded-lg bg-[#0B6B56] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#085443]"
                  >
                    + Pipeline
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickAddToCrm(selectedStop)}
                    className="shrink-0 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 py-1 text-[11px] font-semibold"
                  >
                    + CRM
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {showArHud && (
        <SpatialArHud
          properties={
            [...pipelineDeals.map((d) => d.property), ...searchedProperties].filter(
              (p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx
            )
          }
          userHomeState={userHomeState}
          onSaveToPipeline={(property, note) => {
            if (onSavePropertyToPipeline) {
              onSavePropertyToPipeline(property, note);
            } else {
              onAddPropertyStop(property, 'Probate Lead');
            }
          }}
          onOpenDossier={(property) => {
            setShowArHud(false);
            onOpenDossier(property);
          }}
          onClose={() => setShowArHud(false)}
        />
      )}
    </div>
  );
};
