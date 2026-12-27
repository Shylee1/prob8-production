import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Briefcase,
  Camera,
  Compass,
  LocateFixed,
  Mic,
  MicOff,
  Radio,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import type { PropertyRecord } from '../types';
import { formatCurrency } from '../utils/formatters';
import { getComplianceRuleForState } from '../utils/stateComplianceMatrix';

interface SpatialArHudProps {
  properties: PropertyRecord[];
  userHomeState: string;
  onSaveToPipeline: (property: PropertyRecord, note?: string) => void;
  onOpenDossier: (property: PropertyRecord) => void;
  onClose: () => void;
}

interface PositionedParcel {
  property: PropertyRecord;
  distanceMeters: number;
  bearingDeg: number;
  relativeDeg: number;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function computeHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeBearingDegrees(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function normalizeRelativeAngle(bearingDeg: number, headingDeg: number): number {
  let diff = bearingDeg - headingDeg;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return diff;
}

export const SpatialArHud: React.FC<SpatialArHudProps> = ({
  properties,
  userHomeState,
  onSaveToPipeline,
  onOpenDossier,
  onClose,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [xrSupported, setXrSupported] = useState(false);
  const [xrActive, setXrActive] = useState(false);
  const [modeLabel, setModeLabel] = useState('3D Spatial Radar');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [headingDeg, setHeadingDeg] = useState(0);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(() => {
    const first = properties[0];
    return first ? { lat: first.lat, lng: first.lng } : { lat: 39.9612, lng: -82.9988 };
  });
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(
    properties[0]?.id ?? null
  );
  const [audioNote, setAudioNote] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    const xrNav = (navigator as Navigator & {
      xr?: { isSessionSupported?: (mode: string) => Promise<boolean>; requestSession?: (mode: string, init?: Record<string, unknown>) => Promise<{ end: () => Promise<void> }> };
    }).xr;
    if (xrNav?.isSessionSupported) {
      xrNav
        .isSessionSupported('immersive-ar')
        .then((supported) => setXrSupported(Boolean(supported)))
        .catch(() => setXrSupported(false));
    }
  }, []);

  useEffect(() => {
    const handleOrientation = (evt: DeviceOrientationEvent) => {
      const webkitEvt = evt as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const compass =
        typeof webkitEvt.webkitCompassHeading === 'number'
          ? webkitEvt.webkitCompassHeading
          : typeof evt.alpha === 'number'
            ? (360 - evt.alpha) % 360
            : null;
      if (compass !== null && Number.isFinite(compass)) {
        setHeadingDeg(Math.round(compass));
      }
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, []);

  const nearbyParcels: PositionedParcel[] = useMemo(() => {
    return properties
      .slice(0, 40)
      .map((property) => {
        const distanceMeters = computeHaversineMeters(
          userCoords.lat,
          userCoords.lng,
          property.lat,
          property.lng
        );
        const bearingDeg = computeBearingDegrees(
          userCoords.lat,
          userCoords.lng,
          property.lat,
          property.lng
        );
        return {
          property,
          distanceMeters,
          bearingDeg,
          relativeDeg: normalizeRelativeAngle(bearingDeg, headingDeg),
        };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [properties, userCoords, headingDeg]);

  const activeParcel = useMemo(() => {
    if (!nearbyParcels.length) return null;
    if (selectedPropertyId) {
      const exact = nearbyParcels.find((p) => p.property.id === selectedPropertyId);
      if (exact) return exact;
    }
    return nearbyParcels[0];
  }, [nearbyParcels, selectedPropertyId]);

  const complianceNotice = useMemo(() => {
    const state = activeParcel?.property.state || userHomeState || 'OH';
    const rule = getComplianceRuleForState(state);
    return `${rule.stateCode} · Curfew ${rule.callingCurfewStart}–${rule.callingCurfewEnd} (${rule.timezone}) · ${
      rule.sundayCallsProhibited ? 'No Sunday calls' : 'Verify DNC before contact'
    }`;
  }, [activeParcel, userHomeState]);

  // Interactive Three.js 3D Spatial Radar Fallback
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050911');

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 200);
    camera.position.set(0, 14, 22);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
    } catch {
      container.innerHTML = '';
      return;
    }

    const grid = new THREE.GridHelper(32, 16, 0x4ecba8, 0x172a46);
    scene.add(grid);

    // Concentric range rings
    const ringMat = new THREE.LineBasicMaterial({ color: 0x1f4d43, transparent: true, opacity: 0.7 });
    [5, 10, 15].forEach((radius) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const theta = (i / 64) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, 0.05, Math.sin(theta) * radius));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      scene.add(new THREE.Line(geo, ringMat));
    });

    // Heading frustum cone
    const coneGeo = new THREE.ConeGeometry(4.5, 12, 3, 1, true);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x4ecba8,
      wireframe: true,
      transparent: true,
      opacity: 0.25,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(0, 0.5, -6);
    scene.add(cone);

    // Parcel beacon pillars
    const markerGroup = new THREE.Group();
    const maxDist = Math.max(1000, ...nearbyParcels.slice(0, 16).map((p) => p.distanceMeters));
    nearbyParcels.slice(0, 16).forEach((item) => {
      const scaledDist = Math.min(14, Math.max(2.2, (item.distanceMeters / maxDist) * 14));
      const rad = toRad(item.relativeDeg);
      const x = Math.sin(rad) * scaledDist;
      const z = -Math.cos(rad) * scaledDist;
      const isSelected = activeParcel?.property.id === item.property.id;
      const pillarH = isSelected ? 3.2 : 1.5;
      const pillarGeo = new THREE.BoxGeometry(isSelected ? 0.8 : 0.45, pillarH, isSelected ? 0.8 : 0.45);
      const pillarMat = new THREE.MeshBasicMaterial({
        color: isSelected ? 0x8df4d6 : 0x0b6b56,
        wireframe: !isSelected,
      });
      const mesh = new THREE.Mesh(pillarGeo, pillarMat);
      mesh.position.set(x, pillarH / 2, z);
      markerGroup.add(mesh);
    });
    scene.add(markerGroup);

    let rafId = 0;
    const animate = () => {
      markerGroup.rotation.y = Math.sin(Date.now() * 0.0005) * 0.03;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth || 640;
      const nextH = container.clientHeight || 360;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [nearbyParcels, activeParcel?.property.id]);

  const handleLockGps = () => {
    if (!navigator.geolocation) {
      setStatusMessage('GPS unavailable on this device. Using current map anchor.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStatusMessage(`GPS locked (±${Math.round(pos.coords.accuracy || 10)}m)`);
      },
      () => setStatusMessage('Location permission denied. Using active map anchor.'),
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleLaunchWebXr = async () => {
    const xrNav = (navigator as Navigator & {
      xr?: { requestSession?: (mode: string, init?: Record<string, unknown>) => Promise<{ end: () => Promise<void> }> };
    }).xr;
    if (!xrSupported || !xrNav?.requestSession) {
      setStatusMessage('WebXR headset AR unavailable in this browser — running 3D Spatial Radar fallback.');
      setModeLabel('3D Spatial Radar');
      return;
    }
    try {
      const session = await xrNav.requestSession('immersive-ar', {
        optionalFeatures: ['local-floor', 'hit-test', 'dom-overlay'],
      });
      setXrActive(true);
      setModeLabel('WebXR immersive-ar Active');
      setStatusMessage('WebXR session started.');
      await session.end();
      setXrActive(false);
    } catch {
      setStatusMessage('Could not start WebXR session — staying on 3D Spatial Radar fallback.');
    }
  };

  const handleToggleAudioNote = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatusMessage('Audio capture unavailable — type your field note below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setAudioNote((prev) => `${prev ? `${prev} ` : ''}[Voice field note recorded at ${stamp}]`);
        setStatusMessage('Voice field note attached.');
      };
      recorder.start();
      setIsRecording(true);
      setStatusMessage('Recording voice note...');
    } catch {
      setStatusMessage('Microphone permission denied — type your field note below.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Spatial AR Property Recognition HUD"
      data-testid="spatial-ar-hud"
    >
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-[#172A46] bg-[#050911] text-white shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#172A46] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio className="h-5 w-5 text-[#4ECBA8] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                Spatial AR Property HUD
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                {modeLabel} · Heading {headingDeg}° · {nearbyParcels.length} Indexed Parcels
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLockGps}
              data-agent-action="ar.lock_gps"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1F3657] px-3 text-xs font-semibold text-slate-200 hover:border-[#4ECBA8]"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[#4ECBA8]" />
              Lock GPS
            </button>
            <button
              type="button"
              onClick={() => void handleLaunchWebXr()}
              data-agent-action="ar.launch_webxr"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B6B56] px-3 text-xs font-semibold text-white hover:bg-[#0d8268]"
            >
              <Camera className="h-3.5 w-3.5" />
              {xrActive ? 'AR Active' : xrSupported ? 'Enter WebXR AR' : 'Spatial Radar'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Spatial AR HUD"
              data-agent-action="ar.close"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1F3657] text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-y-auto">
          <div className="lg:col-span-7 relative min-h-[300px] lg:min-h-[420px] bg-[#050911]">
            <div ref={mountRef} className="h-full w-full min-h-[300px]" aria-label="3D spatial radar canvas" />
            <div className="pointer-events-none absolute left-4 top-4 text-[11px] font-mono text-[#8DF4D6] bg-[#050911]/85 border border-[#172A46] px-3 py-1.5 rounded-lg">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" />
                {userCoords.lat.toFixed(4)}, {userCoords.lng.toFixed(4)} · {headingDeg}°
              </span>
            </div>
            <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3 bg-[#050911]/90 border border-[#172A46] px-3 py-2 rounded-lg">
              <label htmlFor="ar-heading-slider" className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                Compass
              </label>
              <input
                id="ar-heading-slider"
                type="range"
                min={0}
                max={359}
                value={headingDeg}
                onChange={(e) => setHeadingDeg(Number(e.target.value))}
                className="flex-1 accent-[#4ECBA8]"
              />
              <span className="font-mono text-[11px] text-[#8DF4D6] tabular-nums w-10 text-right">
                {headingDeg}°
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#172A46] p-5 space-y-4 flex flex-col justify-between bg-[#08101C]">
            <div className="space-y-4">
              {statusMessage && (
                <p className="text-xs font-medium text-[#8DF4D6]" role="status">
                  {statusMessage}
                </p>
              )}

              {activeParcel ? (
                <div className="space-y-3 border-b border-[#172A46] pb-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-[#4ECBA8]">
                        Bearing {Math.round(activeParcel.bearingDeg)}° · {(activeParcel.distanceMeters / 1609.34).toFixed(2)} mi
                      </p>
                      <h3 className="font-display text-base font-bold text-white">
                        {activeParcel.property.address}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {activeParcel.property.city}, {activeParcel.property.state} {activeParcel.property.zip}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                    <div>
                      <p className="text-slate-400">Est. AVM</p>
                      <p className="text-sm font-bold text-white">{formatCurrency(activeParcel.property.avmValue)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Est. Equity</p>
                      <p className="text-sm font-bold text-[#8DF4D6]">{Math.round(activeParcel.property.equityPct)}%</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Case Number</p>
                      <p className="text-white truncate">{activeParcel.property.probateCaseNumber || 'Pending'}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Status</p>
                      <p className="text-white capitalize">{activeParcel.property.status.replace(/_/g, ' ')}</p>
                    </div>
                  </div>

                  <p className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{complianceNotice}</span>
                  </p>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={audioNote}
                        onChange={(e) => setAudioNote(e.target.value)}
                        placeholder="Field note or voice note tag..."
                        className="flex-1 h-9 rounded-lg border border-[#1F3657] bg-[#050911] px-3 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleToggleAudioNote()}
                        aria-label={isRecording ? 'Stop audio note' : 'Record audio note'}
                        data-agent-action="ar.record_audio_note"
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${
                          isRecording
                            ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                            : 'border-[#1F3657] text-[#8DF4D6]'
                        }`}
                      >
                        {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveToPipeline(activeParcel.property, audioNote.trim() || undefined);
                          setStatusMessage(`Saved ${activeParcel.property.address} to Pipeline.`);
                        }}
                        data-agent-action="ar.save_to_pipeline"
                        className="flex-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#0B6B56] px-3 text-xs font-semibold text-white hover:bg-[#0d8268]"
                      >
                        <Briefcase className="h-3.5 w-3.5" />
                        Save to Pipeline
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDossier(activeParcel.property)}
                        data-agent-action="ar.open_dossier"
                        className="inline-flex h-10 items-center justify-center rounded-lg border border-[#1F3657] px-3 text-xs font-semibold text-slate-200 hover:border-[#4ECBA8]"
                      >
                        Open Dossier
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400">
                  No indexed probate parcels loaded in view. Search a county in Discover or add stops to your field route first.
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-[11px] font-mono text-slate-400">Nearby Indexed Parcels</p>
                <div className="max-h-40 overflow-y-auto divide-y divide-[#172A46]">
                  {nearbyParcels.slice(0, 8).map((item) => (
                    <button
                      key={item.property.id}
                      type="button"
                      onClick={() => setSelectedPropertyId(item.property.id)}
                      className={`w-full flex items-center justify-between gap-2 py-2 text-left text-xs transition-colors ${
                        activeParcel?.property.id === item.property.id
                          ? 'text-[#8DF4D6]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <span className="truncate">{item.property.address}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {(item.distanceMeters / 1609.34).toFixed(1)} mi
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <MicOff className="h-3 w-3" />
              Audio and camera streams remain local to your browser session.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
