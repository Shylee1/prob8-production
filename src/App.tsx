import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import { MotionConfig } from 'motion/react';
import {
  CheckCircle2,
  Compass,
  List,
  Lock,
  Map as MapIcon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { AuthAndProModal } from './components/AuthAndProModal';
import { AuthGateModal } from './components/AuthGateModal';
import { BuyBoxesView } from './components/BuyBoxesView';
import { DataDisclaimerModal } from './components/DataDisclaimerModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FieldRouteView } from './components/FieldRouteView';
import { ForcePasswordModal } from './components/ForcePasswordModal';
import { StateOnboardingModal } from './components/StateOnboardingModal';
import { NationalSearchMap } from './components/NationalSearchMap';
import { PeopleCRMView } from './components/PeopleCRMView';
import { PipelineView } from './components/PipelineView';
import { PortfolioView } from './components/PortfolioView';
import { PropertyCard } from './components/PropertyCard';
import { QuickJumpPalette } from './components/QuickJumpPalette';
import { SharedDealView } from './components/SharedDealView';
import { StandaloneAffiliateShell } from './components/StandaloneAffiliateShell';
import { TopBar, type AppView } from './components/TopBar';
import { fetchNotificationsSince, markNotificationsRead } from './services/notificationsClient';
import { getUsStateOption, isValidUsStateCode } from './utils/usStates';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useAppVersion } from './hooks/useAppVersion';
import { useSavedPropertySync, type DealDeltaResult } from './hooks/useSavedPropertySync';
import { registerAgentBridge } from './utils/agentBridge';
import {
  apiFetch,
  buildPartnerHandle,
  clearClientSessionMemory,
  createCleanEmptyWorkspace,
  fetchCurrentAuthStatus,
  getSeededUsers,
  hydratePlatformBootstrap,
  isFounderAdminEmail,
  loadAffiliates,
  loadCustomIntegrations,
  loadIntegrationRequests,
  loadLedgerTransactions,
  loadPartnerPortfolios,
  loadPaymentSettings,
  loadPromoCodes,
  loadStagedAffiliateBatches,
  loadSupportTickets,
  loadUserWorkspace,
  refreshBackendSession,
  saveAffiliates,
  saveCustomIntegrations,
  saveIntegrationRequests,
  saveLedgerTransactions,
  savePartnerPortfolios,
  savePaymentSettings,
  savePromoCodes,
  saveRegisteredUsers,
  saveStagedAffiliateBatches,
  saveSupportTickets,
  saveUserWorkspace,
  setClientSessionToken,
  updateUserTierRemote,
  uploadDocumentToStorage,
  upsertBuyBoxRemote,
  upsertPersonRemote,
  upsertPipelineDealRemote,
  upsertPortfolioAssetRemote,
  updateDealStageRemote,
  type WorkspaceSnapshot,
} from './services/dataService';
import {
  reconcileDevicePipelineSync,
  savePropertiesToDeviceVault,
} from './utils/offlinePropertyCache';
import type {
  AffiliatePayoutRecord,
  AffiliateReferral,
  BuyBox,
  CustomIntegration,
  DealPartnerShare,
  DocumentRecord,
  EmailEntry,
  EngagementChannel,
  EngagementRecord,
  FieldRouteStop,
  IntegrationRequest,
  LedgerTransaction,
  PartnerPortfolio,
  PaymentProcessorConfig,
  PersonRecord,
  PersonRole,
  PhoneEntry,
  PipelineDeal,
  PipelineStage,
  PortfolioAsset,
  PromoCode,
  PropertyRecord,
  RegisteredUserRecord,
  StagedAffiliateBatch,
  SubscriptionTier,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  UserNotificationRecord,
} from './types';
import {
  computeMotivationScoresBatchRemote,
  filterByBuyBoxRemote,
} from './services/engineClient';
import type { MotivationScoreBreakdown } from './utils/motivationScore';
import {
  AFFILIATE_LIFETIME_FLAT_USD,
  AFFILIATE_PRO_RECURRING_PCT,
  PRO_MONTHLY_USD,
  calculateCheckoutTotals,
  extractReferralParams,
  validatePromoCode,
} from './utils/paymentAdapter';
import { applyFreemiumResultGating } from './utils/resultGating';
import { sanitizeEmail, sanitizeText } from './utils/sanitizer';
import { applyLocalTransactionRefund } from './utils/supportAndRefunds';
import {
  computeTierAvailabilityCounts,
  filterPropertiesByViewport,
  type MapViewportBounds,
} from './utils/viewportFilter';
const AffiliatePortalView = lazy(() =>
  import('./components/AffiliatePortalView').then((m) => ({ default: m.AffiliatePortalView }))
);
const DocumentationView = lazy(() =>
  import('./components/DocumentationView').then((m) => ({ default: m.DocumentationView }))
);
const LegalDisclosuresView = lazy(() =>
  import('./components/LegalDisclosuresView').then((m) => ({ default: m.LegalDisclosuresView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const SupportContactPanel = lazy(() =>
  import('./components/SupportContactPanel').then((m) => ({ default: m.SupportContactPanel }))
);
const PropertyDossierModal = lazy(() =>
  import('./components/PropertyDossierModal').then((m) => ({ default: m.PropertyDossierModal }))
);
const MarketResearchView = lazy(() =>
  import('./components/MarketResearchView').then((m) => ({ default: m.MarketResearchView }))
);
const PartnerPortfoliosView = lazy(() =>
  import('./components/PartnerPortfoliosView').then((m) => ({ default: m.PartnerPortfoliosView }))
);
const IntegrationsView = lazy(() =>
  import('./components/IntegrationsView').then((m) => ({ default: m.IntegrationsView }))
);

const THEME_STORAGE_KEY = 'prob8_theme';

function ViewLoadingFallback() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-10">
      <div className="h-44 animate-pulse rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-6" />
    </div>
  );
}

let fallbackIdCounter = 0;

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${(++fallbackIdCounter).toString(36)}`;
}

function getInitialDarkTheme(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  } catch {
    return true;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkTheme);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Referral ?ref=CODE tracking
  const referredByCode = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const { refCode } = extractReferralParams(window.location.search);
    return refCode;
  }, []);

  // Registered users, Promo codes, Affiliates, Payment Settings, Ledger & Custom Integrations
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserRecord[]>(() =>
    getSeededUsers()
  );
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(() => loadPromoCodes());
  const [affiliates, setAffiliates] = useState<AffiliateReferral[]>(() => loadAffiliates());
  const [customIntegrations, setCustomIntegrations] = useState<CustomIntegration[]>(() =>
    loadCustomIntegrations()
  );
  const [paymentSettings, setPaymentSettings] = useState<PaymentProcessorConfig>(() =>
    loadPaymentSettings()
  );
  const [ledgerTransactions, setLedgerTransactions] = useState<LedgerTransaction[]>(() =>
    loadLedgerTransactions()
  );
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() =>
    loadSupportTickets()
  );
  const [partnerPortfolios, setPartnerPortfolios] = useState<PartnerPortfolio[]>(() =>
    loadPartnerPortfolios()
  );
  const [integrationRequests, setIntegrationRequests] = useState<IntegrationRequest[]>(() =>
    loadIntegrationRequests()
  );
  const [stagedBatches, setStagedBatches] = useState<StagedAffiliateBatch[]>(() =>
    loadStagedAffiliateBatches()
  );
  const [showPublicAffiliatePortal, setShowPublicAffiliatePortal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('portal') === 'affiliate';
  });
  const initialAuthMode: 'signin' | 'signup' =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('auth') === 'signup'
      ? 'signup'
      : 'signin';

  // Track referral click once
  useEffect(() => {
    if (!referredByCode) return;
    setAffiliates((prev) => {
      const next = prev.map((a) =>
        a.referralCode === referredByCode ? { ...a, clicks: a.clicks + 1 } : a
      );
      saveAffiliates(next);
      return next;
    });
  }, [referredByCode]);

  // Active signed-in user verified cleanly by backend HttpOnly session / refresh rotation
  const [activeUser, setActiveUser] = useState<RegisteredUserRecord | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const { currentVersion, updateAvailable, applyUpdate, dismissUpdate } = useAppVersion();

  // Per-user Workspace Snapshot
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    const verifyInitialSession = async () => {
      try {
        let status = await fetchCurrentAuthStatus();
        if (!status.authenticated) {
          const refreshed = await refreshBackendSession();
          if (refreshed) {
            status = await fetchCurrentAuthStatus();
          }
        }
        if (!active) return;
        if (status.authenticated && status.user && status.user.status !== 'suspended') {
          setClientSessionToken(null, status.user.email);
          setActiveUser(status.user);
          setWorkspace(loadUserWorkspace(status.user, referredByCode));
        } else {
          clearClientSessionMemory();
          setActiveUser(null);
          setWorkspace(null);
        }
      } finally {
        if (active) setIsCheckingAuth(false);
      }
    };
    void verifyInitialSession();
    return () => {
      active = false;
    };
  }, [referredByCode]);

  // Hydrate all platform tables & workspace from PostgreSQL / durable server repository on account change
  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    void hydratePlatformBootstrap(activeUser.email).then((boot) => {
      if (!active || !boot) return;
      if (boot.users.length > 0) setRegisteredUsers(boot.users);
      setPromoCodes(boot.promoCodes);
      setAffiliates(boot.affiliates);
      setCustomIntegrations(boot.customIntegrations);
      setPaymentSettings(boot.paymentSettings);
      setLedgerTransactions(boot.ledgerTransactions);
      setStagedBatches(boot.stagedBatches);
      setPartnerPortfolios(boot.partnerPortfolios);
      setIntegrationRequests(boot.integrationRequests);
      setSupportTickets(boot.supportTickets);
      if (boot.workspace) {
        setWorkspace((curr) => ({
          ...(curr || loadUserWorkspace(activeUser, referredByCode)),
          ...boot.workspace!,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, [activeUser?.email, referredByCode]);

  // Persist workspace changes directly to server store + Supabase
  useEffect(() => {
    if (activeUser && workspace) {
      saveUserWorkspace(activeUser.email, workspace);
    }
  }, [activeUser, workspace]);

  // Navigation & Modal states
  const [activeView, setActiveView] = useState<AppView>('discover');

  // Scoped client AI-Agent bridge (§11.3)
  useEffect(() => {
    if (!activeUser) return;
    return registerAgentBridge({
      version: currentVersion || '1.0.0',
      getCurrentView: () => activeView,
      navigate: (view) => setActiveView(view),
    });
  }, [activeUser, activeView, currentVersion]);
  const [mobileDiscoverPane, setMobileDiscoverPane] = useState<'list' | 'map'>('list');
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [dossierPropertyId, setDossierPropertyId] = useState<string | null>(null);
  const [dossierHighlightField, setDossierHighlightField] = useState<string | undefined>(undefined);
  const [disclaimerProperty, setDisclaimerProperty] = useState<PropertyRecord | null>(null);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [notifications, setNotifications] = useState<UserNotificationRecord[]>([]);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('prob8_onboarding_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const lenisRef = useRef<Lenis | null>(null);
  const [marketResearchPropertyId, setMarketResearchPropertyId] = useState<string | null>(null);
  const [reenteredAlertDeal, setReenteredAlertDeal] = useState<PipelineDeal | null>(null);
  const [focusedPersonId, setFocusedPersonId] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [lastSearchQuery, setLastSearchQuery] = useState<{ query?: string; lat?: number; lng?: number; label?: string }>({});

  // §7.2 Isolated standalone Affiliate Partner Portal route (/affiliate, /partners, ?portal=affiliate)
  const isAffiliatePortalRoute = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname;
    const q = new URLSearchParams(window.location.search).get('portal');
    return p === '/affiliate' || p.startsWith('/affiliate/') || p === '/partners' || p.startsWith('/partners/') || q === 'affiliate';
  }, []);

  // §6.4 Standalone read-only single-deal share link (/shared/deal/:token)
  const sharedDealToken = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const match = window.location.pathname.match(/^\/shared\/deal\/([^/]+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  }, []);

  // §6.1 Lenis smooth inertia scrolling (yields cleanly inside Leaflet maps)
  useEffect(() => {
    if (typeof window === 'undefined' || sharedDealToken) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({
      duration: 0.9,
      smoothWheel: true,
      prevent: (node) => Boolean(node?.closest?.('.prob8-leaflet-container')),
    });
    lenisRef.current = lenis;
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);
    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [sharedDealToken]);

  // §6.1 Strict Scroll-to-Top & 1.0x viewport zoom normalization on every view change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo(0, 0);
    lenisRef.current?.scrollTo(0, { immediate: true });
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      vp.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=5.0');
    }
  }, [activeView]);

  // §6.5 Global Cmd+K / Ctrl+K Quick Jump shortcut
  useEffect(() => {
    if (!activeUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeUser]);

  // §6.3 Cursor-backed notification bell polling
  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetchNotificationsSince();
        if (active && res && Array.isArray(res.notifications)) {
          setNotifications(res.notifications);
        }
      } catch {
        // ignore transient polling failure
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeUser?.email]);

  // National Search State
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [viewportBounds, setViewportBounds] = useState<MapViewportBounds | null>(null);
  const [searchCenter, setSearchCenter] = useState<{
    lat: number;
    lng: number;
    city?: string;
    county?: string;
    state?: string;
    stateName?: string;
    zoomLevel?: number;
    boundingBox?: [number, number, number, number];
  }>({
    lat: 39.8283,
    lng: -98.5795,
  });
  const [activeMarketLabel, setActiveMarketLabel] = useState<string>('National US Coverage');
  const [isNationalBrowse, setIsNationalBrowse] = useState<boolean>(true);
  const [totalActiveInQuery, setTotalActiveInQuery] = useState<number>(0);
  const [totalNationwideActive, setTotalNationwideActive] = useState<number>(0);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [activeBuyBoxFilterId, setActiveBuyBoxFilterId] = useState<string>('');
  const [sortBy, setSortBy] = useState<'motivation' | 'equity' | 'newest' | 'lowest_ask'>('motivation');
  const [minEquityFilter, setMinEquityFilter] = useState<number>(0);
  const [distressFilter, setDistressFilter] = useState<'all' | 'tax_delinquent' | 'vacant' | 'pre_fc'>('all');

  // Hydrate workspace cleanly from server PostgreSQL bootstrap endpoint
  useEffect(() => {
    if (!activeUser) return;
    let cancelled = false;
    void hydratePlatformBootstrap(activeUser.email).then((boot) => {
      if (!cancelled && boot?.workspace) {
        setWorkspace(boot.workspace);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeUser?.email]);

  const runSearch = useCallback(
    async (params: { query?: string; lat?: number; lng?: number; label?: string; cursor?: number; append?: boolean }) => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const resp = await apiFetch('/api/probate/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: params.query,
            lat: params.lat,
            lng: params.lng,
            cursor: params.cursor ?? 0,
            limit: 250,
          }),
        });
        if (!resp.ok) {
          throw new Error(`Search returned HTTP ${resp.status}`);
        }
        const data = (await resp.json()) as {
          center: {
            city: string;
            state: string;
            stateName?: string;
            county: string;
            lat: number;
            lng: number;
            zoomLevel?: number;
            boundingBox?: [number, number, number, number];
          };
          isNationalBrowse: boolean;
          totalActiveInQuery?: number;
          totalNationwideActive?: number;
          syncSummary?: {
            lastSyncedAt: string;
            lastSlot: string;
            statesCovered: number;
            nextScheduledWindow: string;
          };
          properties: PropertyRecord[];
          nextCursor?: number | null;
        };
        setLastSearchQuery({ query: params.query, lat: params.lat, lng: params.lng, label: params.label });
        setNextCursor(data.nextCursor ?? null);
        setProperties((prev) =>
          params.append ? [...prev, ...(data.properties ?? [])] : data.properties ?? []
        );
        setSearchCenter({
          lat: data.center.lat,
          lng: data.center.lng,
          city: data.center.city,
          county: data.center.county,
          state: data.center.state,
          stateName: data.center.stateName,
          zoomLevel: data.center.zoomLevel,
          boundingBox: data.center.boundingBox,
        });
        setIsNationalBrowse(Boolean(data.isNationalBrowse));
        setTotalActiveInQuery(data.totalActiveInQuery ?? (data.properties?.length || 0));
        setTotalNationwideActive(data.totalNationwideActive ?? 0);
        if (data.isNationalBrowse) {
          setViewportBounds(null);
        }
        setActiveMarketLabel(
          data.isNationalBrowse
            ? 'National US Coverage'
            : params.label || `${data.center.county}, ${data.center.state}`
        );
      } catch (err) {
        setSearchError((err as Error).message || 'Unable to load probate parcels.');
      } finally {
        setIsSearching(false);
      }
    },
    []
  );

  // Load initial Discover search locked to user's Home State once authenticated (§3.1)
  useEffect(() => {
    if (!activeUser) return;
    const homeCode = activeUser.homeState?.trim().toUpperCase();
    if (homeCode && isValidUsStateCode(homeCode)) {
      const opt = getUsStateOption(homeCode);
      void runSearch({ query: opt.name, label: `${opt.name} (Home State)` });
    } else {
      void runSearch({});
    }
  }, [activeUser?.email, activeUser?.homeState, runSearch]);

  const handleAuthenticateSuccess = useCallback(
    (user: RegisteredUserRecord, updatedUsers?: RegisteredUserRecord[], sessionToken?: string) => {
      setClientSessionToken(sessionToken ?? null, user.email);
      if (updatedUsers) {
        setRegisteredUsers(updatedUsers);
        if (referredByCode) {
          setAffiliates((prev) =>
            prev.map((a) => (a.referralCode === referredByCode ? { ...a, signups: a.signups + 1 } : a))
          );
        }
      }
      setActiveUser(user);
      setWorkspace(loadUserWorkspace(user, referredByCode));
      setActiveView('discover');
    },
    [referredByCode]
  );

  const handlePasswordUpdated = useCallback(() => {
    if (!activeUser) return;
    const updatedUser: RegisteredUserRecord = {
      ...activeUser,
      forcePasswordChange: false,
    };
    setRegisteredUsers((prev) => prev.map((u) => (u.id === activeUser.id ? updatedUser : u)));
    setActiveUser(updatedUser);
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            profile: { ...prev.profile, forcePasswordChange: false },
          }
        : prev
    );
  }, [activeUser]);

  const handleSignOut = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    clearClientSessionMemory();
    setActiveUser(null);
    setWorkspace(null);
    setProperties([]);
    setDossierPropertyId(null);
  }, []);

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setSearchError('Geolocation is not supported by your browser.');
      return;
    }
    setIsSearching(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void runSearch({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Near Current GPS Location',
        });
      },
      () => {
        setIsSearching(false);
        setSearchError('Location access was denied. Enter any US City, County, State, or Zip above.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }, [runSearch]);

  // Known properties across Discover + Pipeline (must precede early auth gates cleanly via safe fallback)
  const knownProperties = useMemo(() => {
    const seen = new Set<string>();
    const combined: PropertyRecord[] = [
      ...properties,
      ...(workspace?.pipelineDeals.map((d) => d.property) ?? []),
    ];
    return combined.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [properties, workspace?.pipelineDeals]);

  const savedPropertyIds = useMemo(
    () => new Set(workspace?.pipelineDeals.map((d) => d.propertyId) ?? []),
    [workspace?.pipelineDeals]
  );

  const activeBuyBoxFilter = useMemo(
    () => workspace?.buyBoxes.find((b) => b.id === activeBuyBoxFilterId) ?? null,
    [workspace?.buyBoxes, activeBuyBoxFilterId]
  );

  // Server-computed motivation scores & buy-box matches (§2.5 BFF engine isolation)
  const [motivationScores, setMotivationScores] = useState<Record<string, MotivationScoreBreakdown>>({});
  const [activeBuyBoxMatchedIds, setActiveBuyBoxMatchedIds] = useState<Set<string> | null>(null);
  const [propertyMatchedBuyBoxes, setPropertyMatchedBuyBoxes] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!activeUser || properties.length === 0) {
      setMotivationScores({});
      return;
    }
    let cancelled = false;
    void computeMotivationScoresBatchRemote(properties)
      .then((scores) => {
        if (!cancelled) setMotivationScores(scores);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [activeUser, properties]);

  useEffect(() => {
    if (!activeUser || !activeBuyBoxFilter || properties.length === 0) {
      setActiveBuyBoxMatchedIds(null);
      return;
    }
    let cancelled = false;
    void filterByBuyBoxRemote(properties, activeBuyBoxFilter.filters)
      .then((ids) => {
        if (!cancelled) setActiveBuyBoxMatchedIds(new Set(ids));
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [activeUser, activeBuyBoxFilter, properties]);

  useEffect(() => {
    const buyBoxes = workspace?.buyBoxes ?? [];
    if (!activeUser || buyBoxes.length === 0 || properties.length === 0) {
      setPropertyMatchedBuyBoxes({});
      return;
    }
    let cancelled = false;
    void Promise.all(
      buyBoxes.map(async (box) => ({
        name: box.name,
        ids: await filterByBuyBoxRemote(properties, box.filters).catch(() => [] as string[]),
      }))
    ).then((results) => {
      if (cancelled) return;
      const map: Record<string, string[]> = {};
      for (const { name, ids } of results) {
        for (const id of ids) {
          if (!map[id]) map[id] = [];
          map[id].push(name);
        }
      }
      setPropertyMatchedBuyBoxes(map);
    });
    return () => {
      cancelled = true;
    };
  }, [activeUser, workspace?.buyBoxes, properties]);

  const filteredProperties = useMemo(() => {
    const filtered = properties.filter((p) => {
      if (minEquityFilter > 0 && p.equityPct < minEquityFilter) return false;
      if (distressFilter === 'tax_delinquent' && !p.taxDelinquent) return false;
      if (distressFilter === 'vacant' && !p.isVacant) return false;
      if (distressFilter === 'pre_fc' && !p.preForeclosureOverlap) return false;
      if (activeBuyBoxFilter && activeBuyBoxMatchedIds && !activeBuyBoxMatchedIds.has(p.id)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'equity') return b.equityPct - a.equityPct;
      if (sortBy === 'newest') return Date.parse(b.filingDate) - Date.parse(a.filingDate);
      if (sortBy === 'lowest_ask') return a.probatePrice - b.probatePrice;
      return (motivationScores[b.id]?.score ?? 0) - (motivationScores[a.id]?.score ?? 0);
    });
  }, [
    properties,
    minEquityFilter,
    distressFilter,
    activeBuyBoxFilter,
    activeBuyBoxMatchedIds,
    sortBy,
    motivationScores,
  ]);

  const viewportFilteredProperties = useMemo(
    () => filterPropertiesByViewport(filteredProperties, viewportBounds),
    [filteredProperties, viewportBounds]
  );

  const gatedResults = useMemo(() => {
    const tier: SubscriptionTier = workspace?.profile.subscriptionTier ?? 'free';
    return applyFreemiumResultGating(
      viewportFilteredProperties,
      tier,
      isNationalBrowse,
      totalActiveInQuery,
      totalNationwideActive
    );
  }, [
    viewportFilteredProperties,
    workspace?.profile.subscriptionTier,
    isNationalBrowse,
    totalActiveInQuery,
    totalNationwideActive,
  ]);

  const headerCounts = useMemo(
    () =>
      computeTierAvailabilityCounts(
        viewportFilteredProperties,
        totalNationwideActive,
        workspace?.profile.subscriptionTier ?? 'free'
      ),
    [viewportFilteredProperties, totalNationwideActive, workspace?.profile.subscriptionTier]
  );

  // Device property sync handler (uses unit-tested reconcileDevicePipelineSync & IndexedDB device vault)
  const handlePropertyDeltas = useCallback(
    (deltas: DealDeltaResult[]) => {
      if (deltas.length === 0) return;
      setWorkspace((prev) => {
        if (!prev) return prev;
        const reconciled = reconcileDevicePipelineSync(prev.pipelineDeals, deltas);
        if (reconciled.reenteredDeals.length > 0) {
          setReenteredAlertDeal(reconciled.reenteredDeals[0]);
        }
        if (reconciled.changedCount === 0) return prev;
        if (activeUser?.email) {
          void savePropertiesToDeviceVault(activeUser.email, reconciled.deals);
        }
        return { ...prev, pipelineDeals: reconciled.deals };
      });
    },
    [activeUser?.email]
  );

  useSavedPropertySync(
    activeUser?.email ?? null,
    workspace?.pipelineDeals ?? [],
    handlePropertyDeltas
  );

  // AI Agent & Automation Semantic Window Bridge
  useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as unknown as { __PROB8_AGENT_API__?: Record<string, unknown> }).__PROB8_AGENT_API__ = {
      version: '2026.4',
      totalUsCounties: 3143,
      getSummary: () => ({
        signedIn: Boolean(activeUser),
        activeView,
        totalNationwideActive: headerCounts.totalNationwide,
        availableToUser: headerCounts.availableToUser,
        visibleCount: gatedResults.unlocked.length,
        pipelineCount: workspace?.pipelineDeals.length ?? 0,
        partnerPortfoliosCount: partnerPortfolios.length,
      }),
      search: (q: string) => runSearch({ query: q, label: q }),
      openMarketResearch: (propertyId: string) => {
        setMarketResearchPropertyId(propertyId);
        setActiveView('market_research');
      },
      navigate: (view: AppView) => {
        if (view === 'admin') {
          window.location.assign('/internal-admin');
          return;
        }
        setActiveView(view);
      },
    };
  }, [
    activeUser,
    activeView,
    headerCounts,
    gatedResults.unlocked.length,
    workspace?.pipelineDeals.length,
    partnerPortfolios.length,
    runSearch,
  ]);

  const dossierProperty = useMemo(
    () => knownProperties.find((p) => p.id === dossierPropertyId) ?? null,
    [knownProperties, dossierPropertyId]
  );

  const marketResearchProperty = useMemo(
    () =>
      knownProperties.find((p) => p.id === marketResearchPropertyId) ??
      gatedResults.unlocked[0] ??
      knownProperties[0] ??
      null,
    [knownProperties, marketResearchPropertyId, gatedResults.unlocked]
  );

  // Admin Dashboard, Affiliate & Payment callbacks
  const handleChangeUserTier = useCallback(
    (userId: string, tier: SubscriptionTier) => {
      const targetUser = registeredUsers.find((u) => u.id === userId);
      setRegisteredUsers((prev) => {
        const next = prev.map((u) => (u.id === userId ? { ...u, subscriptionTier: tier } : u));
        saveRegisteredUsers(next);
        return next;
      });
      if (tier === 'vip_lifetime' && targetUser) {
        const grantTxn: LedgerTransaction = {
          id: createId('txn'),
          date: new Date().toISOString(),
          userId: targetUser.id,
          userEmail: targetUser.email,
          plan: 'Admin Free Lifetime Grant',
          processor: 'admin_grant',
          grossUsd: 0,
          feeUsd: 0,
          netUsd: 0,
          status: 'paid',
        };
        setLedgerTransactions((prev) => {
          const next = [grantTxn, ...prev];
          saveLedgerTransactions(next);
          return next;
        });
      }
      if (activeUser && activeUser.id === userId) {
        setActiveUser((u) => (u ? { ...u, subscriptionTier: tier } : u));
        setWorkspace((w) => (w ? { ...w, profile: { ...w.profile, subscriptionTier: tier } } : w));
      }
      void apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/tier`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier }),
      }).catch(() => updateUserTierRemote(userId, tier));
    },
    [activeUser, registeredUsers]
  );

  const handleTriggerPasswordReset = useCallback((userId: string) => {
    setRegisteredUsers((prev) => {
      const next = prev.map((u) =>
        u.id === userId && !isFounderAdminEmail(u.email)
          ? { ...u, forcePasswordChange: true }
          : u
      );
      saveRegisteredUsers(next);
      return next;
    });
  }, []);

  const handleCreatePromoCode = useCallback((promo: Omit<PromoCode, 'id' | 'timesUsed'>) => {
    setPromoCodes((prev) => {
      const next: PromoCode[] = [{ ...promo, id: createId('promo'), timesUsed: 0 }, ...prev];
      savePromoCodes(next);
      return next;
    });
  }, []);

  const handleTogglePromoActive = useCallback((promoId: string) => {
    setPromoCodes((prev) => {
      const next = prev.map((pc) => (pc.id === promoId ? { ...pc, isActive: !pc.isActive } : pc));
      savePromoCodes(next);
      return next;
    });
  }, []);

  const handleToggleUserStatus = useCallback(
    (userId: string) => {
      setRegisteredUsers((prev) => {
        const next = prev.map((u) => {
          if (u.id !== userId || isFounderAdminEmail(u.email)) return u;
          const nextStatus: 'active' | 'suspended' = u.status === 'suspended' ? 'active' : 'suspended';
          return { ...u, status: nextStatus };
        });
        saveRegisteredUsers(next);
        return next;
      });
    },
    []
  );

  const handleRegisterAffiliate = useCallback(
    (
      payload: Omit<
        AffiliateReferral,
        | 'id'
        | 'clicks'
        | 'signups'
        | 'activeProConversions'
        | 'lifetimeConversions'
        | 'commissionRatePct'
        | 'lifetimeFlatCommissionUsd'
        | 'commissionsOwedUsd'
        | 'monthlyPayoutUsd'
        | 'totalPaidUsd'
        | 'payoutHistory'
      >
    ) => {
      const created: AffiliateReferral = {
        ...payload,
        id: createId('aff'),
        clicks: 0,
        signups: 0,
        activeProConversions: 0,
        lifetimeConversions: 0,
        commissionRatePct: AFFILIATE_PRO_RECURRING_PCT,
        lifetimeFlatCommissionUsd: AFFILIATE_LIFETIME_FLAT_USD,
        commissionsOwedUsd: 0,
        monthlyPayoutUsd: 0,
        totalPaidUsd: 0,
        payoutHistory: [],
      };
      setAffiliates((prev) => {
        const next = [created, ...prev];
        saveAffiliates(next);
        return next;
      });
    },
    []
  );

  const handleMarkAffiliatePaid = useCallback((affiliateId: string) => {
    setAffiliates((prev) => {
      const next = prev.map((aff) => {
        if (aff.id !== affiliateId || aff.commissionsOwedUsd <= 0) return aff;
        const paidAmount = Number(aff.commissionsOwedUsd.toFixed(2));
        const payoutRecord: AffiliatePayoutRecord = {
          id: createId('pay'),
          paidAt: new Date().toISOString(),
          amountUsd: paidAmount,
          method: aff.payoutMethod,
          referenceNote: `Monthly Batch (${aff.referralCode})`,
        };
        return {
          ...aff,
          commissionsOwedUsd: 0,
          monthlyPayoutUsd: 0,
          totalPaidUsd: Number((aff.totalPaidUsd + paidAmount).toFixed(2)),
          payoutHistory: [payoutRecord, ...aff.payoutHistory],
        };
      });
      saveAffiliates(next);
      return next;
    });
  }, []);

  const handleAddCustomIntegration = useCallback((item: Omit<CustomIntegration, 'id'>) => {
    const created: CustomIntegration = { ...item, id: createId('int') };
    setCustomIntegrations((prev) => {
      const next = [created, ...prev];
      saveCustomIntegrations(next);
      return next;
    });
  }, []);

  const handleToggleCustomIntegration = useCallback((id: string) => {
    setCustomIntegrations((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item));
      saveCustomIntegrations(next);
      return next;
    });
  }, []);

  const handleUpdateCustomIntegrationStatus = useCallback((id: string, statusText: string) => {
    setCustomIntegrations((prev) => {
      const next = prev.map((item) =>
        item.id === id
          ? { ...item, lastStatus: statusText, lastTestedAt: new Date().toISOString() }
          : item
      );
      saveCustomIntegrations(next);
      return next;
    });
  }, []);

  const handleDeleteCustomIntegration = useCallback((id: string) => {
    setCustomIntegrations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveCustomIntegrations(next);
      return next;
    });
  }, []);

  const handleSavePaymentSettings = useCallback((cfg: PaymentProcessorConfig) => {
    setPaymentSettings(cfg);
    savePaymentSettings(cfg);
  }, []);

  const handleGenerateStagedAffiliateBatch = useCallback(() => {
    const eligible = affiliates.filter((a) => a.commissionsOwedUsd > 0);
    const items = eligible.map((a) => ({
      affiliateId: a.id,
      partnerName: a.partnerName,
      partnerEmail: a.partnerEmail,
      referralCode: a.referralCode,
      method: a.payoutMethod,
      payoutDestination: a.payoutDestination,
      taxFormReady: a.signedTaxForm,
      conversions: a.activeProConversions + a.lifetimeConversions,
      amountUsd: Number(a.commissionsOwedUsd.toFixed(2)),
    }));
    const batch: StagedAffiliateBatch = {
      id: createId('batch'),
      periodLabel: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      createdAt: new Date().toISOString(),
      status: 'awaiting_approval',
      totalUsd: Number(items.reduce((s, x) => s + x.amountUsd, 0).toFixed(2)),
      items,
    };
    setStagedBatches((prev) => {
      const next = [batch, ...prev];
      saveStagedAffiliateBatches(next);
      return next;
    });
  }, [affiliates]);

  const handleApproveStagedAffiliateBatch = useCallback((batchId: string) => {
    const target = stagedBatches.find((b) => b.id === batchId);
    if (!target || target.status === 'approved_disbursed') return;
    target.items.forEach((item) => handleMarkAffiliatePaid(item.affiliateId));
    setStagedBatches((prev) => {
      const next = prev.map((b) =>
        b.id === batchId
          ? { ...b, status: 'approved_disbursed' as const, approvedAt: new Date().toISOString() }
          : b
      );
      saveStagedAffiliateBatches(next);
      return next;
    });
  }, [stagedBatches, handleMarkAffiliatePaid]);

  const handleSubmitIntegrationRequest = useCallback(
    async (input: { toolName: string; category: string; useCase: string }) => {
      const created: IntegrationRequest = {
        id: createId('intreq'),
        toolName: sanitizeText(input.toolName, 80),
        category: sanitizeText(input.category, 60),
        useCase: sanitizeText(input.useCase, 400),
        requestedByEmail: sanitizeEmail(activeUser?.email || 'member@prob8.app'),
        votes: 1,
        status: 'submitted',
        createdAt: new Date().toISOString(),
      };
      setIntegrationRequests((prev) => {
        const next = [created, ...prev];
        saveIntegrationRequests(next);
        return next;
      });
      await apiFetch('/api/integrations/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(created),
      }).catch(() => null);
    },
    [activeUser?.email]
  );

  const handleUpvoteIntegrationRequest = useCallback((id: string) => {
    setIntegrationRequests((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, votes: r.votes + 1 } : r));
      saveIntegrationRequests(next);
      return next;
    });
    void apiFetch(`/api/integrations/requests/${encodeURIComponent(id)}/vote`, { method: 'POST' }).catch(
      () => null
    );
  }, []);

  const handleUpdateIntegrationRequestStatus = useCallback(
    (id: string, status: IntegrationRequest['status']) => {
      setIntegrationRequests((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, status } : r));
        saveIntegrationRequests(next);
        return next;
      });
      if (activeUser && isFounderAdminEmail(activeUser.email)) {
        void apiFetch(`/api/integrations/requests/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }).catch(() => null);
      }
    },
    [activeUser]
  );

  // Sync Support Tickets from server store cleanly when activeUser changes
  useEffect(() => {
    if (!activeUser) return;
    let active = true;
    const isAdminUser = isFounderAdminEmail(activeUser.email);
    const endpoint = isAdminUser
      ? '/api/admin/support/tickets'
      : `/api/support/my-tickets?email=${encodeURIComponent(activeUser.email)}`;

    apiFetch(endpoint)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tickets?: SupportTicket[] } | null) => {
        if (!active || !data?.tickets?.length) return;
        setSupportTickets((prev) => {
          const map = new Map<string, SupportTicket>();
          for (const item of prev) map.set(item.id, item);
          for (const remote of data.tickets!) map.set(remote.id, remote);
          const merged = Array.from(map.values()).sort(
            (a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)
          );
          saveSupportTickets(merged);
          return merged;
        });
      })
      .catch(() => null);

    return () => {
      active = false;
    };
  }, [activeUser?.email]);

  const handleSubmitSupportTicket = useCallback(
    async (input: {
      category: SupportTicketCategory;
      subject: string;
      message: string;
      relatedTransactionId?: string;
      relatedOrderId?: string;
      requestedRefundUsd?: number;
    }): Promise<{ ok: boolean; error?: string; ticket?: SupportTicket }> => {
      if (!activeUser || !workspace) {
        return { ok: false, error: 'Sign in required.' };
      }
      const id = createId('tkt');
      try {
        const resp = await apiFetch('/api/support/tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id,
            userId: activeUser.id,
            userEmail: activeUser.email,
            userName: workspace.profile.fullName,
            subscriptionTier: workspace.profile.subscriptionTier,
            ...input,
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          error?: string;
          ticket?: SupportTicket;
        };
        if (!resp.ok || !data.ok || !data.ticket) {
          return { ok: false, error: data.error || 'Could not submit request.' };
        }
        setSupportTickets((prev) => {
          const next = [data.ticket!, ...prev.filter((t) => t.id !== data.ticket!.id)];
          saveSupportTickets(next);
          return next;
        });
        return { ok: true, ticket: data.ticket };
      } catch {
        const now = new Date().toISOString();
        const fallbackTicket: SupportTicket = {
          id,
          userId: activeUser.id,
          userEmail: activeUser.email,
          userName: workspace.profile.fullName,
          subscriptionTier: workspace.profile.subscriptionTier,
          category: input.category,
          subject: input.subject,
          message: input.message,
          relatedTransactionId: input.relatedTransactionId,
          relatedOrderId: input.relatedOrderId,
          requestedRefundUsd: input.requestedRefundUsd,
          status: 'open',
          createdAt: now,
          updatedAt: now,
        };
        setSupportTickets((prev) => {
          const next = [fallbackTicket, ...prev];
          saveSupportTickets(next);
          return next;
        });
        return { ok: true, ticket: fallbackTicket };
      }
    },
    [activeUser, workspace]
  );

  const handleUpdateSupportTicket = useCallback(
    async (
      ticketId: string,
      patch: { status: SupportTicketStatus; adminResponse?: string }
    ): Promise<void> => {
      if (!activeUser || !isFounderAdminEmail(activeUser.email)) return;
      const now = new Date().toISOString();
      setSupportTickets((prev) => {
        const next = prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                status: patch.status,
                adminResponse:
                  patch.adminResponse !== undefined ? patch.adminResponse : t.adminResponse,
                updatedAt: now,
                resolvedAt:
                  patch.status === 'resolved' || patch.status === 'refunded'
                    ? t.resolvedAt || now
                    : t.resolvedAt,
              }
            : t
        );
        saveSupportTickets(next);
        return next;
      });
      await apiFetch(`/api/admin/support/tickets/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }).catch(() => null);
    },
    [activeUser]
  );

  const handleIssueRefund = useCallback(
    async (input: {
      transactionId?: string;
      externalOrderId?: string;
      ticketId?: string;
      userEmail?: string;
      amountUsd?: number;
      reason?: string;
      downgradeToFree?: boolean;
    }): Promise<{ ok: boolean; message: string }> => {
      if (!activeUser || !isFounderAdminEmail(activeUser.email)) {
        return { ok: false, message: 'Founder admin privileges required.' };
      }

      if (input.externalOrderId || input.ticketId) {
        const resp = await apiFetch('/api/admin/refunds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: input.externalOrderId,
            amountCents:
              input.amountUsd !== undefined && input.amountUsd > 0
                ? Math.round(input.amountUsd * 100)
                : undefined,
            ticketId: input.ticketId,
            reason: input.reason,
          }),
        });
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          remoteMessage?: string;
        } | null;

        if (!resp.ok || !data?.ok) {
          return {
            ok: false,
            message: data?.error || `Refund failed (HTTP ${resp.status}).`,
          };
        }
      }

      if (input.transactionId || input.externalOrderId) {
        setLedgerTransactions((prev) => {
          const reconciled = applyLocalTransactionRefund(prev, {
            transactionId: input.transactionId,
            externalOrderId: input.externalOrderId,
            amountUsd: input.amountUsd,
            reason: input.reason,
          });
          saveLedgerTransactions(reconciled.transactions);
          return reconciled.transactions;
        });
      }

      if (input.downgradeToFree && input.userEmail) {
        const normalizedEmail = input.userEmail.trim().toLowerCase();
        const target = registeredUsers.find(
          (u) => u.email.toLowerCase() === normalizedEmail && !isFounderAdminEmail(u.email)
        );
        if (target) {
          handleChangeUserTier(target.id, 'free');
        }
      }

      if (input.ticketId) {
        const now = new Date().toISOString();
        setSupportTickets((prev) => {
          const next = prev.map((t) =>
            t.id === input.ticketId
              ? {
                  ...t,
                  status: 'refunded' as const,
                  adminResponse:
                    input.reason?.trim() ||
                    t.adminResponse ||
                    'Refund approved and processed from Admin Command Center.',
                  updatedAt: now,
                  resolvedAt: now,
                }
              : t
          );
          saveSupportTickets(next);
          return next;
        });
      }

      return {
        ok: true,
        message: input.externalOrderId
          ? `Refund processed cleanly for Order #${input.externalOrderId}.`
          : 'Refund approved, ledger reconciled, and customer notified in-app.',
      };
    },
    [activeUser, registeredUsers, handleChangeUserTier]
  );

  // Signed-Out Experience: Architectural Blueprint Website -> Auth -> Public Affiliate Portal
  if (isAffiliatePortalRoute) {
    return <StandaloneAffiliateShell isDark={isDark} onToggleTheme={() => setIsDark((d) => !d)} />;
  }

  if (sharedDealToken) {
    return <SharedDealView token={sharedDealToken} />;
  }

  if (!activeUser || !workspace) {
    if (showPublicAffiliatePortal) {
      return (
        <div className="min-h-screen bg-[#FFFFFF] dark:bg-[#050911] text-[#08101C] dark:text-white">
          <ErrorBoundary fallbackTitle="Affiliate Portal Error">
            <Suspense fallback={<ViewLoadingFallback />}>
              <AffiliatePortalView
                affiliates={affiliates}
                onRegisterAffiliate={handleRegisterAffiliate}
                onBack={() => setShowPublicAffiliatePortal(false)}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      );
    }
    if (isCheckingAuth) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#FFFFFF] dark:bg-[#050911] text-[#08101C] dark:text-white gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#0B6B56] border-t-transparent" />
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">Verifying encrypted session...</p>
        </div>
      );
    }
    return (
      <AuthGateModal
        registeredUsers={registeredUsers}
        referredByCode={referredByCode}
        initialMode={initialAuthMode}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onOpenAffiliatePortal={() => setShowPublicAffiliatePortal(true)}
        onAuthenticateSuccess={handleAuthenticateSuccess}
      />
    );
  }

  // Non-dismissible Forced Password Update Modal on first Admin Sign-In
  if (workspace.profile.forcePasswordChange) {
    return (
      <ForcePasswordModal
        userEmail={workspace.profile.email}
        userId={workspace.profile.id}
        onPasswordUpdated={handlePasswordUpdated}
      />
    );
  }

  // Non-dismissible Home-State & Jurisdiction Compliance Onboarding Modal (§3.1)
  const needsStateOnboarding =
    !workspace.profile.homeState ||
    !isValidUsStateCode(workspace.profile.homeState) ||
    !workspace.profile.acceptedStateTermsAt;

  if (needsStateOnboarding) {
    const handleCompleteStateOnboarding = (selectedState: string) => {
      const cleanState = selectedState.trim().toUpperCase();
      const nowIso = new Date().toISOString();
      const stateOpt = getUsStateOption(cleanState);
      void apiFetch('/api/compliance/accept-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ homeState: cleanState }),
      }).catch(() => null);
      const updatedUser: RegisteredUserRecord = {
        ...activeUser,
        homeState: cleanState,
        acceptedStateTermsAt: nowIso,
      };
      setActiveUser(updatedUser);
      setRegisteredUsers((prev) => prev.map((u) => (u.id === activeUser.id ? updatedUser : u)));
      setWorkspace((prev) => {
        if (!prev) return prev;
        const hasBuyBoxes = prev.buyBoxes.length > 0;
        const defaultBox: BuyBox = {
          id: createId('bb'),
          userId: prev.profile.id,
          name: `${stateOpt.name} Probate Default`,
          isActive: true,
          alertPush: true,
          createdAt: nowIso,
          filters: {
            states: [cleanState],
            counties: [],
            cities: [],
            zips: [],
            propertyTypes: ['Single-Family'],
            minEquityPct: 35,
            taxDelinquentOnly: false,
            vacantOnly: false,
            preForeclosureOverlap: false,
          },
        };
        if (!hasBuyBoxes) {
          void upsertBuyBoxRemote(defaultBox);
        }
        return {
          ...prev,
          profile: {
            ...prev.profile,
            homeState: cleanState,
            acceptedStateTermsAt: nowIso,
            legalAcceptedVersionHash: 'prob8-legal-v2026.12',
          },
          buyBoxes: hasBuyBoxes ? prev.buyBoxes : [defaultBox],
        };
      });
      void runSearch({ query: stateOpt.name, label: `${stateOpt.name} (Home State)` });
    };

    return (
      <StateOnboardingModal
        userName={workspace.profile.fullName || workspace.profile.email}
        initialState={workspace.profile.homeState}
        onComplete={handleCompleteStateOnboarding}
      />
    );
  }

  const updateWorkspace = (updater: (prev: WorkspaceSnapshot) => WorkspaceSnapshot) => {
    setWorkspace((prev) => (prev ? updater(prev) : createCleanEmptyWorkspace(workspace.profile)));
  };

  const handleUpdateProfile = (patch: Partial<WorkspaceSnapshot['profile']>) => {
    const prevHomeState = workspace.profile.homeState;
    updateWorkspace((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
    if (patch.homeState && isValidUsStateCode(patch.homeState) && patch.homeState !== prevHomeState) {
      const cleanState = patch.homeState.trim().toUpperCase();
      const stateOpt = getUsStateOption(cleanState);
      void apiFetch('/api/compliance/accept-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ homeState: cleanState }),
      }).catch(() => null);
      setActiveUser((prev) => (prev ? { ...prev, homeState: cleanState } : prev));
      void runSearch({ query: stateOpt.name, label: `${stateOpt.name} (Home State)` });
    }
    if (patch.subscriptionTier) {
      setRegisteredUsers((prev) => {
        const next = prev.map((u) =>
          u.id === activeUser.id ? { ...u, subscriptionTier: patch.subscriptionTier! } : u
        );
        saveRegisteredUsers(next);
        return next;
      });
    }
  };

  const handleCheckoutPlan = (
    plan: 'pro' | 'vip_lifetime',
    isTrial?: boolean,
    promoCodeInput?: string,
    billingInterval: 'monthly' | 'annual' = 'monthly',
    redeemFreeMonth = false
  ) => {
    const processor = paymentSettings.activeProcessor;
    const promoCheck = promoCodeInput?.trim()
      ? validatePromoCode(promoCodeInput, promoCodes)
      : { ok: false, discountPct: 0, freeTrialDays: 0 };
    const appliedPromo = promoCheck.ok ? promoCheck.promo : undefined;
    const discountPct = appliedPromo ? promoCheck.discountPct : 0;
    const totals = calculateCheckoutTotals({ plan, processor, discountPct, isTrial });

    void apiFetch('/api/checkout/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        processor,
        plan,
        billingInterval,
        userEmail: activeUser.email,
        promoCode: appliedPromo?.code,
        redeemFreeMonth,
        affiliateCode: workspace.profile.referredBy,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok && data.user) {
          handleUpdateProfile({
            subscriptionTier: data.user.subscriptionTier,
            billingStatus: data.user.billingStatus,
            lockedPlanPrice: data.user.lockedPlanPrice,
            bankedFreeMonths: data.user.bankedFreeMonths,
            cohortTag: data.user.cohortTag,
          });
          if (appliedPromo) {
            setPromoCodes((prev) => {
              const next = prev.map((pc) =>
                pc.id === appliedPromo.id ? { ...pc, timesUsed: pc.timesUsed + 1 } : pc
              );
              savePromoCodes(next);
              return next;
            });
          }
          const txn: LedgerTransaction = {
            id: data.transactionId || createId('txn'),
            date: data.processedAt || new Date().toISOString(),
            userId: activeUser.id,
            userEmail: activeUser.email,
            plan:
              plan === 'vip_lifetime'
                ? 'Admin VIP Lifetime Comp ($0)'
                : `Prob8 Pro ($${data.lockedPlanPrice ?? 199}/mo)`,
            processor,
            promoCode: appliedPromo?.code,
            grossUsd: typeof data.grossUsd === 'number' ? data.grossUsd : totals.grossUsd,
            feeUsd: totals.feeUsd,
            netUsd: totals.netUsd,
            status: 'paid',
            affiliateCode: workspace.profile.referredBy,
            cohortTag: data.cohortTag,
          };
          setLedgerTransactions((prev) => {
            const next = [txn, ...prev];
            saveLedgerTransactions(next);
            return next;
          });
        }
      })
      .catch(() => null);
  };

  const handleNavigateView = (view: AppView) => {
    if (view === 'admin') {
      window.location.assign('/internal-admin');
      return;
    }
    setShowAccountModal(false);
    setDossierPropertyId(null);
    setActiveView(view);
  };

  // Pipeline handlers
  const handleSaveToPipeline = (
    property: PropertyRecord,
    stage: PipelineStage = 'New Probate Lead',
    underwritingPatch?: {
      arvEstimate?: number;
      rehabEstimate?: number;
      maoEstimate?: number;
      projectedCashFlow?: number;
      strategyLabel?: string;
      notes?: string;
    }
  ) => {
    updateWorkspace((prev) => {
      if (prev.pipelineDeals.some((d) => d.propertyId === property.id)) return prev;
      const now = new Date().toISOString();
      const newDeal: PipelineDeal = {
        id: createId('deal'),
        userId: prev.profile.id,
        propertyId: property.id,
        stage,
        arvEstimate: underwritingPatch?.arvEstimate ?? property.avmValue,
        rehabEstimate: underwritingPatch?.rehabEstimate,
        maoEstimate: underwritingPatch?.maoEstimate,
        projectedCashFlow: underwritingPatch?.projectedCashFlow,
        strategyLabel: underwritingPatch?.strategyLabel,
        notes: underwritingPatch?.notes ?? '',
        property,
        createdAt: now,
        updatedAt: now,
      };
      void upsertPipelineDealRemote(newDeal);
      return { ...prev, pipelineDeals: [newDeal, ...prev.pipelineDeals] };
    });
  };

  const handleUpdateDealStage = (dealId: string, stage: PipelineStage) => {
    updateWorkspace((prev) => ({
      ...prev,
      pipelineDeals: prev.pipelineDeals.map((d) =>
        d.id === dealId ? { ...d, stage, updatedAt: new Date().toISOString() } : d
      ),
    }));
    void updateDealStageRemote(dealId, stage);
  };

  const handleRemoveDeal = (dealId: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      pipelineDeals: prev.pipelineDeals.filter((d) => d.id !== dealId),
    }));
  };

  const handleArchiveDeal = (dealId: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      pipelineDeals: prev.pipelineDeals.map((d) =>
        d.id === dealId ? { ...d, isArchived: true, updatedAt: new Date().toISOString() } : d
      ),
    }));
  };

  const handleAddPartnerToDeal = async (
    dealId: string,
    rawHandle: string,
    role: DealPartnerShare['role']
  ): Promise<{ ok: boolean; message: string }> => {
    const cleaned = sanitizeText(rawHandle, 80).trim();
    if (!cleaned) {
      return { ok: false, message: 'Enter a partner @username or email address first.' };
    }
    const normalizedInput = cleaned.toLowerCase();
    const matchedUser = registeredUsers.find(
      (u) =>
        u.email.toLowerCase() === normalizedInput ||
        (u.partnerHandle || '').replace(/^@+/, '').toLowerCase() === normalizedInput.replace(/^@+/, '')
    );
    let resolvedHandle = (matchedUser?.partnerHandle || normalizedInput).replace(/^@+/, '');
    let resolvedName = matchedUser?.fullName || resolvedHandle;

    try {
      const resp = await apiFetch('/api/partners/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleaned }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { partner?: { handle?: string; fullName?: string } };
        if (data.partner?.handle) {
          resolvedHandle = data.partner.handle.replace(/^@+/, '');
        }
        if (data.partner?.fullName && !matchedUser) {
          resolvedName = sanitizeText(data.partner.fullName, 80) || resolvedName;
        }
      }
    } catch {
      // Fallback gracefully to local handle resolution when offline
    }

    const formattedHandle = `@${resolvedHandle}`;
    const existingDeal = workspace.pipelineDeals.find((d) => d.id === dealId);
    if (
      existingDeal?.partners?.some(
        (p) => p.handle.replace(/^@+/, '').toLowerCase() === resolvedHandle.toLowerCase()
      )
    ) {
      return { ok: false, message: `${formattedHandle} is already connected to this deal.` };
    }

    const newPartner: DealPartnerShare = {
      id: createId('prt'),
      handle: formattedHandle,
      fullName: resolvedName,
      role,
      addedAt: new Date().toISOString(),
    };
    updateWorkspace((prev) => ({
      ...prev,
      pipelineDeals: prev.pipelineDeals.map((d) => {
        if (d.id !== dealId) return d;
        const existing = d.partners ?? [];
        if (
          existing.some(
            (p) => p.handle.replace(/^@+/, '').toLowerCase() === resolvedHandle.toLowerCase()
          )
        ) {
          return d;
        }
        return {
          ...d,
          partners: [...existing, newPartner],
          lastPartnerUpdatedBy: prev.profile.partnerHandle || prev.profile.email,
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
    return { ok: true, message: `${formattedHandle} synced to deal in real time.` };
  };

  const handleAssignPartnerPortfolio = (dealId: string, portfolioId: string | undefined) => {
    updateWorkspace((prev) => ({
      ...prev,
      pipelineDeals: prev.pipelineDeals.map((d) =>
        d.id === dealId
          ? {
              ...d,
              partnerPortfolioId: portfolioId,
              lastPartnerUpdatedBy: prev.profile.partnerHandle || prev.profile.email,
              updatedAt: new Date().toISOString(),
            }
          : d
      ),
    }));
  };

  const handleCreatePartnerPortfolio = (input: {
    name: string;
    description: string;
    defaultEquitySplitPct: number;
    initialPartnerHandle?: string;
  }) => {
    const ownerHandle =
      workspace.profile.partnerHandle ||
      buildPartnerHandle(workspace.profile.fullName, workspace.profile.email, workspace.profile.id);
    const members: DealPartnerShare[] = [];
    if (input.initialPartnerHandle?.trim()) {
      const rawH = sanitizeText(input.initialPartnerHandle, 48).replace(/^@+/, '');
      if (rawH) {
        members.push({
          id: createId('pmem'),
          handle: `@${rawH.toLowerCase()}`,
          fullName: rawH,
          role: 'co_owner',
          addedAt: new Date().toISOString(),
        });
      }
    }
    const created: PartnerPortfolio = {
      id: createId('pport'),
      name: sanitizeText(input.name, 80),
      description: sanitizeText(input.description, 240),
      ownerHandle,
      members,
      defaultEquitySplitPct: Math.min(99, Math.max(1, Number(input.defaultEquitySplitPct) || 50)),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPartnerPortfolios((prev) => {
      const next = [created, ...prev];
      savePartnerPortfolios(next);
      return next;
    });
  };

  const handleAddPortfolioMember = async (
    portfolioId: string,
    rawHandle: string,
    role: DealPartnerShare['role']
  ): Promise<{ ok: boolean; message: string }> => {
    const cleaned = sanitizeText(rawHandle, 80).trim();
    if (!cleaned) {
      return { ok: false, message: 'Enter a partner @username or email address to invite.' };
    }
    const normalizedInput = cleaned.toLowerCase();
    const matchedUser = registeredUsers.find(
      (u) =>
        u.email.toLowerCase() === normalizedInput ||
        (u.partnerHandle || '').replace(/^@+/, '').toLowerCase() === normalizedInput.replace(/^@+/, '')
    );
    let resolvedHandle = (matchedUser?.partnerHandle || normalizedInput).replace(/^@+/, '');
    let resolvedName = matchedUser?.fullName || resolvedHandle;

    try {
      const resp = await apiFetch('/api/partners/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleaned }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { partner?: { handle?: string; fullName?: string } };
        if (data.partner?.handle) {
          resolvedHandle = data.partner.handle.replace(/^@+/, '');
        }
        if (data.partner?.fullName && !matchedUser) {
          resolvedName = sanitizeText(data.partner.fullName, 80) || resolvedName;
        }
      }
    } catch {
      // Fallback to local resolution
    }

    const targetPortfolio = partnerPortfolios.find((pf) => pf.id === portfolioId);
    if (
      targetPortfolio?.members.some(
        (m) => m.handle.replace(/^@+/, '').toLowerCase() === resolvedHandle.toLowerCase()
      )
    ) {
      return { ok: false, message: `@${resolvedHandle} is already in this Partner Portfolio.` };
    }

    const formattedHandle = `@${resolvedHandle}`;
    setPartnerPortfolios((prev) => {
      const next = prev.map((pf) => {
        if (pf.id !== portfolioId) return pf;
        if (
          pf.members.some(
            (m) => m.handle.replace(/^@+/, '').toLowerCase() === resolvedHandle.toLowerCase()
          )
        ) {
          return pf;
        }
        return {
          ...pf,
          members: [
            ...pf.members,
            {
              id: createId('pmem'),
              handle: formattedHandle,
              fullName: resolvedName,
              role,
              addedAt: new Date().toISOString(),
            },
          ],
          updatedAt: new Date().toISOString(),
        };
      });
      savePartnerPortfolios(next);
      return next;
    });
    return { ok: true, message: `Added ${formattedHandle} to Partner Portfolio.` };
  };

  const handlePromoteToPortfolio = (deal: PipelineDeal) => {
    const newAsset: PortfolioAsset = {
      id: createId('port'),
      userId: workspace.profile.id,
      propertyId: deal.propertyId,
      address: deal.property.address,
      city: deal.property.city,
      state: deal.property.state,
      zip: deal.property.zip,
      assetClass: deal.property.propertyType,
      acquisitionDate: new Date().toISOString().slice(0, 10),
      purchasePrice: deal.offerAmount ?? deal.maoEstimate ?? deal.property.probatePrice,
      currentValue: deal.arvEstimate ?? deal.property.avmValue,
      loanBalance: deal.property.mortgageBalance,
      monthlyRent: Math.round(deal.property.avmValue * 0.0075),
      monthlyExpenses: Math.round(deal.property.avmValue * 0.0042),
      occupancyPct: 100,
      notes: `Promoted from Pipeline (${deal.property.probateCaseNumber})`,
      createdAt: new Date().toISOString(),
    };
    updateWorkspace((prev) => ({
      ...prev,
      portfolioAssets: [newAsset, ...prev.portfolioAssets],
    }));
    void upsertPortfolioAssetRemote(newAsset);
    setActiveView('portfolio');
  };

  // Engagements
  const handleLogEngagement = (input: {
    propertyId?: string;
    personId?: string;
    channel: EngagementChannel;
    summary: string;
  }) => {
    const entry: EngagementRecord = {
      id: createId('eng'),
      userId: workspace.profile.id,
      propertyId: input.propertyId,
      personId: input.personId,
      channel: input.channel,
      direction: 'outbound',
      summary: input.summary,
      createdAt: new Date().toISOString(),
    };
    updateWorkspace((prev) => ({
      ...prev,
      engagements: [entry, ...prev.engagements],
    }));
  };

  // Bidirectional People CRM & Skip Trace
  const handleLinkPropertyPerson = (propertyId: string, personId: string, relationshipType: string) => {
    updateWorkspace((prev) => {
      if (prev.propertyPeople.some((l) => l.propertyId === propertyId && l.personId === personId)) {
        return prev;
      }
      return {
        ...prev,
        propertyPeople: [
          ...prev.propertyPeople,
          { id: createId('link'), userId: prev.profile.id, propertyId, personId, relationshipType },
        ],
      };
    });
  };

  const handleAddPerson = (input: {
    fullName: string;
    role: PersonRole;
    phone: string;
    email: string;
    mailingAddress: string;
    notes: string;
    linkedPropertyId?: string;
  }) => {
    const personId = createId('person');
    const newPerson: PersonRecord = {
      id: personId,
      userId: workspace.profile.id,
      fullName: input.fullName,
      role: input.role,
      phones: input.phone ? [{ number: input.phone, type: 'Mobile', verified: false }] : [],
      emails: input.email ? [{ address: input.email, verified: false }] : [],
      mailingAddress: input.mailingAddress,
      notes: input.notes,
      skipTraced: false,
      createdAt: new Date().toISOString(),
    };
    updateWorkspace((prev) => {
      const links = input.linkedPropertyId
        ? [
            ...prev.propertyPeople,
            {
              id: createId('link'),
              userId: prev.profile.id,
              propertyId: input.linkedPropertyId,
              personId,
              relationshipType: input.role,
            },
          ]
        : prev.propertyPeople;
      return {
        ...prev,
        people: [newPerson, ...prev.people],
        propertyPeople: links,
      };
    });
    void upsertPersonRemote(newPerson);
  };

  const handleSkipTraceProperty = async (property: PropertyRecord) => {
    const resp = await apiFetch('/api/skip-trace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: property.executorName,
        propertyId: property.id,
        mailingAddress: property.executorMailingAddress,
      }),
    });
    const data = (await resp.json()) as {
      phones: PhoneEntry[];
      emails: EmailEntry[];
      mailingAddress: string;
      publicLookupLinks?: Array<{ label: string; url: string }>;
    };

    const lookupNotes =
      data.publicLookupLinks && data.publicLookupLinks.length > 0
        ? `Public Records Search: ${data.publicLookupLinks.map((l) => `${l.label} (${l.url})`).join(' | ')}`
        : '';

    let targetPersonId = '';
    updateWorkspace((prev) => {
      const existing = prev.people.find(
        (p) => p.fullName.toLowerCase() === property.executorName.toLowerCase()
      );
      let nextPeople: PersonRecord[];
      if (existing) {
        targetPersonId = existing.id;
        const updated: PersonRecord = {
          ...existing,
          phones: data.phones.length > 0 ? data.phones : existing.phones,
          emails: data.emails.length > 0 ? data.emails : existing.emails,
          mailingAddress: data.mailingAddress || existing.mailingAddress,
          notes:
            lookupNotes && !existing.notes.includes('Public Records Search:')
              ? [existing.notes, lookupNotes].filter(Boolean).join('\n')
              : existing.notes,
          skipTraced: true,
        };
        void upsertPersonRemote(updated);
        nextPeople = prev.people.map((p) => (p.id === existing.id ? updated : p));
      } else {
        targetPersonId = createId('person');
        const created: PersonRecord = {
          id: targetPersonId,
          userId: prev.profile.id,
          fullName: property.executorName,
          role: 'Executor',
          phones: data.phones,
          emails: data.emails,
          mailingAddress: data.mailingAddress || property.executorMailingAddress,
          notes: [
            `Probate Case ${property.probateCaseNumber} (${property.county}, ${property.state})`,
            lookupNotes,
          ]
            .filter(Boolean)
            .join('\n'),
          skipTraced: true,
          createdAt: new Date().toISOString(),
        };
        void upsertPersonRemote(created);
        nextPeople = [created, ...prev.people];
      }

      const alreadyLinked = prev.propertyPeople.some(
        (l) => l.propertyId === property.id && l.personId === targetPersonId
      );
      const nextLinks = alreadyLinked
        ? prev.propertyPeople
        : [
            ...prev.propertyPeople,
            {
              id: createId('link'),
              userId: prev.profile.id,
              propertyId: property.id,
              personId: targetPersonId,
              relationshipType: 'Executor',
            },
          ];

      const eng: EngagementRecord = {
        id: createId('eng'),
        userId: prev.profile.id,
        propertyId: property.id,
        personId: targetPersonId,
        channel: 'skip_trace',
        direction: 'internal',
        summary:
          data.phones[0]?.number || data.emails[0]?.address
            ? `Skip traced ${property.executorName}: ${data.phones[0]?.number ?? ''} · ${data.emails[0]?.address ?? ''}`
            : `Public records directory links queued for ${property.executorName} (${property.county} Probate & Assessor)`,
        createdAt: new Date().toISOString(),
      };

      return {
        ...prev,
        people: nextPeople,
        propertyPeople: nextLinks,
        engagements: [eng, ...prev.engagements],
      };
    });
  };

  const handleSkipTracePerson = async (person: PersonRecord) => {
    const resp = await apiFetch('/api/skip-trace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: person.fullName,
        propertyId: person.id,
        mailingAddress: person.mailingAddress || 'US National Lookup',
      }),
    });
    const data = (await resp.json()) as {
      phones: PhoneEntry[];
      emails: EmailEntry[];
      mailingAddress: string;
      publicLookupLinks?: Array<{ label: string; url: string }>;
    };

    updateWorkspace((prev) => {
      const lookupNotes =
        data.publicLookupLinks && data.publicLookupLinks.length > 0
          ? `Public Records Search: ${data.publicLookupLinks.map((l) => `${l.label} (${l.url})`).join(' | ')}`
          : '';
      const nextPeople = prev.people.map((p) => {
        if (p.id !== person.id) return p;
        const updated: PersonRecord = {
          ...p,
          phones: data.phones.length > 0 ? data.phones : p.phones,
          emails: data.emails.length > 0 ? data.emails : p.emails,
          mailingAddress: data.mailingAddress || p.mailingAddress,
          notes: lookupNotes && !p.notes.includes('Public Records Search:') ? [p.notes, lookupNotes].filter(Boolean).join('\n') : p.notes,
          skipTraced: true,
        };
        void upsertPersonRemote(updated);
        return updated;
      });
      const eng: EngagementRecord = {
        id: createId('eng'),
        userId: prev.profile.id,
        personId: person.id,
        channel: 'skip_trace',
        direction: 'internal',
        summary:
          data.phones[0]?.number || data.emails[0]?.address
            ? `Skip traced CRM contact ${person.fullName}: ${data.phones[0]?.number ?? ''} · ${data.emails[0]?.address ?? ''}`
            : `Public records directory lookup queued for ${person.fullName}`,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        people: nextPeople,
        engagements: [eng, ...prev.engagements],
      };
    });
  };

  const handleSaveDocument = async (doc: {
    propertyId: string;
    docType: 'loi' | 'purchase_contract';
    title: string;
    content: string;
  }) => {
    const storagePath = await uploadDocumentToStorage(
      workspace.profile.id,
      doc.propertyId,
      doc.title,
      doc.content
    );
    const record: DocumentRecord = {
      id: createId('doc'),
      userId: workspace.profile.id,
      propertyId: doc.propertyId,
      docType: doc.docType,
      title: doc.title,
      storagePath,
      content: doc.content,
      createdAt: new Date().toISOString(),
    };
    updateWorkspace((prev) => ({
      ...prev,
      documents: [record, ...prev.documents],
    }));
  };

  // Buy-Box handlers
  const handleSaveBuyBox = (input: Omit<BuyBox, 'id' | 'userId' | 'createdAt'> & { id?: string }) => {
    updateWorkspace((prev) => {
      if (input.id) {
        return {
          ...prev,
          buyBoxes: prev.buyBoxes.map((b) => {
            if (b.id !== input.id) return b;
            const updated: BuyBox = { ...b, ...input, id: b.id };
            void upsertBuyBoxRemote(updated);
            return updated;
          }),
        };
      }
      const created: BuyBox = {
        id: createId('bb'),
        userId: prev.profile.id,
        name: input.name,
        isActive: input.isActive,
        filters: input.filters,
        alertPush: input.alertPush,
        createdAt: new Date().toISOString(),
      };
      void upsertBuyBoxRemote(created);
      return { ...prev, buyBoxes: [created, ...prev.buyBoxes] };
    });
  };

  const handleToggleBuyBoxActive = (id: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      buyBoxes: prev.buyBoxes.map((b) => {
        if (b.id !== id) return b;
        const updated = { ...b, isActive: !b.isActive };
        void upsertBuyBoxRemote(updated);
        return updated;
      }),
    }));
  };

  const handleToggleBuyBoxPush = (id: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      buyBoxes: prev.buyBoxes.map((b) => {
        if (b.id !== id) return b;
        const updated = { ...b, alertPush: !b.alertPush };
        void upsertBuyBoxRemote(updated);
        return updated;
      }),
    }));
  };

  const handleDeleteBuyBox = (id: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      buyBoxes: prev.buyBoxes.filter((b) => b.id !== id),
    }));
    setActiveBuyBoxFilterId((curr) => (curr === id ? '' : curr));
  };

  const handleApplyBuyBoxToSearch = (box: BuyBox) => {
    setActiveBuyBoxFilterId(box.id);
    setActiveView('discover');
    const marketQuery =
      box.filters.cities[0] ||
      box.filters.zips[0] ||
      box.filters.counties[0] ||
      box.filters.states[0] ||
      '';
    if (marketQuery) {
      void runSearch({ query: marketQuery, label: marketQuery });
    }
  };

  // Portfolio handlers
  const handleAddPortfolioAsset = (asset: Omit<PortfolioAsset, 'id' | 'userId' | 'createdAt'>) => {
    const newAsset: PortfolioAsset = {
      ...asset,
      id: createId('port'),
      userId: workspace.profile.id,
      createdAt: new Date().toISOString(),
    };
    updateWorkspace((prev) => ({
      ...prev,
      portfolioAssets: [newAsset, ...prev.portfolioAssets],
    }));
    void upsertPortfolioAssetRemote(newAsset);
  };

  const handleRemovePortfolioAsset = (id: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      portfolioAssets: prev.portfolioAssets.filter((a) => a.id !== id),
    }));
  };

  // Field Route handlers (Empty Initial State!)
  const handlePinCurrentGps = (input: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    address: string;
    city: string;
    state: string;
    conditionTag: FieldRouteStop['conditionTag'];
    notes: string;
  }) => {
    const stop: FieldRouteStop = {
      id: createId('stop'),
      address: input.address,
      city: input.city,
      state: input.state,
      lat: input.lat,
      lng: input.lng,
      visitedAt: new Date().toISOString(),
      gpsAccuracyMeters: input.accuracyMeters,
      conditionTag: input.conditionTag,
      notes: input.notes,
    };
    updateWorkspace((prev) => ({
      ...prev,
      fieldRouteStops: [stop, ...prev.fieldRouteStops],
    }));
  };

  const handleAddPropertyStop = (property: PropertyRecord, conditionTag: FieldRouteStop['conditionTag'] = 'Probate Lead') => {
    const stop: FieldRouteStop = {
      id: createId('stop'),
      property,
      address: property.address,
      city: property.city,
      state: property.state,
      lat: property.lat,
      lng: property.lng,
      visitedAt: new Date().toISOString(),
      conditionTag,
      notes: `Case ${property.probateCaseNumber} · ${property.executorName}`,
    };
    updateWorkspace((prev) => ({
      ...prev,
      fieldRouteStops: [stop, ...prev.fieldRouteStops],
    }));
  };

  const handleRemoveStop = (stopId: string) => {
    updateWorkspace((prev) => ({
      ...prev,
      fieldRouteStops: prev.fieldRouteStops.filter((s) => s.id !== stopId),
    }));
  };

  const handleReorderStops = (ordered: FieldRouteStop[]) => {
    updateWorkspace((prev) => ({
      ...prev,
      fieldRouteStops: ordered,
    }));
  };

  const handleQuickAddStopToPipeline = (stop: FieldRouteStop) => {
    if (stop.property) {
      handleSaveToPipeline(stop.property, 'New Probate Lead');
    } else {
      const syntheticProp: PropertyRecord = {
        id: createId('prop-gps'),
        apn: `GPS-${Date.now().toString().slice(-6)}`,
        address: stop.address,
        city: stop.city,
        state: stop.state,
        county: `${stop.city} County`,
        zip: '00000',
        lat: stop.lat,
        lng: stop.lng,
        status: 'active',
        propertyType: 'Single-Family',
        beds: 3,
        baths: 2,
        sqft: 1650,
        lotSqft: 6500,
        yearBuilt: 1965,
        probateCaseNumber: 'FIELD-LEAD',
        filingDate: stop.visitedAt.slice(0, 10),
        probatePrice: 225000,
        courtName: `${stop.city} Field Lead`,
        decedentName: 'Pending Owner Lookup',
        executorName: 'Pending Skip Trace',
        executorMailingAddress: `${stop.address}, ${stop.city}, ${stop.state}`,
        probateAttorney: 'Unassigned',
        assessorData: {
          assessedValue: 200000,
          landValue: 55000,
          improvementValue: 145000,
          annualTaxes: 3100,
          taxYear: 2026,
          lastSaleDate: stop.visitedAt.slice(0, 10),
          lastSalePrice: 0,
          zoning: 'R-1 Res',
          parcelClass: 'Single-Family',
          legalDescription: `GPS Pin (${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)})`,
          taxDelinquencyAmount: 0,
          taxHistory: [{ year: 2026, assessed: 200000, taxPaid: 3100 }],
        },
        zillowData: { sourceUrl: 'https://www.zillow.com', estimate: 275000, status: 'Driving Lead', photos: [] },
        redfinData: { sourceUrl: 'https://www.redfin.com', estimate: 272000, status: 'Driving Lead', photos: [] },
        avmValue: 275000,
        estimatedEquity: 275000,
        equityPct: 100,
        mortgageBalance: 0,
        taxDelinquent: false,
        isVacant: stop.conditionTag !== 'Follow-Up Needed',
        preForeclosureOverlap: false,
        comps: [],
        lastSyncedAt: new Date().toISOString(),
      };
      handleSaveToPipeline(syntheticProp, 'New Probate Lead');
    }
    setActiveView('pipeline');
  };

  const handleQuickAddStopToCrm = (stop: FieldRouteStop) => {
    handleAddPerson({
      fullName: stop.property ? stop.property.executorName : `Owner (${stop.address})`,
      role: stop.property ? 'Executor' : 'Heir',
      phone: '',
      email: '',
      mailingAddress: `${stop.address}, ${stop.city}, ${stop.state}`,
      notes: `Captured from Driving-for-Dollars pin (${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}) · ${stop.conditionTag}`,
      linkedPropertyId: stop.property?.id,
    });
    setActiveView('people');
  };

  const dossierLinkedPeople = dossierProperty
    ? workspace.propertyPeople
        .filter((l) => l.propertyId === dossierProperty.id)
        .map((l) => ({
          person: workspace.people.find((p) => p.id === l.personId),
          relationshipType: l.relationshipType,
        }))
        .filter((item): item is { person: PersonRecord; relationshipType: string } =>
          Boolean(item.person)
        )
    : [];

  const dossierDeal = dossierProperty
    ? workspace.pipelineDeals.find((d) => d.propertyId === dossierProperty.id)
    : undefined;

  const dossierEngagements = dossierProperty
    ? workspace.engagements.filter((e) => e.propertyId === dossierProperty.id)
    : [];

  const dossierDocuments = dossierProperty
    ? workspace.documents.filter((d) => d.propertyId === dossierProperty.id)
    : [];

  const liveCounterText = isNationalBrowse
    ? `${totalNationwideActive.toLocaleString()} Active Probate Parcels Nationwide`
    : `${totalActiveInQuery.toLocaleString()} Active Probate Parcels in ${activeMarketLabel}`;

  const isExclusiveAdmin =
    workspace.profile.isAdmin && isFounderAdminEmail(workspace.profile.email);

  const myPartnerHandle =
    workspace.profile.partnerHandle ||
    buildPartnerHandle(workspace.profile.fullName, workspace.profile.email, workspace.profile.id);

  const appShell = (
      <div
        className="min-h-screen flex flex-col bg-[#FFFFFF] dark:bg-[#050911] text-[#08101C] dark:text-white transition-colors"
        data-agent-platform="prob8"
        data-agent-counties="3143"
      >

        {/* Offline Indicator */}
        {!isOnline && (
          <div className="bg-slate-900 text-white px-4 py-2 text-xs flex items-center justify-center gap-2 z-50">
            <WifiOff className="h-3.5 w-3.5 text-amber-400" />
            <span>Offline mode active. Saved Pipeline, CRM, Portfolio, and Field Route data remain available.</span>
          </div>
        )}

        {/* Re-Entered Probate Notification Toast */}
        {reenteredAlertDeal && (
          <div
            role="alert"
            className="bg-emerald-600 text-white px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 z-50"
          >
            <span>
              RE-ENTERED PROBATE ALERT: {reenteredAlertDeal.property.address} ({reenteredAlertDeal.property.probateCaseNumber}) returned to active probate docket from your archived watchlist!
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveView('pipeline');
                  setReenteredAlertDeal(null);
                }}
                className="rounded-lg bg-white px-3 py-1 text-slate-900 font-bold hover:bg-emerald-50"
              >
                Inspect in Pipeline
              </button>
              <button
                type="button"
                onClick={() => setReenteredAlertDeal(null)}
                className="rounded-lg border border-white/40 px-2.5 py-1 text-white hover:bg-white/10"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <TopBar
          activeView={activeView}
          onNavigate={handleNavigateView}
          pipelineCount={workspace.pipelineDeals.filter((d) => !d.isArchived).length}
          partnerPortfolioCount={partnerPortfolios.length}
          peopleCount={workspace.people.length}
          portfolioCount={workspace.portfolioAssets.length}
          buyBoxCount={workspace.buyBoxes.filter((b) => b.isActive).length}
          totalNationwideCount={headerCounts.totalNationwide}
          availableToUserCount={headerCounts.availableToUser}
          openSupportCount={
            isExclusiveAdmin
              ? supportTickets.filter((t) => t.status === 'open' || t.status === 'in_review').length
              : 0
          }
          subscriptionTier={workspace.profile.subscriptionTier}
          isAdmin={isExclusiveAdmin}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenBillingOrAccount={() => setShowAccountModal(true)}
          userEmail={workspace.profile.email}
          notifications={notifications}
          onNotificationClick={(n) => {
            setNotifications((prev) => prev.map((it) => (it.id === n.id ? { ...it, isRead: true } : it)));
            void markNotificationsRead(n.id).catch(() => null);
            if (n.propertyId) {
              setDossierHighlightField(n.highlightField);
              setDossierPropertyId(n.propertyId);
            }
          }}
          onMarkAllNotificationsRead={() => {
            if (!notifications.some((n) => !n.isRead)) return;
            setNotifications((prev) => prev.map((it) => ({ ...it, isRead: true })));
            void markNotificationsRead().catch(() => null);
          }}
          onOpenQuickJump={() => setQuickJumpOpen(true)}
        />

        <main className="flex-1">
          {activeView === 'discover' && (
            <div className="mx-auto max-w-[1440px] px-4 md:px-6 py-4 md:py-5 space-y-4">
              {!onboardingDismissed && (workspace.buyBoxes.length === 0 || workspace.pipelineDeals.length === 0) && (
                <div className="rounded-2xl border border-[#0B6B56]/25 dark:border-[#4ECBA8]/30 bg-[#E8FAF4]/60 dark:bg-[#08101C] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <span className="font-bold text-[#08101C] dark:text-white">Quick Start:</span>
                    <span className="inline-flex items-center gap-1 text-[#0B6B56] dark:text-[#8DF4D6] font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      1. Home State ({workspace.profile.homeState})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleNavigateView('buyboxes')}
                      className={`inline-flex items-center gap-1 font-semibold hover:underline ${workspace.buyBoxes.length > 0 ? 'text-[#0B6B56] dark:text-[#8DF4D6]' : 'text-slate-700 dark:text-slate-300'}`}
                    >
                      {workspace.buyBoxes.length > 0 && <CheckCircle2 className="h-3.5 w-3.5" />}
                      2. Save a Buy-Box
                    </button>
                    <span className={`inline-flex items-center gap-1 font-semibold ${workspace.pipelineDeals.length > 0 ? 'text-[#0B6B56] dark:text-[#8DF4D6]' : 'text-slate-700 dark:text-slate-300'}`}>
                      {workspace.pipelineDeals.length > 0 && <CheckCircle2 className="h-3.5 w-3.5" />}
                      3. Save first Pipeline Deal
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss quick start checklist"
                    onClick={() => {
                      setOnboardingDismissed(true);
                      try {
                        window.localStorage.setItem('prob8_onboarding_dismissed', '1');
                      } catch {
                        // ignore
                      }
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-white/60 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {/* Clean Single Filter Bar (Redundant coverage text & duplicate tier banner removed — counts live cleanly in TopBar bubbles) */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <select
                    aria-label="Sort probate properties"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] px-2.5 text-xs font-semibold text-[#08101C] dark:text-slate-200"
                  >
                    <option value="motivation">Sort: Motivation Score</option>
                    <option value="equity">Sort: Highest Equity %</option>
                    <option value="newest">Sort: Newest Filing</option>
                    <option value="lowest_ask">Sort: Lowest Ask</option>
                  </select>

                  <select
                    aria-label="Filter by minimum equity"
                    value={minEquityFilter}
                    onChange={(e) => setMinEquityFilter(Number(e.target.value))}
                    className="h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] px-2.5 text-xs font-semibold text-[#08101C] dark:text-slate-200"
                  >
                    <option value={0}>Equity: Any</option>
                    <option value={30}>30%+ Equity</option>
                    <option value={50}>50%+ Equity</option>
                    <option value={65}>65%+ Equity</option>
                  </select>

                  <select
                    aria-label="Filter by distress flag"
                    value={distressFilter}
                    onChange={(e) => setDistressFilter(e.target.value as typeof distressFilter)}
                    className="h-9 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] px-2.5 text-xs font-semibold text-[#08101C] dark:text-slate-200"
                  >
                    <option value="all">Distress: All</option>
                    <option value="tax_delinquent">Tax Delinquent</option>
                    <option value="vacant">Vacant Estate</option>
                    <option value="pre_fc">Pre-Foreclosure Overlap</option>
                  </select>

                  {workspace.buyBoxes.length > 0 && (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <select
                        aria-label="Filter results by Buy-Box"
                        value={activeBuyBoxFilterId}
                        onChange={(e) => setActiveBuyBoxFilterId(e.target.value)}
                        className="h-9 min-w-0 max-w-[180px] rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] px-2.5 text-xs font-medium text-[#08101C] dark:text-slate-200 truncate"
                      >
                        <option value="">All Search Results</option>
                        {workspace.buyBoxes.map((b) => (
                          <option key={b.id} value={b.id}>Buy-Box: {b.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {(!isNationalBrowse || (viewportBounds && viewportBounds.zoom > 4.2)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewportBounds(null);
                        void runSearch({});
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0B6B56]/40 dark:border-[#4ECBA8]/40 bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 px-3 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:opacity-90"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset National US
                    </button>
                  )}

                  {/* Mobile List/Map View Switcher */}
                  <div className="inline-flex lg:hidden rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-1 shrink-0 ml-auto">
                    <button
                      type="button"
                      onClick={() => setMobileDiscoverPane('list')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        mobileDiscoverPane === 'list' ? 'bg-[#0B6B56] dark:bg-[#4ECBA8] text-[#FFFFFF] dark:text-[#050911]' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      List
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileDiscoverPane('map')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        mobileDiscoverPane === 'map' ? 'bg-[#0B6B56] dark:bg-[#4ECBA8] text-[#FFFFFF] dark:text-[#050911]' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      Map
                    </button>
                  </div>
                </div>
              </div>

              {searchError && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200">
                  {searchError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div
                  className={`${
                    mobileDiscoverPane === 'map' ? 'min-h-[540px] sm:min-h-[640px]' : ''
                  } lg:col-span-7 lg:order-2 lg:sticky lg:top-[72px] lg:h-[calc(100vh-118px)]`}
                >
                  <NationalSearchMap
                    properties={gatedResults.unlocked}
                    selectedProperty={dossierProperty}
                    center={searchCenter}
                    isNationalBrowse={isNationalBrowse}
                    onSelectProperty={(p) => setDossierPropertyId(p.id)}
                    onOpenMarketResearch={(p) => {
                      setMarketResearchPropertyId(p.id);
                      setActiveView('market_research');
                    }}
                    onSearchLocation={(query) => void runSearch({ query, label: query })}
                    onUseMyLocation={handleUseMyLocation}
                    onViewportChange={setViewportBounds}
                    isSearching={isSearching}
                    savedPropertyIds={savedPropertyIds}
                    hideMapOnMobile={mobileDiscoverPane === 'list'}
                  />
                </div>

                <div
                  className={`lg:col-span-5 lg:order-1 space-y-3 ${
                    mobileDiscoverPane === 'map' ? 'hidden lg:block' : 'block'
                  }`}
                >
                      {isSearching ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className="h-36 animate-pulse rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-4"
                        />
                      ))}
                    </div>
                  ) : gatedResults.unlocked.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-8 text-center">
                      <Compass className="mx-auto h-7 w-7 text-[#0B6B56] dark:text-[#8DF4D6]" />
                      <h2 className="mt-3 font-display text-base font-bold text-[#08101C] dark:text-white">
                        No Properties Found in This View
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Zoom out on the map, clear active filters, or search another US county, city, or state.
                      </p>
                      {(activeBuyBoxFilterId || !isNationalBrowse || viewportBounds) && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveBuyBoxFilterId('');
                            setViewportBounds(null);
                            void runSearch({});
                          }}
                          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] px-4 text-xs font-bold text-[#FFFFFF] dark:text-[#050911]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset Map &amp; Filters
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {gatedResults.unlocked.map((prop) => {
                        const matched = propertyMatchedBuyBoxes[prop.id] ?? [];
                        return (
                          <PropertyCard
                            key={prop.id}
                            property={prop}
                            isSelected={dossierProperty?.id === prop.id}
                            isSaved={savedPropertyIds.has(prop.id)}
                            matchedBuyBoxNames={matched}
                            motivation={motivationScores[prop.id]}
                            onOpenDossier={(p) => setDossierPropertyId(p.id)}
                            onOpenMarketResearch={(p) => {
                              setMarketResearchPropertyId(p.id);
                              setActiveView('market_research');
                            }}
                            onQuickSaveToPipeline={(p) => handleSaveToPipeline(p)}
                            onOpenDisclaimer={(p) => setDisclaimerProperty(p)}
                          />
                        );
                      })}

                      {nextCursor !== null && !gatedResults.isGated && (
                        <button
                          type="button"
                          disabled={isSearching}
                          onClick={() =>
                            void runSearch({
                              ...lastSearchQuery,
                              cursor: nextCursor,
                              append: true,
                            })
                          }
                          className="w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] text-xs font-semibold text-[#08101C] dark:text-white hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E]"
                        >
                          Load More Probate Parcels
                        </button>
                      )}

                      {/* Smart Pro Early Adopter Freemium Result Gating Banner */}
                      {gatedResults.isGated && (
                        <div
                          role="region"
                          aria-label="Prob8 Pro Lead Unlock Banner"
                          className="rounded-2xl border border-[#172A46] bg-[#08101C] p-5 text-white shadow-lg space-y-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4ECBA8]/15 text-[#8DF4D6]">
                              <Lock className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-display text-sm font-bold leading-snug">
                                {isNationalBrowse
                                  ? `Showing ${gatedResults.unlocked.length} preview parcels (${headerCounts.availableToUser.toLocaleString()} unlocked at ${gatedResults.perCountyLimit}/county)`
                                  : `Showing ${gatedResults.unlocked.length} of ${gatedResults.totalAvailable.toLocaleString()} Probate Properties (${gatedResults.perCountyLimit}/county cap)`}
                              </h3>
                              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                                <span className="font-mono font-bold text-[#8DF4D6]">
                                  {(isNationalBrowse
                                    ? Math.max(0, gatedResults.totalAvailable - headerCounts.availableToUser)
                                    : gatedResults.lockedCount
                                  ).toLocaleString()}{' '}
                                  additional leads locked in {activeMarketLabel}.
                                </span>{' '}
                                Upgrade to Prob8 Pro ($199/mo Early Adopter up to 1,000 paid members, then $299/mo) to unlock 100% of all 3,143 US counties on both Map &amp; List, unlimited underwriting briefs, and on-demand Skip Tracing.
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAccountModal(true)}
                              className="inline-flex flex-1 h-10 items-center justify-center gap-1.5 rounded-xl bg-[#4ECBA8] px-4 text-xs font-bold text-[#050911] hover:bg-[#8DF4D6] whitespace-nowrap"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Unlock All Counties — Prob8 Pro
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeView === 'buyboxes' && (
            <BuyBoxesView
              buyBoxes={workspace.buyBoxes}
              knownProperties={knownProperties}
              onSaveBuyBox={handleSaveBuyBox}
              onToggleActive={handleToggleBuyBoxActive}
              onToggleAlertPush={handleToggleBuyBoxPush}
              onDeleteBuyBox={handleDeleteBuyBox}
              onApplyBuyBoxToSearch={handleApplyBuyBoxToSearch}
            />
          )}

          {activeView === 'pipeline' && (
            <PipelineView
              deals={workspace.pipelineDeals}
              partnerPortfolios={partnerPortfolios}
              subscriptionTier={workspace.profile.subscriptionTier}
              onSelectProperty={(p) => setDossierPropertyId(p.id)}
              onOpenMarketResearch={(p) => {
                setMarketResearchPropertyId(p.id);
                setActiveView('market_research');
              }}
              onUpdateStage={handleUpdateDealStage}
              onArchiveDeal={handleArchiveDeal}
              onRemoveDeal={handleRemoveDeal}
              onPromoteToPortfolio={handlePromoteToPortfolio}
              onAddPartnerToDeal={handleAddPartnerToDeal}
              onAssignPartnerPortfolio={handleAssignPartnerPortfolio}
              onGoToDiscover={() => setActiveView('discover')}
              onOpenUpgradeModal={() => setShowAccountModal(true)}
            />
          )}

          {activeView === 'partner_portfolios' && (
            <ErrorBoundary fallbackTitle="Partner Portfolios Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <PartnerPortfoliosView
                  myHandle={myPartnerHandle}
                  portfolios={partnerPortfolios}
                  deals={workspace.pipelineDeals}
                  onCreatePortfolio={handleCreatePartnerPortfolio}
                  onAddPortfolioMember={handleAddPortfolioMember}
                  onUpdateDealStage={handleUpdateDealStage}
                  onArchiveDeal={handleArchiveDeal}
                  onRemoveDeal={handleRemoveDeal}
                  onSelectProperty={(p) => setDossierPropertyId(p.id)}
                  onOpenMarketResearch={(p) => {
                    setMarketResearchPropertyId(p.id);
                    setActiveView('market_research');
                  }}
                  onGoToPipeline={() => setActiveView('pipeline')}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'market_research' && marketResearchProperty && (
            <ErrorBoundary fallbackTitle="Market Research Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <MarketResearchView
                  property={marketResearchProperty}
                  isSaved={savedPropertyIds.has(marketResearchProperty.id)}
                  onBack={() => setActiveView('discover')}
                  onOpenDossier={(p) => setDossierPropertyId(p.id)}
                  onSaveToPipeline={(p) => handleSaveToPipeline(p)}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'integrations' && (
            <ErrorBoundary fallbackTitle="Integrations Hub Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <IntegrationsView
                  profile={workspace.profile}
                  integrationRequests={integrationRequests}
                  onUpdateProfile={handleUpdateProfile}
                  onSubmitIntegrationRequest={handleSubmitIntegrationRequest}
                  onUpvoteIntegrationRequest={handleUpvoteIntegrationRequest}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'people' && (
            <PeopleCRMView
              key={focusedPersonId ?? 'crm-default'}
              people={workspace.people}
              propertyPeople={workspace.propertyPeople}
              knownProperties={knownProperties}
              engagements={workspace.engagements}
              subscriptionTier={workspace.profile.subscriptionTier}
              onAddPerson={handleAddPerson}
              onLinkProperty={handleLinkPropertyPerson}
              onSkipTracePerson={handleSkipTracePerson}
              onOpenPropertyDossier={(p) => setDossierPropertyId(p.id)}
              onOpenUpgradeModal={() => setShowAccountModal(true)}
              initialSelectedPersonId={focusedPersonId}
            />
          )}

          {activeView === 'portfolio' && (
            <PortfolioView
              assets={workspace.portfolioAssets}
              onAddAsset={handleAddPortfolioAsset}
              onRemoveAsset={handleRemovePortfolioAsset}
            />
          )}

          {activeView === 'route' && (
            <FieldRouteView
              stops={workspace.fieldRouteStops}
              pipelineDeals={workspace.pipelineDeals}
              searchedProperties={properties}
              userHomeState={workspace.profile.homeState}
              onSavePropertyToPipeline={(property, note) =>
                handleSaveToPipeline(property, 'New Probate Lead', note ? { notes: note } : undefined)
              }
              onPinCurrentGps={handlePinCurrentGps}
              onAddPropertyStop={handleAddPropertyStop}
              onRemoveStop={handleRemoveStop}
              onReorderStops={handleReorderStops}
              onQuickAddToPipeline={handleQuickAddStopToPipeline}
              onQuickAddToCrm={handleQuickAddStopToCrm}
              onOpenDossier={(p) => setDossierPropertyId(p.id)}
              onGoToDiscover={() => setActiveView('discover')}
            />
          )}

          {activeView === 'docs' && (
            <ErrorBoundary fallbackTitle="Documentation View Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <DocumentationView onOpenSupport={() => handleNavigateView('support')} />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'support' && (
            <ErrorBoundary fallbackTitle="Support Desk Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <SupportContactPanel
                  userProfile={workspace.profile}
                  userTransactions={ledgerTransactions.filter(
                    (t) => t.userEmail.toLowerCase() === workspace.profile.email.toLowerCase()
                  )}
                  tickets={supportTickets.filter(
                    (t) => t.userEmail.toLowerCase() === workspace.profile.email.toLowerCase()
                  )}
                  onSubmitTicket={handleSubmitSupportTicket}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'affiliate' && (
            <ErrorBoundary fallbackTitle="Affiliate Portal Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <AffiliatePortalView
                  currentUserEmail={workspace.profile.email}
                  currentUserName={workspace.profile.fullName}
                  affiliates={affiliates}
                  onRegisterAffiliate={handleRegisterAffiliate}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'settings' && (
            <ErrorBoundary fallbackTitle="Settings View Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <SettingsView
                  profile={workspace.profile}
                  isDark={isDark}
                  activeProcessor={paymentSettings.activeProcessor}
                  promoCodes={promoCodes}
                  onToggleTheme={() => setIsDark((d) => !d)}
                  onUpdateProfile={handleUpdateProfile}
                  onCheckoutPlan={handleCheckoutPlan}
                  onOpenAffiliatePortal={() => handleNavigateView('affiliate')}
                  onOpenSupport={() => handleNavigateView('support')}
                  onOpenLegal={() => handleNavigateView('legal')}
                  onSignOut={() => void handleSignOut()}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeView === 'admin' && isExclusiveAdmin && (
            <div className="mx-auto max-w-lg px-6 py-16 text-center space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Opening Isolated Admin Command Center...
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                The Admin Console runs on a separate, founder-only bundle at{' '}
                <a href="/internal-admin" className="font-semibold text-[#0B6B56] dark:text-[#8DF4D6] underline">
                  /internal-admin
                </a>
                .
              </p>
            </div>
          )}

          {activeView === 'legal' && (
            <ErrorBoundary fallbackTitle="Legal Disclosures Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <LegalDisclosuresView homeState={workspace.profile.homeState} />
              </Suspense>
            </ErrorBoundary>
          )}
        </main>

        {/* Full-Screen Responsive Property Dossier Modal */}
        {dossierProperty && (
          <ErrorBoundary fallbackTitle="Property Dossier Error">
            <Suspense fallback={null}>
              <PropertyDossierModal
                property={dossierProperty}
                subscriptionTier={workspace.profile.subscriptionTier}
                userEmail={workspace.profile.email}
                emailConfig={workspace.profile.emailConfig}
                existingDeal={dossierDeal}
                linkedPeople={dossierLinkedPeople}
                allPeople={workspace.people}
                engagements={dossierEngagements}
                documents={dossierDocuments}
                onClose={() => {
                  setDossierPropertyId(null);
                  setDossierHighlightField(undefined);
                }}
                highlightField={dossierHighlightField}
                onOpenDisclaimer={(p) => setDisclaimerProperty(p)}
                referralCode={workspace.profile.referredBy}
                onSaveToPipeline={handleSaveToPipeline}
                onUpdateDealStage={handleUpdateDealStage}
                onLogEngagement={handleLogEngagement}
                onSkipTraceProperty={handleSkipTraceProperty}
                onLinkExistingPerson={handleLinkPropertyPerson}
                onSaveDocument={handleSaveDocument}
                onOpenPersonInCrm={(personId) => {
                  setDossierPropertyId(null);
                  setFocusedPersonId(personId);
                  setActiveView('people');
                }}
                onOpenMarketResearch={(p) => {
                  setDossierPropertyId(null);
                  setMarketResearchPropertyId(p.id);
                  setActiveView('market_research');
                }}
                onOpenUpgradeModal={() => setShowAccountModal(true)}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* Membership & Upgrade Modal */}
        {showAccountModal && (
          <AuthAndProModal
            profile={workspace.profile}
            activeProcessor={paymentSettings.activeProcessor}
            promoCodes={promoCodes}
            onUpdateProfile={handleUpdateProfile}
            onCheckoutPlan={handleCheckoutPlan}
            onOpenSupport={() => handleNavigateView('support')}
            onSignOut={() => void handleSignOut()}
            onClose={() => setShowAccountModal(false)}
          />
        )}

        {disclaimerProperty && (
          <DataDisclaimerModal
            propertyAddress={`${disclaimerProperty.address}, ${disclaimerProperty.city}, ${disclaimerProperty.state}`}
            onClose={() => setDisclaimerProperty(null)}
            onOpenLegalHub={() => {
              setDossierPropertyId(null);
              handleNavigateView('legal');
            }}
          />
        )}

        <QuickJumpPalette
          isOpen={quickJumpOpen}
          isAdmin={isExclusiveAdmin}
          properties={properties}
          onClose={() => setQuickJumpOpen(false)}
          onNavigate={handleNavigateView}
          onOpenProperty={(p) => {
            setDossierHighlightField(undefined);
            setDossierPropertyId(p.id);
          }}
        />
        {updateAvailable && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border border-[#0B6B56]/40 bg-[#08101C] px-4 py-3 text-white shadow-xl flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#8DF4D6]">
                Update Available (v{updateAvailable.version})
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                {updateAvailable.releaseNotes[0] || 'New improvements are ready.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={applyUpdate}
                className="rounded-lg bg-[#0B6B56] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0d8268]"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={dismissUpdate}
                aria-label="Dismiss update notification"
                className="rounded-lg p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
  );

  return <MotionConfig reducedMotion="user">{appShell}</MotionConfig>;
}
