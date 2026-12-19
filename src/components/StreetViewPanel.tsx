import React, { useEffect, useState } from 'react';
import { Box, Check, Compass, Copy, Layers, MapPin } from 'lucide-react';
import { OpenMap } from './OpenMap';

interface StreetViewPanelProps {
  lat: number;
  lng: number;
  address: string;
  heightClass?: string;
}

export const StreetViewPanel: React.FC<StreetViewPanelProps> = ({
  lat,
  lng,
  address,
  heightClass = 'h-[320px] sm:h-[380px]',
}) => {
  const [resolvedPos, setResolvedPos] = useState<{ lat: number; lng: number }>({ lat, lng });
  const [layer, setLayer] = useState<'hybrid' | 'roadmap' | 'isometric'>('roadmap');
  const [copiedCoords, setCopiedCoords] = useState(false);

  useEffect(() => {
    setResolvedPos({ lat, lng });
    if (!address.trim() || address.startsWith('GPS ')) return;
    let cancelled = false;
    fetch(`/api/geocode?q=${encodeURIComponent(address)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((geo: { lat?: number; lng?: number } | null) => {
        if (!cancelled && geo && typeof geo.lat === 'number' && typeof geo.lng === 'number') {
          if (Math.hypot(geo.lat - lat, geo.lng - lng) < 0.25) {
            setResolvedPos({ lat: geo.lat, lng: geo.lng });
          }
        }
      })
      .catch(() => {
        // Keep parcel coordinates cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [lat, lng, address]);

  const handleCopyCoords = () => {
    const coordStr = `${resolvedPos.lat.toFixed(6)}, ${resolvedPos.lng.toFixed(6)}`;
    void navigator.clipboard?.writeText(coordStr);
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 2000);
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#08101C] ${heightClass}`}
    >
      {layer === 'isometric' ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_top,#102D3A,#050911)] p-6 text-white">
          <svg
            viewBox="0 0 360 220"
            className="h-44 w-full max-w-[340px]"
            aria-label={`3D Isometric Parcel Elevation for ${address}`}
          >
            {/* Lot pad & setback lines */}
            <polygon
              points="180,35 320,105 180,175 40,105"
              fill="#0E2530"
              stroke="#4ECBA8"
              strokeWidth="1.8"
              strokeDasharray="4 3"
            />
            <polygon
              points="180,55 290,110 180,165 70,110"
              fill="#0B6B56"
              fillOpacity="0.22"
              stroke="#8DF4D6"
              strokeWidth="1.2"
            />
            {/* Isometric Structure Massing */}
            <polygon points="180,68 232,94 180,120 128,94" fill="#4ECBA8" stroke="#FFFFFF" strokeWidth="1.2" />
            <polygon points="128,94 180,120 180,148 128,122" fill="#0B6B56" stroke="#8DF4D6" strokeWidth="1" />
            <polygon points="232,94 180,120 180,148 232,122" fill="#084D3D" stroke="#8DF4D6" strokeWidth="1" />
            {/* Gable roof ridge */}
            <polygon points="180,52 232,94 180,106" fill="#8DF4D6" fillOpacity="0.85" />
            <polygon points="180,52 128,94 180,106" fill="#35A98A" fillOpacity="0.9" />
            {/* Compass North Indicator */}
            <text x="24" y="28" fill="#8DF4D6" fontFamily="monospace" fontSize="10" fontWeight="700">
              N · ISO-PARCEL 3D
            </text>
            <text x="24" y="204" fill="#94A3B8" fontFamily="monospace" fontSize="9">
              {resolvedPos.lat.toFixed(5)}°, {resolvedPos.lng.toFixed(5)}°
            </text>
          </svg>
          <p className="mt-1 font-mono text-[11px] text-[#8DF4D6]">
            Self-Hosted 3D Parcel Envelope · {address}
          </p>
        </div>
      ) : (
        <OpenMap
          center={resolvedPos}
          zoom={19}
          mapMode={layer}
          markers={[
            {
              id: 'parcel-street-target',
              lat: resolvedPos.lat,
              lng: resolvedPos.lng,
              title: address,
              color: '#0B6B56',
              scale: 1.15,
            },
          ]}
          className="h-full w-full min-h-[240px]"
          ariaLabel={`Self-Hosted Street and Parcel View for ${address}`}
        />
      )}

      <div className="absolute right-3 top-3 z-[400] flex items-center gap-1.5 rounded-xl bg-slate-950/85 p-1 text-white backdrop-blur-md border border-white/10">
        <button
          type="button"
          onClick={() => setLayer('roadmap')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            layer === 'roadmap' ? 'bg-[#0B6B56] text-white' : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <Compass className="h-3 w-3" />
          Street Vector
        </button>
        <button
          type="button"
          onClick={() => setLayer('hybrid')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            layer === 'hybrid' ? 'bg-[#0B6B56] text-white' : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <Layers className="h-3 w-3" />
          Aerial Hybrid
        </button>
        <button
          type="button"
          onClick={() => setLayer('isometric')}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            layer === 'isometric' ? 'bg-[#0B6B56] text-white' : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <Box className="h-3 w-3" />
          3D Parcel
        </button>
      </div>

      <div className="absolute inset-x-3 bottom-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg bg-slate-950/85 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-md border border-white/10">
          <MapPin className="h-3 w-3 text-[#8DF4D6] shrink-0" />
          <span className="truncate max-w-[200px] sm:max-w-xs">{address}</span>
          <span className="font-mono text-slate-300">
            {resolvedPos.lat.toFixed(5)}, {resolvedPos.lng.toFixed(5)}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopyCoords}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-lg bg-[#0B6B56] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#085443] shadow-sm"
        >
          {copiedCoords ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copiedCoords ? 'Coords Copied' : 'Copy Parcel GPS'}
        </button>
      </div>
    </div>
  );
};
