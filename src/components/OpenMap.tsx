import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { MapViewportBounds } from '../utils/viewportFilter';

export type OpenMapMode = 'roadmap' | 'satellite' | 'hybrid';

export interface OpenMapMarker {
  id: string;
  lat: number;
  lng: number;
  title?: string;
  color?: string;
  glyph?: string;
  scale?: number;
  onClick?: () => void;
}

interface OpenMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  boundingBox?: [number, number, number, number];
  mapMode?: OpenMapMode;
  markers?: OpenMapMarker[];
  polyline?: Array<{ lat: number; lng: number }>;
  fitToMarkers?: boolean;
  maxFitZoom?: number;
  onViewportChange?: (bounds: MapViewportBounds) => void;
  onVisiblePinCountChange?: (count: number) => void;
  className?: string;
  ariaLabel?: string;
}

function escapeAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Compact, crisp teardrop SVG pinpoint marker instead of oversized circles.
 */
function createTeardropPinIcon(color: string, glyph?: string, scale = 1): L.DivIcon {
  const width = Math.round(18 * scale);
  const height = Math.round(25 * scale);
  const safeColor = escapeAttr(color);
  const innerContent = glyph
    ? `<text x="12" y="13.5" text-anchor="middle" fill="#ffffff" font-family="var(--font-mono,monospace)" font-size="9.5" font-weight="800">${escapeAttr(
        glyph
      )}</text>`
    : `<circle cx="12" cy="10.5" r="3.4" fill="#ffffff" />`;

  return L.divIcon({
    className: 'prob8-map-pin',
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
    tooltipAnchor: [0, -height + 2],
    html: `<svg width="${width}" height="${height}" viewBox="0 0 24 34" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 2px 3px rgba(15,23,42,0.45));cursor:pointer;"><path d="M12 1C5.92487 1 1 5.92487 1 12C1 19.875 10.625 30.875 11.48 31.83C11.76 32.14 12.24 32.14 12.52 31.83C13.375 30.875 23 19.875 23 12C23 5.92487 18.0751 1 12 1Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="2"/>${innerContent}</svg>`,
  });
}

export const OpenMap: React.FC<OpenMapProps> = ({
  center,
  zoom = 4,
  boundingBox,
  mapMode = 'roadmap',
  markers = [],
  polyline = [],
  fitToMarkers = false,
  maxFitZoom = 14,
  onViewportChange,
  onVisiblePinCountChange,
  className = 'h-full w-full min-h-[320px]',
  ariaLabel = 'Interactive Open-Source Map',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayersRef = useRef<L.TileLayer[]>([]);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const viewportCbRef = useRef(onViewportChange);
  viewportCbRef.current = onViewportChange;
  const visiblePinCbRef = useRef(onVisiblePinCountChange);
  visiblePinCbRef.current = onVisiblePinCountChange;
  const renderedPositionsRef = useRef<Array<[number, number]>>([]);
  const lastViewKeyRef = useRef<string>('');

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: true,
      preferCanvas: true,
    });
    const overlayGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    overlayLayerRef.current = overlayGroup;

    const emitBounds = () => {
      const size = map.getSize();
      if (size.x === 0 || size.y === 0) return;
      const b = map.getBounds();
      const cb = viewportCbRef.current;
      if (cb) {
        cb({
          north: b.getNorth(),
          south: b.getSouth(),
          east: b.getEast(),
          west: b.getWest(),
          zoom: map.getZoom(),
        });
      }
      const pinCb = visiblePinCbRef.current;
      if (pinCb) {
        let count = 0;
        for (const [lat, lng] of renderedPositionsRef.current) {
          if (b.contains([lat, lng])) count++;
        }
        pinCb(count);
      }
    };

    map.on('moveend zoomend', emitBounds);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      observer.observe(el);
    }
    const rafId = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
      emitBounds();
    });

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      map.off('moveend zoomend', emitBounds);
      map.remove();
      mapRef.current = null;
      overlayLayerRef.current = null;
      baseLayersRef.current = [];
    };
  }, []);

  // Switch self-hosted vector & aerial tile layers (/api/maps/tile/:mode/:z/:x/:y)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const layer of baseLayersRef.current) {
      map.removeLayer(layer);
    }
    baseLayersRef.current = [];

    const roadUrl =
      (import.meta.env.VITE_SELF_HOSTED_TILE_URL as string | undefined) ||
      '/api/maps/tile/roadmap/{z}/{x}/{y}';
    const satUrl =
      (import.meta.env.VITE_SELF_HOSTED_SAT_URL as string | undefined) ||
      '/api/maps/tile/satellite/{z}/{x}/{y}';
    const hybridUrl =
      (import.meta.env.VITE_SELF_HOSTED_HYBRID_URL as string | undefined) ||
      '/api/maps/tile/hybrid/{z}/{x}/{y}';

    if (mapMode === 'roadmap') {
      const roadLayer = L.tileLayer(roadUrl, {
        maxZoom: 19,
        attribution: '&copy; Prob8 Spatial Vault',
      });
      roadLayer.addTo(map);
      baseLayersRef.current = [roadLayer];
    } else if (mapMode === 'satellite') {
      const satLayer = L.tileLayer(satUrl, {
        maxZoom: 19,
        attribution: 'Aerial Mesh &copy; Prob8 Geospatial Engine',
      });
      satLayer.addTo(map);
      baseLayersRef.current = [satLayer];
    } else {
      const hybridLayer = L.tileLayer(hybridUrl, {
        maxZoom: 19,
        attribution: 'Hybrid Vector &amp; Parcel Grid &copy; Prob8 Spatial Vault',
      });
      hybridLayer.addTo(map);
      baseLayersRef.current = [hybridLayer];
    }
  }, [mapMode]);

  // Update camera only when explicit center/zoom/fit target changes (preserves user pan/zoom!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const boundsPts = markers
      .filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng))
      .map((m) => [m.lat, m.lng] as [number, number]);

    const bboxKey = boundingBox ? boundingBox.map((n) => n.toFixed(3)).join(',') : '';
    const viewKey = `${center.lat.toFixed(4)}|${center.lng.toFixed(4)}|${zoom}|${fitToMarkers}|${bboxKey}`;
    if (lastViewKeyRef.current !== viewKey) {
      lastViewKeyRef.current = viewKey;
      if (fitToMarkers && boundsPts.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPts), { padding: [44, 44], maxZoom: maxFitZoom });
      } else if (fitToMarkers && boundsPts.length === 1) {
        map.setView(boundsPts[0], Math.max(zoom, 13), { animate: false });
      } else if (boundingBox && boundingBox.length === 4) {
        map.fitBounds(
          [
            [boundingBox[0], boundingBox[2]],
            [boundingBox[1], boundingBox[3]],
          ],
          { padding: [24, 24], maxZoom: Math.max(zoom, 8) }
        );
      } else {
        map.setView([center.lat, center.lng], zoom, { animate: false });
      }
      map.invalidateSize({ animate: false });
    }
  }, [center.lat, center.lng, zoom, boundingBox, fitToMarkers, maxFitZoom, markers]);

  // Render teardrop pins & optional route polyline cleanly without resetting user zoom
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (polyline.length > 1) {
      L.polyline(
        polyline.map((pt) => [pt.lat, pt.lng] as [number, number]),
        {
          color: '#0B6B56',
          weight: 3.5,
          opacity: 0.9,
          dashArray: '8 6',
        }
      ).addTo(group);
    }

    const seenBuckets = new Map<string, number>();
    const renderedCoords: Array<[number, number]> = [];

    for (const m of markers) {
      if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) continue;
      // Visually offset exact duplicate coordinates cleanly so stacked pins stay clickable & countable
      const bucketKey = `${m.lat.toFixed(4)}|${m.lng.toFixed(4)}`;
      const dupIndex = seenBuckets.get(bucketKey) ?? 0;
      seenBuckets.set(bucketKey, dupIndex + 1);
      let renderLat = m.lat;
      let renderLng = m.lng;
      if (dupIndex > 0) {
        const angle = (dupIndex * 137.5 * Math.PI) / 180;
        const radius = 0.00035 * Math.ceil(dupIndex / 4);
        renderLat += Math.cos(angle) * radius;
        renderLng += Math.sin(angle) * radius;
      }

      renderedCoords.push([renderLat, renderLng]);
      const marker = L.marker([renderLat, renderLng], {
        icon: createTeardropPinIcon(m.color || '#0B6B56', m.glyph, m.scale ?? 1),
        title: m.title,
      });
      if (m.title) {
        marker.bindTooltip(m.title, { direction: 'top', offset: [0, -22] });
      }
      if (m.onClick) {
        marker.on('click', m.onClick);
      }
      marker.addTo(group);
    }

    renderedPositionsRef.current = renderedCoords;
    if (visiblePinCbRef.current) {
      const b = map.getBounds();
      let count = 0;
      for (const [lat, lng] of renderedCoords) {
        if (b.contains([lat, lng])) count++;
      }
      visiblePinCbRef.current(count);
    }
  }, [markers, polyline]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      className={`prob8-leaflet-container ${className}`}
    />
  );
};
