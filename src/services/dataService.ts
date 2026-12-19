import type {
  AdminIntegration,
  AffiliateReferral,
  BuyBox,
  CustomIntegration,
  DocumentRecord,
  EngagementRecord,
  FieldRouteStop,
  IntegrationRequest,
  LedgerTransaction,
  NotificationPreferences,
  PartnerPortfolio,
  PaymentProcessorConfig,
  PersonRecord,
  PipelineDeal,
  PipelineStage,
  PortfolioAsset,
  PromoCode,
  PropertyPersonLink,
  PropertyRecord,
  RegisteredUserRecord,
  StagedAffiliateBatch,
  SubscriptionTier,
  SupportTicket,
  UserProfile,
} from '../types';
import { sanitizeEmail, sanitizeText } from '../utils/sanitizer';

export const FOUNDER_ADMIN_EMAIL = 'busapower07@gmail.com';

// Client in-memory state hydrated strictly from authenticated server endpoints (zero credentials in client storage)
let clientSessionToken: string | null = null;
let clientActiveEmail: string | null = null;
let memoryUsersCache: RegisteredUserRecord[] | null = null;
const memoryWorkspaceCache = new Map<string, WorkspaceSnapshot>();
let memoryPromoCodesCache: PromoCode[] = [];
let memoryAffiliatesCache: AffiliateReferral[] = [];
let memoryCustomIntegrationsCache: CustomIntegration[] = [];
let memoryPaymentSettingsCache: PaymentProcessorConfig = {
  activeProcessor: 'paypal_ppcp',
  merchantAccountId: 'prob8-paypal-ppcp',
  webhookSigningSecret: '',
  testMode: true,
  updatedAt: new Date().toISOString(),
};
let memoryLedgerTransactionsCache: LedgerTransaction[] = [];
let memorySupportTicketsCache: SupportTicket[] = [];
let memoryPartnerPortfoliosCache: PartnerPortfolio[] = [];
let memoryIntegrationRequestsCache: IntegrationRequest[] = [];
let memoryStagedBatchesCache: StagedAffiliateBatch[] = [];

export function setClientSessionToken(token: string | null, email?: string | null): void {
  clientSessionToken = token && token.trim() ? token.trim() : null;
  if (email !== undefined) {
    clientActiveEmail = email && email.trim() ? email.trim().toLowerCase() : null;
  } else if (!clientSessionToken) {
    clientActiveEmail = null;
  }
}

export function getClientSessionToken(): string | null {
  return clientSessionToken;
}

export function clearClientSessionMemory(): void {
  clientSessionToken = null;
  clientActiveEmail = null;
  memoryUsersCache = null;
  memoryWorkspaceCache.clear();
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (clientSessionToken) {
    headers.Authorization = `Bearer ${clientSessionToken}`;
  }
  return headers;
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const mergedHeaders = getAuthHeaders(
    (init?.headers as Record<string, string> | undefined) ?? undefined
  );
  const resp = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: mergedHeaders,
  });
  if (resp.status === 401 && !input.startsWith('/api/auth/')) {
    const refreshed = await refreshBackendSession().catch(() => false);
    if (refreshed) {
      return fetch(input, {
        ...init,
        credentials: 'include',
        headers: getAuthHeaders((init?.headers as Record<string, string> | undefined) ?? undefined),
      });
    }
  }
  return resp;
}

export async function fetchCurrentAuthStatus(): Promise<{
  ok: boolean;
  founderClaimed: boolean;
  authenticated: boolean;
  founderEmailHint?: string;
  user?: RegisteredUserRecord | null;
}> {
  const resp = await fetch('/api/auth/status', {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!resp.ok) {
    return { ok: false, founderClaimed: true, authenticated: false, user: null };
  }
  return (await resp.json()) as {
    ok: boolean;
    founderClaimed: boolean;
    authenticated: boolean;
    founderEmailHint?: string;
    user?: RegisteredUserRecord | null;
  };
}

export async function refreshBackendSession(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
  try {
    const resp = await fetch('/api/auth/session/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { ok?: boolean; sessionToken?: string };
    if (data.ok && data.sessionToken) {
      setClientSessionToken(data.sessionToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function sendJson(url: string, method: 'PUT' | 'POST', body: unknown): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (!clientSessionToken && !clientActiveEmail) return;
  void apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
}

export function buildPartnerHandle(fullName: string, email: string, idSuffix = '8'): string {
  const base = sanitizeText(fullName || email.split('@')[0] || 'investor', 32)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 14) || 'investor';
  const suffix = idSuffix.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-4) || '08';
  return `@${base}_${suffix}`;
}

export interface WorkspaceSnapshot {
  profile: UserProfile;
  buyBoxes: BuyBox[];
  pipelineDeals: PipelineDeal[];
  portfolioAssets: PortfolioAsset[];
  fieldRouteStops: FieldRouteStop[];
  people: PersonRecord[];
  propertyPeople: PropertyPersonLink[];
  engagements: EngagementRecord[];
  documents: DocumentRecord[];
}

export interface PlatformBootstrapData {
  users: RegisteredUserRecord[];
  promoCodes: PromoCode[];
  affiliates: AffiliateReferral[];
  customIntegrations: CustomIntegration[];
  paymentSettings: PaymentProcessorConfig;
  ledgerTransactions: LedgerTransaction[];
  stagedBatches: StagedAffiliateBatch[];
  partnerPortfolios: PartnerPortfolio[];
  integrationRequests: IntegrationRequest[];
  supportTickets: SupportTicket[];
  workspace: WorkspaceSnapshot | null;
}

export async function hydratePlatformBootstrap(userEmail?: string): Promise<PlatformBootstrapData | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  try {
    const qs = userEmail ? `?email=${encodeURIComponent(userEmail.trim().toLowerCase())}` : '';
    const resp = await apiFetch(`/api/workspace/bootstrap${qs}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as Partial<PlatformBootstrapData> & { ok?: boolean };
    if (Array.isArray(data.users) && data.users.length > 0) memoryUsersCache = data.users;
    if (Array.isArray(data.promoCodes)) memoryPromoCodesCache = data.promoCodes;
    if (Array.isArray(data.affiliates)) memoryAffiliatesCache = data.affiliates;
    if (Array.isArray(data.customIntegrations)) memoryCustomIntegrationsCache = data.customIntegrations;
    if (data.paymentSettings) memoryPaymentSettingsCache = data.paymentSettings;
    if (Array.isArray(data.ledgerTransactions)) memoryLedgerTransactionsCache = data.ledgerTransactions;
    if (Array.isArray(data.stagedBatches)) memoryStagedBatchesCache = data.stagedBatches;
    if (Array.isArray(data.partnerPortfolios)) memoryPartnerPortfoliosCache = data.partnerPortfolios;
    if (Array.isArray(data.integrationRequests)) memoryIntegrationRequestsCache = data.integrationRequests;
    if (Array.isArray(data.supportTickets)) memorySupportTicketsCache = data.supportTickets;
    if (userEmail && data.workspace) {
      memoryWorkspaceCache.set(userEmail.toLowerCase(), data.workspace);
    }
    return {
      users: memoryUsersCache || [],
      promoCodes: memoryPromoCodesCache,
      affiliates: memoryAffiliatesCache,
      customIntegrations: memoryCustomIntegrationsCache,
      paymentSettings: memoryPaymentSettingsCache,
      ledgerTransactions: memoryLedgerTransactionsCache,
      stagedBatches: memoryStagedBatchesCache,
      partnerPortfolios: memoryPartnerPortfoliosCache,
      integrationRequests: memoryIntegrationRequestsCache,
      supportTickets: memorySupportTicketsCache,
      workspace: data.workspace ?? null,
    };
  } catch {
    return null;
  }
}

export function isFounderAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === FOUNDER_ADMIN_EMAIL);
}

export function getSeededUsers(): RegisteredUserRecord[] {
  if (memoryUsersCache && memoryUsersCache.length > 0) {
    return memoryUsersCache;
  }
  return [];
}

export function saveRegisteredUsers(users: RegisteredUserRecord[]): void {
  memoryUsersCache = users;
  sendJson('/api/users', 'PUT', { users });
}

export function getActiveSessionEmail(): string | null {
  return clientActiveEmail;
}

export function setActiveSessionEmail(email: string | null): void {
  clientActiveEmail = email ? email.trim().toLowerCase() : null;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: true,
  emailDigestEnabled: true,
  buyBoxNewFilings: true,
  courthouseSyncSummary: true,
  purgedSoldAlerts: true,
  priceDropAndMao: true,
  taxDelinquencyAndPreFc: true,
  skipTraceComplete: true,
  emailRepliesAndFollowUps: true,
  courtHearingDeadlines: true,
  pipelineStageUpdates: true,
  fieldRouteNearbyLeads: false,
  affiliateAndSecurity: true,
};

export function createProfileForUser(user: RegisteredUserRecord, referredBy?: string): UserProfile {
  const founderAdmin = isFounderAdminEmail(user.email);
  const safeEmail = sanitizeEmail(user.email);
  const safeName = sanitizeText(user.fullName || safeEmail.split('@')[0], 120);
  return {
    id: user.id,
    email: safeEmail,
    fullName: safeName,
    partnerHandle: user.partnerHandle || buildPartnerHandle(safeName, safeEmail, user.id),
    homeState: user.homeState,
    subscriptionTier: founderAdmin ? 'vip_lifetime' : user.subscriptionTier,
    isAdmin: founderAdmin,
    forcePasswordChange: user.forcePasswordChange,
    mfaEnabled: user.mfaEnabled,
    aiConfig: {
      mode: 'built_in',
      provider: 'prob8_free',
      modelName: 'Prob8 Standard Templates',
      autoConfigured: true,
    },
    emailConfig: {
      provider: 'mailto',
      fromName: safeName,
      fromEmail: safeEmail,
      connected: true,
    },
    notificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
    affiliateCode: founderAdmin ? 'FOUNDER8' : `P8${user.id.slice(-5).toUpperCase()}`,
    referredBy: referredBy ? sanitizeText(referredBy, 32) : undefined,
    createdAt: user.signedUpAt,
  };
}

/**
 * Pipeline, People CRM, Portfolio, and Field Route MUST all start 100% empty.
 */
export function createCleanEmptyWorkspace(profile: UserProfile): WorkspaceSnapshot {
  return {
    profile,
    buyBoxes: [],
    pipelineDeals: [],
    portfolioAssets: [],
    fieldRouteStops: [],
    people: [],
    propertyPeople: [],
    engagements: [],
    documents: [],
  };
}

export function loadUserWorkspace(user: RegisteredUserRecord, referredBy?: string): WorkspaceSnapshot {
  const defaultProfile = createProfileForUser(user, referredBy);
  const cached = memoryWorkspaceCache.get(user.email.toLowerCase());
  if (!cached) return createCleanEmptyWorkspace(defaultProfile);
  const rawProfile = (cached.profile ?? {}) as Partial<UserProfile>;
  const founderAdmin = isFounderAdminEmail(user.email);
  return {
    profile: {
      ...defaultProfile,
      ...rawProfile,
      aiConfig: rawProfile.aiConfig ? { ...defaultProfile.aiConfig, ...rawProfile.aiConfig } : defaultProfile.aiConfig,
      emailConfig: rawProfile.emailConfig ? { ...defaultProfile.emailConfig, ...rawProfile.emailConfig } : defaultProfile.emailConfig,
      notificationPreferences: rawProfile.notificationPreferences
        ? { ...DEFAULT_NOTIFICATION_PREFERENCES, ...rawProfile.notificationPreferences }
        : { ...DEFAULT_NOTIFICATION_PREFERENCES },
      subscriptionTier: founderAdmin ? 'vip_lifetime' : user.subscriptionTier,
      isAdmin: founderAdmin,
      forcePasswordChange: user.forcePasswordChange,
    },
    buyBoxes: Array.isArray(cached.buyBoxes) ? cached.buyBoxes : [],
    pipelineDeals: Array.isArray(cached.pipelineDeals) ? cached.pipelineDeals : [],
    portfolioAssets: Array.isArray(cached.portfolioAssets) ? cached.portfolioAssets : [],
    fieldRouteStops: Array.isArray(cached.fieldRouteStops) ? cached.fieldRouteStops : [],
    people: Array.isArray(cached.people) ? cached.people : [],
    propertyPeople: Array.isArray(cached.propertyPeople) ? cached.propertyPeople : [],
    engagements: Array.isArray(cached.engagements) ? cached.engagements : [],
    documents: Array.isArray(cached.documents) ? cached.documents : [],
  };
}

export function saveUserWorkspace(email: string, snapshot: WorkspaceSnapshot): void {
  if (!email) return;
  const key = email.toLowerCase();
  memoryWorkspaceCache.set(key, snapshot);
  sendJson('/api/workspace/snapshot', 'PUT', { email: key, snapshot });
}

export function loadPromoCodes(): PromoCode[] {
  return memoryPromoCodesCache;
}

export function savePromoCodes(codes: PromoCode[]): void {
  memoryPromoCodesCache = codes;
  sendJson('/api/promos', 'PUT', { promoCodes: codes });
}

export function loadAffiliates(): AffiliateReferral[] {
  if (memoryAffiliatesCache.length > 0) return memoryAffiliatesCache;
  return [
    {
      id: 'aff-founder',
      partnerName: 'Prob8 Founder Partner',
      partnerEmail: FOUNDER_ADMIN_EMAIL,
      stateOfResidence: 'OH',
      payoutMethod: 'ACH Bank Transfer',
      payoutDestination: 'Founder Primary Account',
      taxFormType: 'W-9',
      signedFullName: 'Prob8 Founder Admin',
      signedStateAgreement: true,
      signedFtcDisclosure: true,
      signedTaxForm: true,
      signedAt: '2026-10-01T09:00:00.000Z',
      referralCode: 'FOUNDER8',
      clicks: 0,
      signups: 0,
      activeProConversions: 0,
      lifetimeConversions: 0,
      commissionRatePct: 30,
      lifetimeFlatCommissionUsd: 150,
      commissionsOwedUsd: 0,
      monthlyPayoutUsd: 0,
      totalPaidUsd: 0,
      payoutHistory: [],
    },
  ];
}

export function saveAffiliates(items: AffiliateReferral[]): void {
  memoryAffiliatesCache = items;
  sendJson('/api/affiliates', 'PUT', { affiliates: items });
}

export function loadCustomIntegrations(): CustomIntegration[] {
  return memoryCustomIntegrationsCache;
}

export function saveCustomIntegrations(items: CustomIntegration[]): void {
  memoryCustomIntegrationsCache = items;
  sendJson('/api/integrations/custom', 'PUT', { integrations: items });
}

export function loadPaymentSettings(): PaymentProcessorConfig {
  return memoryPaymentSettingsCache;
}

export function savePaymentSettings(cfg: PaymentProcessorConfig): void {
  memoryPaymentSettingsCache = cfg;
  sendJson('/api/billing/settings', 'PUT', cfg);
}

export function loadLedgerTransactions(): LedgerTransaction[] {
  return memoryLedgerTransactionsCache;
}

export function saveLedgerTransactions(txns: LedgerTransaction[]): void {
  memoryLedgerTransactionsCache = txns;
  sendJson('/api/ledger', 'PUT', { transactions: txns });
}

export function loadSupportTickets(): SupportTicket[] {
  return memorySupportTicketsCache;
}

export function saveSupportTickets(tickets: SupportTicket[]): void {
  memorySupportTicketsCache = tickets;
}

export function loadAdminIntegrations(): AdminIntegration[] {
  return [];
}

export function saveAdminIntegrations(_items: AdminIntegration[]): void {
  // Replaced by Universal Custom Integration & Webhook Builder
}

export function loadPartnerPortfolios(): PartnerPortfolio[] {
  return memoryPartnerPortfoliosCache;
}

export function savePartnerPortfolios(items: PartnerPortfolio[]): void {
  memoryPartnerPortfoliosCache = items;
  sendJson('/api/partner-portfolios', 'PUT', { portfolios: items });
}

export function loadIntegrationRequests(): IntegrationRequest[] {
  return memoryIntegrationRequestsCache;
}

export function saveIntegrationRequests(items: IntegrationRequest[]): void {
  memoryIntegrationRequestsCache = items;
}

export function loadStagedAffiliateBatches(): StagedAffiliateBatch[] {
  return memoryStagedBatchesCache;
}

export function saveStagedAffiliateBatches(batches: StagedAffiliateBatch[]): void {
  memoryStagedBatchesCache = batches;
  sendJson('/api/admin/payout-batches', 'PUT', { batches });
}

export async function updateUserTierRemote(userId: string, tier: SubscriptionTier): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  await apiFetch('/api/users', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ patchUser: { id: userId, subscriptionTier: tier } }),
  }).catch(() => null);
}

export async function fetchAdminAuditLogs(limit = 100): Promise<Array<{
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  stateCode?: string;
  details: Record<string, unknown>;
  createdAt: string;
}>> {
  const resp = await apiFetch(`/api/admin/audit-logs?limit=${limit}`);
  if (!resp.ok) return [];
  const data = (await resp.json()) as { logs?: Array<{
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId?: string;
    ipAddress?: string;
    stateCode?: string;
    details: Record<string, unknown>;
    createdAt: string;
  }> };
  return Array.isArray(data.logs) ? data.logs : [];
}

export async function fetchAdminErrorTelemetry(limit = 100): Promise<Array<{
  id: string;
  source: string;
  severity: string;
  route?: string;
  errorMessage: string;
  stackTrace?: string;
  userEmail?: string;
  resolved: boolean;
  createdAt: string;
}>> {
  const resp = await apiFetch(`/api/admin/error-telemetry?limit=${limit}`);
  if (!resp.ok) return [];
  const data = (await resp.json()) as { errors?: Array<{
    id: string;
    source: string;
    severity: string;
    route?: string;
    errorMessage: string;
    stackTrace?: string;
    userEmail?: string;
    resolved: boolean;
    createdAt: string;
  }> };
  return Array.isArray(data.errors) ? data.errors : [];
}

export async function resolveAdminErrorTelemetry(id: string): Promise<boolean> {
  const resp = await apiFetch(`/api/admin/error-telemetry/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
  });
  return resp.ok;
}

export async function syncPropertyToSupabase(_property: PropertyRecord): Promise<void> {
  // Handled server-side via PostgreSQL /api/probate endpoints
}

export async function upsertPipelineDealRemote(_deal: PipelineDeal): Promise<void> {
  // Persisted automatically via /api/workspace/snapshot -> PostgreSQL
}

export async function updateDealStageRemote(_dealId: string, _stage: PipelineStage): Promise<void> {
  // Persisted automatically via /api/workspace/snapshot -> PostgreSQL
}

export async function upsertBuyBoxRemote(_box: BuyBox): Promise<void> {
  // Persisted automatically via /api/workspace/snapshot -> PostgreSQL
}

export async function upsertPersonRemote(_person: PersonRecord): Promise<void> {
  // Persisted automatically via /api/workspace/snapshot -> PostgreSQL
}

export async function upsertPortfolioAssetRemote(_asset: PortfolioAsset): Promise<void> {
  // Persisted automatically via /api/workspace/snapshot -> PostgreSQL
}

export async function uploadDocumentToStorage(
  userId: string,
  propertyId: string,
  title: string,
  _content: string
): Promise<string> {
  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${userId}/${propertyId}/${safeName}-${Date.now()}.txt`;
}
