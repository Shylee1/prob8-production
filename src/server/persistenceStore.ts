import crypto from 'node:crypto';
import type {
  AffiliateCommissionLedgerEntry,
  AffiliatePayoutRecord,
  AffiliateReferral,
  AgentApiKeyRecord,
  CourtMinuteRecord,
  CustomIntegration,
  DocketDocumentRecord,
  IntegrationRequest,
  LedgerTransaction,
  PartnerPortfolio,
  PaymentProcessorConfig,
  PaymentProcessorId,
  PrivacyOptOutRequest,
  PromoCode,
  PropertyChangeEvent,
  PropertyRecord,
  RegisteredUserRecord,
  StagedAffiliateBatch,
  SupportTicket,
  SupportTicketStatus,
  UserNotificationRecord,
  WebhookEventRecord,
} from '../types.ts';
import {
  createInitialCourthouseState,
  type CourthouseRegistryState,
  type CourthouseSyncRunRecord,
} from '../utils/courthouseSync.ts';
import { isSafeExternalWebhookUrl } from '../utils/webhookSecurity.ts';
import {
  getSystemSettingPg,
  isPostgresConfigured,
  queryPg,
  setSystemSettingPg,
} from './postgresPool.ts';

export const FOUNDER_ADMIN_EMAIL = 'busapower07@gmail.com';
const VALID_PROCESSORS: PaymentProcessorId[] = [
  'paypal_ppcp',
  'paypal',
  'braintree',
  'stripe_legacy',
  'paypal_legacy',
  'polar',
  'creem',
  'paddle',
  'fastspring',
  'dodo',
  'square',
  'authorizenet',
];

export interface PersistedCourthouseState {
  initialHydratedAt: string;
  lastSyncedAt: string;
  lastSlot: string;
  nextScheduledWindow: string;
  statesCovered: number;
  countiesScanned: number;
  totalNationwideActive: number;
  newFilingsIngested: number;
  existingPropertiesUpdated: number;
  soldPropertiesPurged: number;
  docketsRefreshed: number;
  autoRunsCompleted: number;
  courthouseSyncPaused?: boolean;
  activePaidCount?: number;
  autoResumedAt?: string | null;
  purgedCaseIds: string[];
  reenteredCaseIds: string[];
  updatedCaseMilestones: Array<[string, NonNullable<ReturnType<CourthouseRegistryState['updatedCaseMilestones']['get']>>]>;
  syncHistory: CourthouseSyncRunRecord[];
}

export interface CountyPortalRecord {
  id: string;
  fips?: string;
  stateCode: string;
  countyName: string;
  timezone: 'ET' | 'CT' | 'MT' | 'PT';
  adapterType: string;
  isFeeState: boolean;
  freeWorkaroundStrategy?: string;
  probateSearchUrl: string;
  assessorGisUrl?: string;
  publicNoticeUrl?: string;
  crawlEnabled: boolean;
  lastCrawledAt?: string;
  lastStatus: string;
  activeListingsCount: number;
}

export interface BrainVaultNodeInput {
  id?: string;
  vaultScope: 'properties' | 'users' | 'affiliates' | 'admin' | 'maps' | 'system';
  ownerUserId?: string;
  propertyId?: string;
  vaultPath: string;
  slug: string;
  title: string;
  summary?: string;
  nodeType: string;
  stateCode?: string;
  countyName?: string;
  timezone?: string;
  frontmatter?: Record<string, unknown>;
  markdownBody: string;
  tags?: string[];
  wikilinks?: string[];
  contentSha256: string;
  lintStatus?: string;
}

export interface ComplianceStateRuleRecord {
  stateCode: string;
  stateName: string;
  timezone: 'ET' | 'CT' | 'MT' | 'PT';
  callingCurfewStart: string;
  callingCurfewEnd: string;
  sundayCallsProhibited: boolean;
  maxCallsPer24h?: number | null;
  statePrivacyAct: string;
  biometricPrivacyAct?: string | null;
  privacyOptOutMandated: boolean;
  wholesalingDisclosureRequired: boolean;
  bereavementBufferDays: number;
  contractRescissionClause: string;
  probateAdministrationNote: string;
}

export interface LegalAcceptanceRecord {
  id: string;
  userEmail: string;
  agreementType:
    | 'master_tos'
    | 'investor_service_agreement'
    | 'state_privacy_disclosure'
    | 'affiliate_partner_agreement'
    | 'property_data_disclaimer';
  stateCode: string;
  versionHash: string;
  ipAddress?: string;
  userAgent?: string;
  acceptedAt: string;
}

export interface DurableStoreData {
  properties: PropertyRecord[];
  syncState: PersistedCourthouseState;
  users: RegisteredUserRecord[];
  promoCodes: PromoCode[];
  affiliates: AffiliateReferral[];
  stagedBatches: StagedAffiliateBatch[];
  customIntegrations: CustomIntegration[];
  integrationRequests: IntegrationRequest[];
  paymentSettings: PaymentProcessorConfig;
  ledgerTransactions: LedgerTransaction[];
  partnerPortfolios: PartnerPortfolio[];
  supportTickets: SupportTicket[];
  notifications: UserNotificationRecord[];
  countyPortals: CountyPortalRecord[];
  courtMinutes: Array<CourtMinuteRecord & { propertyId?: string; stateCode: string; countyName: string; caseNumber: string }>;
  docketDocuments: Array<DocketDocumentRecord & { propertyId?: string; stateCode: string; countyName: string; caseNumber: string; triageStatus?: string }>;
  propertyChangeHistory: PropertyChangeEvent[];
  brainVaultNodes: BrainVaultNodeInput[];
  brainVaultEdges: Array<{ sourceNodeId: string; targetNodeId: string; edgeType: string; weight?: number }>;
  brainRawArtifacts: Array<{ id: string; vaultScope: string; propertyId?: string; artifactType: string; sourceUrl?: string; storagePath: string; sha256Hash: string; metadata?: Record<string, unknown>; capturedAt: string }>;
  complianceStateRules: ComplianceStateRuleRecord[];
  privacyOptOutRequests: PrivacyOptOutRequest[];
  agentApiKeys: Array<AgentApiKeyRecord & { keyHash: string; userEmail?: string }>;
  telemetrySearchEvents: Array<{ id: string; userEmail?: string; queryText: string; resolvedState?: string; resolvedCounty?: string; resultsCount: number; latencyMs: number; createdAt: string }>;
  affiliateAttributionEvents: Array<{ id: string; affiliateId?: string; referralCode: string; eventType: string; referredUserEmail?: string; amountUsd: number; createdAt: string }>;
  affiliateCommissionLedger: AffiliateCommissionLedgerEntry[];
  billingInvoices: Array<{ id: string; invoiceNumber: string; userEmail: string; planLabel: string; cohortTag: string; lockedPlanPrice: number; totalUsd: number; stateCode?: string; status: string; issuedAt: string }>;
  webhookEvents: WebhookEventRecord[];
  emailOutbox: Array<{ id: string; recipientEmail: string; subject: string; textBody: string; category: string; status: string; createdAt: string }>;
  legalAcceptances: LegalAcceptanceRecord[];
  seedManifest: Array<{ chunkId: string; chunkSha256: string; recordCount: number; appliedAt: string }>;
  workspaces: Record<string, unknown>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toDeterministicUuid(input: string): string {
  if (UUID_REGEX.test(input)) return input.toLowerCase();
  const hex = crypto.createHash('sha256').update(input).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function propertyRecordToRow(property: PropertyRecord): Record<string, unknown> {
  return {
    id: toDeterministicUuid(property.id || `${property.state}:${property.county}:${property.apn || property.address}`),
    apn: property.apn,
    address: property.address,
    city: property.city,
    state: property.state,
    county: property.county,
    zip: property.zip,
    lat: property.lat,
    lng: property.lng,
    status: property.status,
    property_type: property.propertyType,
    beds: property.beds,
    baths: property.baths,
    sqft: property.sqft,
    lot_sqft: property.lotSqft,
    year_built: property.yearBuilt,
    probate_case_number: property.probateCaseNumber,
    filing_date:
      property.filingDate && /^\d{4}-\d{2}-\d{2}/.test(property.filingDate)
        ? property.filingDate.slice(0, 10)
        : null,
    probate_price: property.probatePrice,
    court_name: property.courtName,
    decedent_name: property.decedentName,
    executor_name: property.executorName,
    probate_attorney: property.probateAttorney,
    assessor_data: property.assessorData ?? {},
    zillow_data: property.zillowData ?? {},
    redfin_data: property.redfinData ?? {},
    avm_value: property.avmValue,
    estimated_equity: property.estimatedEquity,
    equity_pct: property.equityPct,
    mortgage_balance: property.mortgageBalance,
    tax_delinquent: property.taxDelinquent,
    is_vacant: property.isVacant,
    pre_foreclosure_overlap: property.preForeclosureOverlap,
    comps: property.comps ?? [],
    court_clerk_notes: property.courtClerkNotes ?? [],
    court_docket_url: property.courtDocketUrl || null,
    county_search_url: property.countySearchUrl || null,
    docket_sha256: property.docketSha256 || null,
    vault_node_path: property.vaultNodePath || null,
    court_minutes_count: property.courtMinutes?.length ?? 0,
    docket_documents_count: property.docketDocuments?.length ?? 0,
    last_synced_at: property.lastSyncedAt || new Date().toISOString(),
  };
}

export function propertyRowToRecord(row: Record<string, unknown>): PropertyRecord | null {
  if (!row || !row.address) return null;
  const id = String(row.id || `prop-${row.state || 'US'}-${row.apn || Date.now()}`);
  const statusRaw = String(row.status || 'active');
  const status: PropertyRecord['status'] =
    statusRaw === 'purged_sold' || statusRaw === 'no_longer_available' || statusRaw === 'reentered_probate'
      ? statusRaw
      : 'active';

  const defaultAssessor = {
    assessedValue: 0,
    landValue: 0,
    improvementValue: 0,
    annualTaxes: 0,
    taxYear: 2026,
    lastSaleDate: '',
    lastSalePrice: 0,
    zoning: 'Residential',
    parcelClass: 'Residential',
    legalDescription: '',
    taxDelinquencyAmount: 0,
    taxHistory: [],
  };
  const defaultMarket = { sourceUrl: '', estimate: 0, status: 'Off Market', photos: [] };

  return {
    id,
    apn: String(row.apn || ''),
    address: String(row.address),
    city: String(row.city || ''),
    state: String(row.state || ''),
    county: String(row.county || ''),
    zip: String(row.zip || ''),
    lat: Number(row.lat || 0),
    lng: Number(row.lng || 0),
    status,
    propertyType: (row.property_type as PropertyRecord['propertyType']) || 'Single-Family',
    beds: Number(row.beds || 3),
    baths: Number(row.baths || 2),
    sqft: Number(row.sqft || 1500),
    lotSqft: Number(row.lot_sqft || 6000),
    yearBuilt: Number(row.year_built || 1970),
    probateCaseNumber: String(row.probate_case_number || ''),
    filingDate: String(row.filing_date || new Date().toISOString().slice(0, 10)),
    probatePrice: Number(row.probate_price || 0),
    courtName: String(row.court_name || ''),
    decedentName: String(row.decedent_name || ''),
    executorName: String(row.executor_name || ''),
    executorMailingAddress: `${String(row.city || '')}, ${String(row.state || '')}`.trim(),
    probateAttorney: String(row.probate_attorney || ''),
    assessorData:
      row.assessor_data && typeof row.assessor_data === 'object'
        ? { ...defaultAssessor, ...(row.assessor_data as Record<string, unknown>) }
        : defaultAssessor,
    zillowData:
      row.zillow_data && typeof row.zillow_data === 'object'
        ? { ...defaultMarket, ...(row.zillow_data as Record<string, unknown>) }
        : defaultMarket,
    redfinData:
      row.redfin_data && typeof row.redfin_data === 'object'
        ? { ...defaultMarket, ...(row.redfin_data as Record<string, unknown>) }
        : defaultMarket,
    avmValue: Number(row.avm_value || 0),
    estimatedEquity: Number(row.estimated_equity || 0),
    equityPct: Number(row.equity_pct || 0),
    mortgageBalance: Number(row.mortgage_balance || 0),
    taxDelinquent: Boolean(row.tax_delinquent),
    isVacant: Boolean(row.is_vacant),
    preForeclosureOverlap: Boolean(row.pre_foreclosure_overlap),
    comps: Array.isArray(row.comps) ? (row.comps as PropertyRecord['comps']) : [],
    courtClerkNotes: Array.isArray(row.court_clerk_notes)
      ? (row.court_clerk_notes as PropertyRecord['courtClerkNotes'])
      : [],
    courtDocketUrl: row.court_docket_url ? String(row.court_docket_url) : undefined,
    countySearchUrl: row.county_search_url ? String(row.county_search_url) : undefined,
    docketSha256: row.docket_sha256 ? String(row.docket_sha256) : undefined,
    vaultNodePath: row.vault_node_path ? String(row.vault_node_path) : undefined,
    lastSyncedAt: String(row.last_synced_at || new Date().toISOString()),
  };
}

function serializeSyncState(state: CourthouseRegistryState): PersistedCourthouseState {
  return {
    initialHydratedAt: state.initialHydratedAt,
    lastSyncedAt: state.lastSyncedAt,
    lastSlot: state.lastSlot,
    nextScheduledWindow: state.nextScheduledWindow,
    statesCovered: state.statesCovered,
    countiesScanned: state.countiesScanned,
    totalNationwideActive: state.totalNationwideActive,
    newFilingsIngested: state.newFilingsIngested,
    existingPropertiesUpdated: state.existingPropertiesUpdated,
    soldPropertiesPurged: state.soldPropertiesPurged,
    docketsRefreshed: state.docketsRefreshed,
    autoRunsCompleted: state.autoRunsCompleted,
    courthouseSyncPaused: state.courthouseSyncPaused ?? true,
    activePaidCount: state.activePaidCount ?? 0,
    autoResumedAt: state.autoResumedAt ?? null,
    purgedCaseIds: Array.from(state.purgedCaseIds),
    reenteredCaseIds: Array.from(state.reenteredCaseIds),
    updatedCaseMilestones: Array.from(state.updatedCaseMilestones.entries()),
    syncHistory: state.syncHistory,
  };
}

export function hydrateSyncState(saved?: Partial<PersistedCourthouseState>): CourthouseRegistryState {
  const base = createInitialCourthouseState(0);
  if (!saved) return base;
  return {
    ...base,
    initialHydratedAt: saved.initialHydratedAt || base.initialHydratedAt,
    lastSyncedAt: saved.lastSyncedAt || base.lastSyncedAt,
    lastSlot: saved.lastSlot || base.lastSlot,
    nextScheduledWindow: saved.nextScheduledWindow || base.nextScheduledWindow,
    statesCovered: saved.statesCovered ?? base.statesCovered,
    countiesScanned: saved.countiesScanned ?? base.countiesScanned,
    totalNationwideActive: saved.totalNationwideActive ?? base.totalNationwideActive,
    newFilingsIngested: saved.newFilingsIngested ?? base.newFilingsIngested,
    existingPropertiesUpdated: saved.existingPropertiesUpdated ?? base.existingPropertiesUpdated,
    soldPropertiesPurged: saved.soldPropertiesPurged ?? base.soldPropertiesPurged,
    docketsRefreshed: saved.docketsRefreshed ?? base.docketsRefreshed,
    autoRunsCompleted: saved.autoRunsCompleted ?? base.autoRunsCompleted,
    courthouseSyncPaused: saved.courthouseSyncPaused ?? true,
    activePaidCount: saved.activePaidCount ?? 0,
    autoResumedAt: saved.autoResumedAt ?? null,
    purgedCaseIds: new Set(Array.isArray(saved.purgedCaseIds) ? saved.purgedCaseIds : []),
    reenteredCaseIds: new Set(Array.isArray(saved.reenteredCaseIds) ? saved.reenteredCaseIds : []),
    updatedCaseMilestones: new Map(
      Array.isArray(saved.updatedCaseMilestones) ? saved.updatedCaseMilestones : []
    ),
    syncHistory: Array.isArray(saved.syncHistory) ? saved.syncHistory : [],
  };
}

function getDefaultUsers(): RegisteredUserRecord[] {
  return [
    {
      id: toDeterministicUuid(FOUNDER_ADMIN_EMAIL),
      email: FOUNDER_ADMIN_EMAIL,
      fullName: 'Prob8 Founder Admin',
      partnerHandle: '@founder_admin',
      signedUpAt: '2026-10-01T09:00:00.000Z',
      subscriptionTier: 'vip_lifetime',
      isAdmin: true,
      forcePasswordChange: true,
      status: 'active',
      passwordHashOrPlain: '',
      homeState: 'OH',
      mfaEnabled: false,
      paymentProvider: 'admin_grant',
      acquisitionSource: 'founder_seed',
      cohortTag: 'founder_internal',
      lockedPlanPrice: 0,
    },
  ];
}

function getDefaultAffiliates(): AffiliateReferral[] {
  return [
    {
      id: toDeterministicUuid('aff-founder'),
      partnerName: 'Prob8 Founder Partner',
      partnerEmail: FOUNDER_ADMIN_EMAIL,
      stateOfResidence: 'OH',
      payoutMethod: 'PayPal',
      payoutDestination: FOUNDER_ADMIN_EMAIL,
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
      commissionRatePct: 25,
      lifetimeFlatCommissionUsd: 0,
      commissionsOwedUsd: 0,
      monthlyPayoutUsd: 0,
      totalPaidUsd: 0,
      payoutHistory: [],
    },
  ];
}

function getDefaultPaymentSettings(): PaymentProcessorConfig {
  return {
    activeProcessor: 'paypal_ppcp',
    merchantAccountId: 'prob8-paypal-ppcp',
    webhookSigningSecret: '',
    testMode: true,
    updatedAt: new Date().toISOString(),
  };
}

function createDefaultStoreData(): DurableStoreData {
  return {
    properties: [],
    syncState: serializeSyncState(createInitialCourthouseState(0)),
    users: getDefaultUsers(),
    promoCodes: [],
    affiliates: getDefaultAffiliates(),
    stagedBatches: [],
    customIntegrations: [],
    integrationRequests: [],
    paymentSettings: getDefaultPaymentSettings(),
    ledgerTransactions: [],
    partnerPortfolios: [],
    supportTickets: [],
    notifications: [],
    countyPortals: [],
    courtMinutes: [],
    docketDocuments: [],
    propertyChangeHistory: [],
    brainVaultNodes: [],
    brainVaultEdges: [],
    brainRawArtifacts: [],
    complianceStateRules: [],
    privacyOptOutRequests: [],
    agentApiKeys: [],
    telemetrySearchEvents: [],
    affiliateAttributionEvents: [],
    affiliateCommissionLedger: [],
    billingInvoices: [],
    webhookEvents: [],
    emailOutbox: [],
    legalAcceptances: [],
    seedManifest: [],
    workspaces: {},
  };
}

export class Prob8PersistenceStore {
  private data: DurableStoreData;
  public syncStateInstance: CourthouseRegistryState;

  constructor() {
    this.data = createDefaultStoreData();
    this.syncStateInstance = hydrateSyncState(this.data.syncState);
  }

  private async syncMetadataSettings(): Promise<void> {
    this.data.syncState = serializeSyncState(this.syncStateInstance);
    if (isPostgresConfigured()) {
      await setSystemSettingPg('courthouse_sync_state', this.data.syncState, {
        updatedBy: 'courthouse_engine',
      });
    }
  }

  // --- Properties & Sync State ---
  async getAllProperties(): Promise<PropertyRecord[]> {
    const byKey = new Map<string, PropertyRecord>();

    if (isPostgresConfigured()) {
      try {
        const res = await queryPg<Record<string, unknown>>(
          'SELECT * FROM public.properties ORDER BY last_synced_at DESC LIMIT 1000'
        );
        if (res && res.rows.length > 0) {
          for (const row of res.rows) {
            const mapped = propertyRowToRecord(row);
            if (mapped) {
              byKey.set(
                `${mapped.state}:${mapped.county}:${mapped.apn || mapped.address}`.toLowerCase(),
                mapped
              );
            }
          }
        }
      } catch {
        // Fallback to hydrated memory cache below
      }
    }

    for (const localProp of this.data.properties) {
      byKey.set(
        `${localProp.state}:${localProp.county}:${localProp.apn || localProp.address}`.toLowerCase(),
        localProp
      );
    }

    const feedUrl = process.env.PROBATE_DATA_API_URL?.trim();
    if (feedUrl && isSafeExternalWebhookUrl(feedUrl).safe) {
      try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (process.env.PROBATE_DATA_API_KEY?.trim()) {
          headers.Authorization = `Bearer ${process.env.PROBATE_DATA_API_KEY.trim()}`;
        }
        const feedResp = await fetch(feedUrl, { headers, signal: AbortSignal.timeout(4000) });
        if (feedResp.ok) {
          const rawFeed = (await feedResp.json()) as PropertyRecord[] | { properties?: PropertyRecord[] };
          const list = Array.isArray(rawFeed) ? rawFeed : rawFeed.properties ?? [];
          for (const item of list) {
            if (item && item.address && item.id) {
              byKey.set(`${item.state}:${item.county}:${item.apn || item.address}`.toLowerCase(), item);
            }
          }
        }
      } catch {
        // Non-fatal external feed failure
      }
    }

    return Array.from(byKey.values());
  }

  async upsertProperties(records: PropertyRecord[], replaceExisting = false): Promise<PropertyRecord[]> {
    const base = replaceExisting ? [] : [...this.data.properties];
    const byKey = new Map<string, PropertyRecord>();
    for (const existing of base) {
      byKey.set(`${existing.address.toLowerCase()}|${existing.zip}`, existing);
    }
    for (const rec of records) {
      byKey.set(`${rec.address.toLowerCase()}|${rec.zip}`, rec);
    }
    this.data.properties = Array.from(byKey.values());
    this.syncStateInstance.totalNationwideActive = this.data.properties.length;

    if (isPostgresConfigured() && records.length > 0) {
      for (const p of records.slice(0, 500)) {
        const r = propertyRecordToRow(p);
        await queryPg(
          `INSERT INTO public.properties (
             id, apn, address, city, state, county, zip, lat, lng, status, property_type,
             beds, baths, sqft, lot_sqft, year_built, probate_case_number, filing_date,
             probate_price, court_name, decedent_name, executor_name, probate_attorney,
             assessor_data, zillow_data, redfin_data, avm_value, estimated_equity, equity_pct,
             mortgage_balance, tax_delinquent, is_vacant, pre_foreclosure_overlap, comps,
             court_clerk_notes, court_docket_url, county_search_url, docket_sha256,
             vault_node_path, court_minutes_count, docket_documents_count, last_synced_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17, $18,
             $19, $20, $21, $22, $23,
             $24::jsonb, $25::jsonb, $26::jsonb, $27, $28, $29,
             $30, $31, $32, $33, $34::jsonb,
             $35::jsonb, $36, $37, $38,
             $39, $40, $41, $42
           )
           ON CONFLICT (state, county, apn) DO UPDATE SET
             address = EXCLUDED.address,
             status = EXCLUDED.status,
             probate_price = EXCLUDED.probate_price,
             avm_value = EXCLUDED.avm_value,
             estimated_equity = EXCLUDED.estimated_equity,
             equity_pct = EXCLUDED.equity_pct,
             mortgage_balance = EXCLUDED.mortgage_balance,
             assessor_data = EXCLUDED.assessor_data,
             zillow_data = EXCLUDED.zillow_data,
             redfin_data = EXCLUDED.redfin_data,
             comps = EXCLUDED.comps,
             court_clerk_notes = EXCLUDED.court_clerk_notes,
             docket_sha256 = EXCLUDED.docket_sha256,
             last_synced_at = EXCLUDED.last_synced_at`,
          [
            r.id,
            r.apn,
            r.address,
            r.city,
            r.state,
            r.county,
            r.zip,
            r.lat,
            r.lng,
            r.status,
            r.property_type,
            r.beds,
            r.baths,
            r.sqft,
            r.lot_sqft,
            r.year_built,
            r.probate_case_number,
            r.filing_date,
            r.probate_price,
            r.court_name,
            r.decedent_name,
            r.executor_name,
            r.probate_attorney,
            JSON.stringify(r.assessor_data),
            JSON.stringify(r.zillow_data),
            JSON.stringify(r.redfin_data),
            r.avm_value,
            r.estimated_equity,
            r.equity_pct,
            r.mortgage_balance,
            r.tax_delinquent,
            r.is_vacant,
            r.pre_foreclosure_overlap,
            JSON.stringify(r.comps),
            JSON.stringify(r.court_clerk_notes),
            r.court_docket_url,
            r.county_search_url,
            r.docket_sha256,
            r.vault_node_path,
            r.court_minutes_count,
            r.docket_documents_count,
            r.last_synced_at,
          ]
        ).catch(() => null);
      }
    }

    await this.syncMetadataSettings();
    return this.data.properties;
  }

  async clearProperties(): Promise<void> {
    this.data.properties = [];
    this.syncStateInstance.totalNationwideActive = 0;
    if (isPostgresConfigured()) {
      await queryPg('DELETE FROM public.properties').catch(() => null);
    }
    await this.syncMetadataSettings();
  }

  persistSyncState(runRecord?: CourthouseSyncRunRecord): void {
    void this.syncMetadataSettings();
    if (runRecord && isPostgresConfigured()) {
      void queryPg(
        `INSERT INTO public.county_sync_logs (
           run_slot, timezone, counties_scanned, new_filings_ingested,
           existing_properties_updated, sold_properties_purged,
           clerk_notes_appended, reentered_probate_count, dockets_refreshed, ran_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          runRecord.slot,
          runRecord.timezone,
          runRecord.countiesScanned,
          runRecord.newFilingsIngested,
          runRecord.existingPropertiesUpdated,
          runRecord.soldPropertiesPurged,
          runRecord.clerkNotesAppended,
          runRecord.reenteredProbateCount,
          runRecord.docketsRefreshed,
          runRecord.ranAt,
        ]
      ).catch(() => null);
    }
  }

  // --- Users & Workspaces ---
  async getUsers(): Promise<RegisteredUserRecord[]> {
    if (isPostgresConfigured()) {
      try {
        const res = await queryPg<Record<string, unknown>>(
          'SELECT * FROM public.profiles ORDER BY created_at DESC LIMIT 1000'
        );
        if (res && res.rows.length > 0) {
          const byEmail = new Map<string, RegisteredUserRecord>(
            this.data.users.map((u) => [u.email.toLowerCase(), u])
          );
          for (const row of res.rows) {
            const email = String(row.email || '').toLowerCase();
            if (!email) continue;
            const existing = byEmail.get(email);
            byEmail.set(email, {
              id: String(row.id || existing?.id || toDeterministicUuid(email)),
              email,
              fullName: String(row.full_name || existing?.fullName || email.split('@')[0]),
              partnerHandle: row.partner_handle ? String(row.partner_handle) : existing?.partnerHandle,
              signedUpAt: String(row.created_at || existing?.signedUpAt || new Date().toISOString()),
              subscriptionTier:
                (row.subscription_tier as RegisteredUserRecord['subscriptionTier']) ||
                existing?.subscriptionTier ||
                'free',
              isAdmin: Boolean(row.is_admin || email === FOUNDER_ADMIN_EMAIL),
              forcePasswordChange: Boolean(row.force_password_change),
              status: (row.status as 'active' | 'suspended') || existing?.status || 'active',
              passwordHashOrPlain: row.password_hash ? String(row.password_hash) : existing?.passwordHashOrPlain || '',
              homeState: row.home_state ? String(row.home_state) : existing?.homeState,
              acceptedStateTermsAt: row.accepted_state_terms_at
                ? String(row.accepted_state_terms_at)
                : existing?.acceptedStateTermsAt,
              mfaEnabled: Boolean(row.mfa_enabled ?? existing?.mfaEnabled),
              paymentProvider: (row.payment_provider as PaymentProcessorId) || existing?.paymentProvider || 'paypal_ppcp',
              externalCustomerId: row.external_customer_id ? String(row.external_customer_id) : undefined,
              externalSubscriptionId: row.external_subscription_id ? String(row.external_subscription_id) : undefined,
              acquisitionSource: row.acquisition_source ? String(row.acquisition_source) : 'organic',
              cohortTag: row.cohort_tag ? String(row.cohort_tag) : 'organic',
              lockedPlanPrice: row.locked_plan_price != null ? Number(row.locked_plan_price) : existing?.lockedPlanPrice,
              referredByAffiliateId: row.referred_by_affiliate_id ? String(row.referred_by_affiliate_id) : undefined,
              billingStatus:
                (row.billing_status as RegisteredUserRecord['billingStatus']) || existing?.billingStatus || 'active',
              billingInterval:
                row.billing_interval === 'annual' ? 'annual' : existing?.billingInterval || 'monthly',
              bankedFreeMonths:
                row.banked_free_months != null ? Number(row.banked_free_months) : existing?.bankedFreeMonths ?? 0,
              paidReferralsCount:
                row.paid_referrals_count != null ? Number(row.paid_referrals_count) : existing?.paidReferralsCount ?? 0,
              dunningAttempts:
                row.dunning_attempts != null ? Number(row.dunning_attempts) : existing?.dunningAttempts ?? 0,
              dunningNextRetryAt: row.dunning_next_retry_at
                ? String(row.dunning_next_retry_at)
                : existing?.dunningNextRetryAt,
              pausedUntil: row.paused_until ? String(row.paused_until) : existing?.pausedUntil,
              cancelledAt: row.cancelled_at ? String(row.cancelled_at) : existing?.cancelledAt,
              cancelReason: row.cancel_reason ? String(row.cancel_reason) : existing?.cancelReason,
            });
          }
          return Array.from(byEmail.values());
        }
      } catch {
        // Fallback cleanly to memory state
      }
    }
    return this.data.users;
  }

  async saveUsers(users: RegisteredUserRecord[]): Promise<RegisteredUserRecord[]> {
    this.data.users = users;
    for (const u of users) {
      await this.upsertUser(u);
    }
    return this.data.users;
  }

  async upsertUser(user: RegisteredUserRecord): Promise<RegisteredUserRecord> {
    const email = user.email.toLowerCase();
    const uuid = toDeterministicUuid(user.id || email);
    const normalized: RegisteredUserRecord = { ...user, id: uuid, email };
    const idx = this.data.users.findIndex(
      (u) => u.id === uuid || u.email.toLowerCase() === email
    );
    if (idx >= 0) {
      this.data.users[idx] = { ...this.data.users[idx], ...normalized };
    } else {
      this.data.users.unshift(normalized);
    }

    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.profiles (
           id, email, full_name, partner_handle, password_hash, subscription_tier,
           billing_status, billing_interval, banked_free_months, paid_referrals_count,
           dunning_attempts, dunning_next_retry_at, paused_until, cancelled_at, cancel_reason,
           is_admin, force_password_change, home_state, accepted_state_terms_at,
           mfa_enabled, status, payment_provider, external_customer_id,
           external_subscription_id, acquisition_source, cohort_tag,
           locked_plan_price, referred_by_affiliate_id
         ) VALUES (
           $1, $2, $3, $4, NULLIF($5, ''), $6,
           $7, $8, $9, $10,
           $11, $12, $13, $14, $15,
           $16, $17, $18, $19,
           $20, $21, $22, $23,
           $24, $25, $26,
           $27, $28
         )
         ON CONFLICT (email) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           partner_handle = COALESCE(EXCLUDED.partner_handle, public.profiles.partner_handle),
           password_hash = COALESCE(EXCLUDED.password_hash, public.profiles.password_hash),
           subscription_tier = EXCLUDED.subscription_tier,
           billing_status = EXCLUDED.billing_status,
           billing_interval = EXCLUDED.billing_interval,
           banked_free_months = EXCLUDED.banked_free_months,
           paid_referrals_count = EXCLUDED.paid_referrals_count,
           dunning_attempts = EXCLUDED.dunning_attempts,
           dunning_next_retry_at = EXCLUDED.dunning_next_retry_at,
           paused_until = EXCLUDED.paused_until,
           cancelled_at = EXCLUDED.cancelled_at,
           cancel_reason = EXCLUDED.cancel_reason,
           is_admin = EXCLUDED.is_admin,
           force_password_change = EXCLUDED.force_password_change,
           home_state = COALESCE(EXCLUDED.home_state, public.profiles.home_state),
           accepted_state_terms_at = COALESCE(EXCLUDED.accepted_state_terms_at, public.profiles.accepted_state_terms_at),
           mfa_enabled = EXCLUDED.mfa_enabled,
           status = EXCLUDED.status,
           payment_provider = EXCLUDED.payment_provider,
           external_customer_id = COALESCE(EXCLUDED.external_customer_id, public.profiles.external_customer_id),
           external_subscription_id = COALESCE(EXCLUDED.external_subscription_id, public.profiles.external_subscription_id),
           acquisition_source = EXCLUDED.acquisition_source,
           cohort_tag = EXCLUDED.cohort_tag,
           locked_plan_price = EXCLUDED.locked_plan_price,
           referred_by_affiliate_id = COALESCE(EXCLUDED.referred_by_affiliate_id, public.profiles.referred_by_affiliate_id),
           updated_at = NOW()`,
        [
          uuid,
          email,
          normalized.fullName,
          normalized.partnerHandle || null,
          normalized.passwordHashOrPlain || '',
          normalized.subscriptionTier,
          normalized.billingStatus || 'active',
          normalized.billingInterval === 'annual' ? 'annual' : 'monthly',
          Math.max(0, Math.floor(normalized.bankedFreeMonths ?? 0)),
          Math.max(0, Math.floor(normalized.paidReferralsCount ?? 0)),
          Math.max(0, Math.floor(normalized.dunningAttempts ?? 0)),
          normalized.dunningNextRetryAt || null,
          normalized.pausedUntil || null,
          normalized.cancelledAt || null,
          normalized.cancelReason || null,
          Boolean(normalized.isAdmin || email === FOUNDER_ADMIN_EMAIL),
          Boolean(normalized.forcePasswordChange),
          normalized.homeState || null,
          normalized.acceptedStateTermsAt || null,
          Boolean(normalized.mfaEnabled),
          normalized.status || 'active',
          normalized.paymentProvider || 'paypal_ppcp',
          normalized.externalCustomerId || null,
          normalized.externalSubscriptionId || null,
          normalized.acquisitionSource || 'organic',
          normalized.cohortTag || 'organic',
          normalized.lockedPlanPrice ?? null,
          normalized.referredByAffiliateId && UUID_REGEX.test(normalized.referredByAffiliateId)
            ? normalized.referredByAffiliateId
            : null,
        ]
      ).catch(() => null);
    }

    return normalized;
  }

  async resolvePartnerByIdentifier(
    identifier: string
  ): Promise<{ id?: string; email?: string; fullName?: string; partnerHandle?: string } | null> {
    const clean = identifier.trim().replace(/^@+/, '').toLowerCase();
    if (!clean) return null;

    if (isPostgresConfigured()) {
      const res = await queryPg<{
        id: string;
        email: string;
        full_name: string | null;
        partner_handle: string | null;
      }>(
        `SELECT id, email, full_name, partner_handle
         FROM public.profiles
         WHERE lower(replace(coalesce(partner_handle, ''), '@', '')) = $1 OR lower(email) = $1
         LIMIT 1`,
        [clean]
      ).catch(() => null);
      if (res && res.rows[0]) {
        return {
          id: res.rows[0].id,
          email: res.rows[0].email,
          fullName: res.rows[0].full_name || undefined,
          partnerHandle: res.rows[0].partner_handle || undefined,
        };
      }
    }

    const memMatch = this.data.users.find(
      (u) =>
        u.email.toLowerCase() === clean ||
        (u.partnerHandle || '').replace(/^@+/, '').toLowerCase() === clean
    );
    if (memMatch) {
      return {
        id: memMatch.id,
        email: memMatch.email,
        fullName: memMatch.fullName,
        partnerHandle: memMatch.partnerHandle,
      };
    }
    return null;
  }

  async getWorkspace(email: string): Promise<unknown | null> {
    const key = email.toLowerCase();
    if (isPostgresConfigured()) {
      const remote = await getSystemSettingPg<unknown>(`workspace:${key}`);
      if (remote) {
        this.data.workspaces[key] = remote;
        return remote;
      }
    }
    return this.data.workspaces[key] ?? null;
  }

  saveWorkspace(email: string, snapshot: unknown): void {
    const key = email.toLowerCase();
    this.data.workspaces[key] = snapshot;
    if (isPostgresConfigured()) {
      void setSystemSettingPg(`workspace:${key}`, snapshot, { updatedBy: key });
    }
  }

  // --- Promo Codes ---
  async getPromoCodes(): Promise<PromoCode[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.promo_codes ORDER BY created_at DESC LIMIT 200'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.promoCodes = res.rows.map((r) => ({
          id: String(r.id),
          code: String(r.code),
          discountPct: Number(r.discount_pct || 0),
          freeTrialDays: Number(r.free_trial_days || 0),
          expiresAt: r.expires_at ? String(r.expires_at) : '',
          usageLimit: Number(r.usage_limit || 100),
          timesUsed: Number(r.times_used || 0),
          isActive: Boolean(r.is_active),
        }));
      }
    }
    return this.data.promoCodes;
  }

  async savePromoCodes(codes: PromoCode[]): Promise<PromoCode[]> {
    this.data.promoCodes = codes;
    if (isPostgresConfigured() && codes.length > 0) {
      for (const pc of codes) {
        await queryPg(
          `INSERT INTO public.promo_codes (id, code, discount_pct, free_trial_days, expires_at, usage_limit, times_used, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (code) DO UPDATE SET
             discount_pct = EXCLUDED.discount_pct,
             free_trial_days = EXCLUDED.free_trial_days,
             expires_at = EXCLUDED.expires_at,
             usage_limit = EXCLUDED.usage_limit,
             times_used = EXCLUDED.times_used,
             is_active = EXCLUDED.is_active`,
          [
            toDeterministicUuid(pc.id || pc.code),
            pc.code,
            pc.discountPct,
            pc.freeTrialDays,
            pc.expiresAt || null,
            pc.usageLimit,
            pc.timesUsed,
            pc.isActive,
          ]
        ).catch(() => null);
      }
    }
    return this.data.promoCodes;
  }

  // --- Affiliates & Staged Payouts ---
  async getAffiliates(): Promise<AffiliateReferral[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.affiliate_partners ORDER BY created_at DESC LIMIT 250'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.affiliates = res.rows.map((r) => ({
          id: String(r.id),
          partnerName: String(r.partner_name),
          partnerEmail: String(r.partner_email),
          stateOfResidence: String(r.state_of_residence || 'OH'),
          payoutMethod: (r.payout_method as AffiliateReferral['payoutMethod']) || 'PayPal',
          payoutDestination: String(r.payout_destination || ''),
          taxFormType: (r.tax_form_type as 'W-9' | 'W-8BEN') || 'W-9',
          signedFullName: String(r.signed_full_name || r.partner_name),
          signedStateAgreement: Boolean(r.signed_state_agreement),
          signedFtcDisclosure: Boolean(r.signed_ftc_disclosure),
          signedTaxForm: Boolean(r.signed_tax_form),
          signedAt: String(r.signed_at || new Date().toISOString()),
          referralCode: String(r.referral_code),
          clicks: Number(r.clicks || 0),
          signups: Number(r.signups || 0),
          activeProConversions: Number(r.active_pro_conversions || 0),
          lifetimeConversions: Number(r.lifetime_conversions || 0),
          commissionRatePct: 25,
          lifetimeFlatCommissionUsd: 0,
          commissionsOwedUsd: Number(r.commissions_owed_usd || 0),
          monthlyPayoutUsd: Number(r.commissions_owed_usd || 0),
          totalPaidUsd: Number(r.total_paid_usd || 0),
          payoutHistory: Array.isArray(r.payout_history)
            ? (r.payout_history as AffiliatePayoutRecord[])
            : [],
        }));
      }
    }
    return this.data.affiliates;
  }

  async saveAffiliates(items: AffiliateReferral[]): Promise<AffiliateReferral[]> {
    this.data.affiliates = items;
    if (isPostgresConfigured() && items.length > 0) {
      for (const aff of items) {
        await queryPg(
          `INSERT INTO public.affiliate_partners (
             id, partner_name, partner_email, state_of_residence, payout_method,
             payout_destination, tax_form_type, signed_full_name, signed_state_agreement,
             signed_ftc_disclosure, signed_tax_form, signed_at, referral_code,
             clicks, signups, active_pro_conversions, lifetime_conversions,
             commissions_owed_usd, total_paid_usd, payout_history
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9,
             $10, $11, $12, $13,
             $14, $15, $16, $17,
             $18, $19, $20::jsonb
           )
           ON CONFLICT (partner_email) DO UPDATE SET
             partner_name = EXCLUDED.partner_name,
             state_of_residence = EXCLUDED.state_of_residence,
             payout_method = EXCLUDED.payout_method,
             payout_destination = EXCLUDED.payout_destination,
             clicks = EXCLUDED.clicks,
             signups = EXCLUDED.signups,
             active_pro_conversions = EXCLUDED.active_pro_conversions,
             lifetime_conversions = EXCLUDED.lifetime_conversions,
             commissions_owed_usd = EXCLUDED.commissions_owed_usd,
             total_paid_usd = EXCLUDED.total_paid_usd,
             payout_history = EXCLUDED.payout_history`,
          [
            toDeterministicUuid(aff.id || aff.partnerEmail),
            aff.partnerName,
            aff.partnerEmail.toLowerCase(),
            aff.stateOfResidence,
            aff.payoutMethod,
            aff.payoutDestination,
            aff.taxFormType,
            aff.signedFullName,
            aff.signedStateAgreement,
            aff.signedFtcDisclosure,
            aff.signedTaxForm,
            aff.signedAt,
            aff.referralCode,
            aff.clicks,
            aff.signups,
            aff.activeProConversions,
            aff.lifetimeConversions,
            aff.commissionsOwedUsd,
            aff.totalPaidUsd,
            JSON.stringify(aff.payoutHistory || []),
          ]
        ).catch(() => null);
      }
    }
    return this.data.affiliates;
  }

  async getStagedBatches(): Promise<StagedAffiliateBatch[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.affiliate_payout_batches ORDER BY created_at DESC LIMIT 100'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.stagedBatches = res.rows.map((r) => ({
          id: String(r.id),
          periodLabel: String(r.period_label),
          status: (r.status as StagedAffiliateBatch['status']) || 'awaiting_approval',
          totalUsd: Number(r.total_usd || 0),
          items: Array.isArray(r.items) ? (r.items as StagedAffiliateBatch['items']) : [],
          createdAt: String(r.created_at || new Date().toISOString()),
          approvedAt: r.approved_at ? String(r.approved_at) : undefined,
        }));
      }
    }
    return this.data.stagedBatches;
  }

  async saveStagedBatches(batches: StagedAffiliateBatch[]): Promise<StagedAffiliateBatch[]> {
    this.data.stagedBatches = batches;
    if (isPostgresConfigured() && batches.length > 0) {
      for (const b of batches) {
        await queryPg(
          `INSERT INTO public.affiliate_payout_batches (id, period_label, status, total_usd, items, created_at, approved_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
           ON CONFLICT (id) DO UPDATE SET
             status = EXCLUDED.status,
             total_usd = EXCLUDED.total_usd,
             items = EXCLUDED.items,
             approved_at = EXCLUDED.approved_at`,
          [
            b.id,
            b.periodLabel,
            b.status,
            b.totalUsd,
            JSON.stringify(b.items || []),
            b.createdAt,
            b.approvedAt || null,
          ]
        ).catch(() => null);
      }
    }
    return this.data.stagedBatches;
  }

  // --- Custom Integrations & Integration Requests ---
  async getCustomIntegrations(): Promise<CustomIntegration[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.custom_integrations ORDER BY created_at DESC LIMIT 100'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.customIntegrations = res.rows.map((r) => ({
          id: String(r.id),
          name: String(r.name),
          category: String(r.category),
          endpointUrl: String(r.endpoint_url),
          triggerEvent: (r.trigger_event as CustomIntegration['triggerEvent']) || 'manual',
          authHeader: r.auth_header ? String(r.auth_header) : undefined,
          fieldMappings: Array.isArray(r.field_mappings)
            ? (r.field_mappings as CustomIntegration['fieldMappings'])
            : [],
          enabled: Boolean(r.enabled),
          lastTestedAt: r.last_tested_at ? String(r.last_tested_at) : undefined,
          lastStatus: r.last_status ? String(r.last_status) : undefined,
        }));
      }
    }
    return this.data.customIntegrations;
  }

  async saveCustomIntegrations(items: CustomIntegration[]): Promise<CustomIntegration[]> {
    this.data.customIntegrations = items;
    if (isPostgresConfigured() && items.length > 0) {
      for (const item of items) {
        await queryPg(
          `INSERT INTO public.custom_integrations (id, name, category, endpoint_url, trigger_event, auth_header, field_mappings, enabled, last_tested_at, last_status)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             endpoint_url = EXCLUDED.endpoint_url,
             enabled = EXCLUDED.enabled,
             last_tested_at = EXCLUDED.last_tested_at,
             last_status = EXCLUDED.last_status`,
          [
            toDeterministicUuid(item.id),
            item.name,
            item.category,
            item.endpointUrl,
            item.triggerEvent,
            item.authHeader || null,
            JSON.stringify(item.fieldMappings || []),
            item.enabled,
            item.lastTestedAt || null,
            item.lastStatus || null,
          ]
        ).catch(() => null);
      }
    }
    return this.data.customIntegrations;
  }

  async getIntegrationRequests(): Promise<IntegrationRequest[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.integration_requests ORDER BY created_at DESC LIMIT 100'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.integrationRequests = res.rows.map((row) => ({
          id: String(row.id),
          toolName: String(row.tool_name),
          category: String(row.category),
          useCase: String(row.use_case),
          requestedByEmail: String(row.requested_by_email),
          votes: Number(row.votes || 1),
          status: (row.status as IntegrationRequest['status']) || 'submitted',
          createdAt: String(row.created_at),
        }));
      }
    }
    return this.data.integrationRequests;
  }

  async addIntegrationRequest(req: IntegrationRequest): Promise<IntegrationRequest> {
    this.data.integrationRequests = [req, ...this.data.integrationRequests.filter((r) => r.id !== req.id)];
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.integration_requests (id, tool_name, category, use_case, requested_by_email, votes, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET votes = EXCLUDED.votes, status = EXCLUDED.status`,
        [req.id, req.toolName, req.category, req.useCase, req.requestedByEmail, req.votes, req.status, req.createdAt]
      ).catch(() => null);
    }
    return req;
  }

  async updateIntegrationRequest(
    id: string,
    patch: { status?: IntegrationRequest['status']; incrementVote?: boolean }
  ): Promise<IntegrationRequest | null> {
    let updated: IntegrationRequest | null = null;
    this.data.integrationRequests = this.data.integrationRequests.map((r) => {
      if (r.id !== id) return r;
      updated = {
        ...r,
        status: patch.status || r.status,
        votes: patch.incrementVote ? r.votes + 1 : r.votes,
      };
      return updated;
    });
    if (updated && isPostgresConfigured()) {
      const u = updated as IntegrationRequest;
      await queryPg(
        'UPDATE public.integration_requests SET status = $2, votes = $3 WHERE id = $1',
        [id, u.status, u.votes]
      ).catch(() => null);
    }
    return updated;
  }

  // --- Billing Settings & Ledger Transactions ---
  async getPaymentSettings(): Promise<PaymentProcessorConfig> {
    if (isPostgresConfigured()) {
      const remote = await getSystemSettingPg<PaymentProcessorConfig>('payment_settings');
      if (remote) {
        this.data.paymentSettings = { ...this.data.paymentSettings, ...remote };
      }
    }
    return this.data.paymentSettings;
  }

  async savePaymentSettings(cfg: PaymentProcessorConfig): Promise<PaymentProcessorConfig> {
    const normalized: PaymentProcessorConfig = {
      ...cfg,
      activeProcessor: VALID_PROCESSORS.includes(cfg.activeProcessor) ? cfg.activeProcessor : 'paypal_ppcp',
      updatedAt: cfg.updatedAt || new Date().toISOString(),
    };
    this.data.paymentSettings = normalized;
    if (isPostgresConfigured()) {
      await setSystemSettingPg('payment_settings', normalized, { updatedBy: 'founder_admin' });
    }
    return normalized;
  }

  async getLedgerTransactions(): Promise<LedgerTransaction[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.payment_transactions ORDER BY created_at DESC LIMIT 300'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.ledgerTransactions = res.rows.map((r) => ({
          id: String(r.id),
          date: String(r.created_at),
          userId: String(r.user_id || 'member'),
          userEmail: String(r.user_email),
          plan: String(r.plan || 'Prob8 Pro ($199/mo)') as LedgerTransaction['plan'],
          processor: (r.processor as LedgerTransaction['processor']) || 'paypal_ppcp',
          transactionId: r.transaction_id ? String(r.transaction_id) : undefined,
          cohortTag: r.cohort_tag ? String(r.cohort_tag) : 'organic',
          billingCycleNumber: r.billing_cycle_number != null ? Number(r.billing_cycle_number) : 1,
          promoCode: r.promo_code ? String(r.promo_code) : undefined,
          grossUsd: Number(r.gross_usd || 0),
          feeUsd: Number(r.fee_usd || 0),
          netUsd: Number(r.net_usd || 0),
          status: (r.status as LedgerTransaction['status']) || 'paid',
          affiliateCode: r.affiliate_code ? String(r.affiliate_code) : undefined,
          affiliateId: r.affiliate_id ? String(r.affiliate_id) : undefined,
          commissionStatus: (r.commission_status as LedgerTransaction['commissionStatus']) || 'none',
          commissionUsd: r.commission_usd != null ? Number(r.commission_usd) : 0,
          externalOrderId: r.external_order_id ? String(r.external_order_id) : undefined,
          refundedAmountUsd: r.refunded_amount_usd != null ? Number(r.refunded_amount_usd) : undefined,
          refundedAt: r.refunded_at ? String(r.refunded_at) : undefined,
          refundReason: r.refund_reason ? String(r.refund_reason) : undefined,
        }));
      }
    }
    return this.data.ledgerTransactions;
  }

  async appendLedgerTransaction(txn: LedgerTransaction): Promise<LedgerTransaction> {
    this.data.ledgerTransactions = [
      txn,
      ...this.data.ledgerTransactions.filter((t) => t.id !== txn.id),
    ];
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.payment_transactions (
           id, user_id, user_email, plan, processor, transaction_id, external_order_id,
           cohort_tag, promo_code, gross_usd, fee_usd, net_usd, status,
           affiliate_code, affiliate_id, commission_status, commission_usd,
           billing_cycle_number, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13,
           $14, $15, $16, $17,
           $18, $19
         )
         ON CONFLICT (processor, transaction_id) WHERE transaction_id IS NOT NULL DO NOTHING`,
        [
          toDeterministicUuid(txn.id),
          txn.userId ? toDeterministicUuid(txn.userId) : null,
          txn.userEmail.toLowerCase(),
          txn.plan,
          txn.processor,
          txn.transactionId || txn.externalOrderId || txn.id,
          txn.externalOrderId || null,
          txn.cohortTag || 'organic',
          txn.promoCode || null,
          txn.grossUsd,
          txn.feeUsd,
          txn.netUsd,
          txn.status,
          txn.affiliateCode || null,
          txn.affiliateId && UUID_REGEX.test(txn.affiliateId) ? txn.affiliateId : null,
          txn.commissionStatus || 'none',
          txn.commissionUsd || 0,
          txn.billingCycleNumber || 1,
          txn.date || new Date().toISOString(),
        ]
      ).catch(() => null);
    }
    return txn;
  }

  async saveLedgerTransactions(txns: LedgerTransaction[]): Promise<LedgerTransaction[]> {
    this.data.ledgerTransactions = txns;
    for (const t of txns) {
      await this.appendLedgerTransaction(t);
    }
    return this.data.ledgerTransactions;
  }

  // --- Partner Portfolios ---
  async getPartnerPortfolios(): Promise<PartnerPortfolio[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.partner_portfolios ORDER BY updated_at DESC LIMIT 100'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        this.data.partnerPortfolios = res.rows.map((r) => ({
          id: String(r.id),
          name: String(r.name),
          description: String(r.description || ''),
          ownerHandle: String(r.owner_handle),
          defaultEquitySplitPct: Number(r.default_equity_split_pct || 50),
          members: Array.isArray(r.members) ? (r.members as PartnerPortfolio['members']) : [],
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        }));
      }
    }
    return this.data.partnerPortfolios;
  }

  async savePartnerPortfolios(items: PartnerPortfolio[]): Promise<PartnerPortfolio[]> {
    this.data.partnerPortfolios = items;
    if (isPostgresConfigured()) {
      for (const p of items) {
        await queryPg(
          `INSERT INTO public.partner_portfolios (id, name, description, owner_handle, default_equity_split_pct, members, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             description = EXCLUDED.description,
             default_equity_split_pct = EXCLUDED.default_equity_split_pct,
             members = EXCLUDED.members,
             updated_at = EXCLUDED.updated_at`,
          [
            p.id,
            p.name,
            p.description,
            p.ownerHandle,
            p.defaultEquitySplitPct,
            JSON.stringify(p.members || []),
            p.createdAt,
            p.updatedAt,
          ]
        ).catch(() => null);
      }
    }
    return this.data.partnerPortfolios;
  }

  // --- Support Tickets ---
  async getSupportTickets(userEmail?: string): Promise<SupportTicket[]> {
    if (isPostgresConfigured()) {
      const res = userEmail
        ? await queryPg<Record<string, unknown>>(
            'SELECT * FROM public.support_tickets WHERE lower(user_email) = $1 ORDER BY updated_at DESC LIMIT 100',
            [userEmail.trim().toLowerCase()]
          ).catch(() => null)
        : await queryPg<Record<string, unknown>>(
            'SELECT * FROM public.support_tickets ORDER BY updated_at DESC LIMIT 200'
          ).catch(() => null);
      if (res && res.rows.length > 0) {
        return res.rows.map((row) => ({
          id: String(row.id),
          userId: String(row.user_id || 'member'),
          userEmail: String(row.user_email),
          userName: String(row.user_name),
          subscriptionTier: (row.subscription_tier as SupportTicket['subscriptionTier']) || 'free',
          category: row.category as SupportTicket['category'],
          subject: String(row.subject),
          message: String(row.message),
          relatedTransactionId: row.related_transaction_id ? String(row.related_transaction_id) : undefined,
          relatedOrderId: row.related_order_id ? String(row.related_order_id) : undefined,
          requestedRefundUsd: row.requested_refund_usd != null ? Number(row.requested_refund_usd) : undefined,
          status: row.status as SupportTicketStatus,
          adminResponse: row.admin_response ? String(row.admin_response) : undefined,
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
          resolvedAt: row.resolved_at ? String(row.resolved_at) : undefined,
        }));
      }
    }
    if (userEmail) {
      const target = userEmail.trim().toLowerCase();
      return this.data.supportTickets.filter((t) => t.userEmail.toLowerCase() === target);
    }
    return this.data.supportTickets;
  }

  async addSupportTicket(ticket: SupportTicket): Promise<SupportTicket> {
    this.data.supportTickets = [
      ticket,
      ...this.data.supportTickets.filter((t) => t.id !== ticket.id),
    ];
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.support_tickets (
           id, user_id, user_email, user_name, subscription_tier, category,
           subject, message, related_transaction_id, related_order_id,
           requested_refund_usd, status, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13, $14
         )
         ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, updated_at = EXCLUDED.updated_at`,
        [
          ticket.id,
          ticket.userId && UUID_REGEX.test(ticket.userId) ? ticket.userId : null,
          ticket.userEmail.toLowerCase(),
          ticket.userName,
          ticket.subscriptionTier,
          ticket.category,
          ticket.subject,
          ticket.message,
          ticket.relatedTransactionId || null,
          ticket.relatedOrderId || null,
          ticket.requestedRefundUsd ?? null,
          ticket.status,
          ticket.createdAt,
          ticket.updatedAt,
        ]
      ).catch(() => null);
    }
    return ticket;
  }

  async updateSupportTicket(
    id: string,
    patch: { status?: SupportTicketStatus; adminResponse?: string }
  ): Promise<SupportTicket | null> {
    const now = new Date().toISOString();
    let updated: SupportTicket | null = null;
    this.data.supportTickets = this.data.supportTickets.map((t) => {
      if (t.id !== id) return t;
      const nextStatus = patch.status || t.status;
      updated = {
        ...t,
        status: nextStatus,
        adminResponse: patch.adminResponse !== undefined ? patch.adminResponse.trim() : t.adminResponse,
        updatedAt: now,
        resolvedAt: nextStatus === 'resolved' || nextStatus === 'refunded' ? t.resolvedAt || now : t.resolvedAt,
      };
      return updated;
    });

    if (isPostgresConfigured()) {
      await queryPg(
        `UPDATE public.support_tickets
         SET status = COALESCE($2, status),
             admin_response = COALESCE($3, admin_response),
             resolved_at = CASE WHEN $2 IN ('resolved', 'refunded') THEN COALESCE(resolved_at, $4) ELSE resolved_at END,
             updated_at = $4
         WHERE id = $1`,
        [id, patch.status || null, patch.adminResponse !== undefined ? patch.adminResponse.trim() : null, now]
      ).catch(() => null);
    }
    return updated;
  }

  async buildBootstrapPayload(userEmail?: string): Promise<Record<string, unknown>> {
    const isAdmin = Boolean(userEmail && userEmail.trim().toLowerCase() === FOUNDER_ADMIN_EMAIL);
    const [
      users,
      promoCodes,
      affiliates,
      customIntegrations,
      paymentSettings,
      ledgerTransactions,
      stagedBatches,
      partnerPortfolios,
      integrationRequests,
      supportTickets,
      workspace,
    ] = await Promise.all([
      isAdmin ? this.getUsers() : Promise.resolve([]),
      this.getPromoCodes(),
      this.getAffiliates(),
      isAdmin ? this.getCustomIntegrations() : Promise.resolve([]),
      this.getPaymentSettings(),
      isAdmin
        ? this.getLedgerTransactions()
        : this.getLedgerTransactions().then((all) =>
            userEmail
              ? all.filter((t) => t.userEmail.toLowerCase() === userEmail.trim().toLowerCase())
              : []
          ),
      isAdmin ? this.getStagedBatches() : Promise.resolve([]),
      this.getPartnerPortfolios(),
      this.getIntegrationRequests(),
      userEmail ? this.getSupportTickets(isAdmin ? undefined : userEmail) : Promise.resolve([]),
      userEmail ? this.getWorkspace(userEmail) : Promise.resolve(null),
    ]);

    return {
      ok: true,
      users,
      promoCodes,
      affiliates,
      customIntegrations,
      paymentSettings,
      ledgerTransactions,
      stagedBatches,
      partnerPortfolios,
      integrationRequests,
      supportTickets,
      workspace,
      persistenceMode: isPostgresConfigured() ? 'enterprise_postgresql_pg' : 'memory_preview_mode',
    };
  }

  // --- Notifications, County Portals, Court Minutes, Dockets & Change History ---
  async addUserNotification(
    note: Omit<UserNotificationRecord, 'id' | 'createdAt' | 'isRead'> & { userEmail?: string }
  ): Promise<UserNotificationRecord> {
    const created: UserNotificationRecord = {
      id: toDeterministicUuid(`note:${note.userId}:${note.title}:${Date.now()}:${crypto.randomBytes(3).toString('hex')}`),
      userId: note.userId,
      propertyId: note.propertyId,
      category: note.category,
      title: note.title,
      message: note.message,
      highlightField: note.highlightField,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    this.data.notifications = [created, ...this.data.notifications].slice(0, 500);
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.user_notifications (
           id, user_id, user_email, property_id, category, title, message, highlight_field, is_read, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, $9)`,
        [
          created.id,
          UUID_REGEX.test(created.userId) ? created.userId : null,
          (note.userEmail || created.userId).toLowerCase(),
          created.propertyId && UUID_REGEX.test(created.propertyId) ? created.propertyId : null,
          created.category,
          created.title,
          created.message,
          created.highlightField || null,
          created.createdAt,
        ]
      ).catch(() => null);
    }
    return created;
  }

  async getUserNotifications(userEmail: string, limit = 60): Promise<UserNotificationRecord[]> {
    const target = userEmail.trim().toLowerCase();
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        `SELECT * FROM public.user_notifications WHERE lower(coalesce(user_email, '')) = $1 OR user_email IS NULL ORDER BY created_at DESC LIMIT $2`,
        [target, Math.min(200, limit)]
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        return res.rows.map((r) => ({
          id: String(r.id),
          userId: String(r.user_email || r.user_id || target),
          propertyId: r.property_id ? String(r.property_id) : undefined,
          category: (r.category as UserNotificationRecord['category']) || 'property_diff',
          title: String(r.title),
          message: String(r.message),
          highlightField: r.highlight_field ? String(r.highlight_field) : undefined,
          isRead: Boolean(r.is_read),
          createdAt: String(r.created_at),
        }));
      }
    }
    return this.data.notifications.filter((n) => n.userId.toLowerCase() === target).slice(0, limit);
  }

  async markNotificationRead(userEmail: string, notificationId?: string): Promise<number> {
    const target = userEmail.trim().toLowerCase();
    let updated = 0;
    for (const n of this.data.notifications) {
      if (n.userId.toLowerCase() !== target) continue;
      if (notificationId && n.id !== notificationId) continue;
      if (!n.isRead) {
        n.isRead = true;
        updated += 1;
      }
    }
    if (isPostgresConfigured()) {
      if (notificationId) {
        await queryPg(
          'UPDATE public.user_notifications SET is_read = TRUE WHERE lower(coalesce(user_email, \'\')) = $1 AND id = $2',
          [target, notificationId]
        ).catch(() => null);
      } else {
        await queryPg(
          'UPDATE public.user_notifications SET is_read = TRUE WHERE lower(coalesce(user_email, \'\')) = $1',
          [target]
        ).catch(() => null);
      }
    }
    return updated;
  }

  async getDocketDocumentsForTriage(statusFilter?: 'needs_triage' | 'auto_parsed' | 'triaged') {
    if (isPostgresConfigured()) {
      const sql = statusFilter
        ? 'SELECT * FROM public.docket_documents WHERE triage_status = $1 ORDER BY created_at DESC LIMIT 200'
        : 'SELECT * FROM public.docket_documents ORDER BY CASE WHEN triage_status = \'needs_triage\' THEN 0 ELSE 1 END, created_at DESC LIMIT 200';
      const res = await queryPg<Record<string, unknown>>(sql, statusFilter ? [statusFilter] : []).catch(() => null);
      if (res) {
        return res.rows.map((r) => ({
          id: String(r.id),
          propertyId: r.property_id ? String(r.property_id) : undefined,
          stateCode: String(r.state_code),
          countyName: String(r.county_name),
          caseNumber: String(r.case_number),
          title: String(r.document_title),
          documentType: (r.document_type as DocketDocumentRecord['documentType']) || 'probate_filing',
          filedDate: r.filed_date ? String(r.filed_date) : undefined,
          sourceUrl: r.source_url ? String(r.source_url) : undefined,
          sha256: String(r.sha256_hash),
          extractionMethod: (r.extraction_method as DocketDocumentRecord['extractionMethod']) || 'deterministic_pdf',
          ocrConfidence: Number(r.ocr_confidence || 0),
          extractedTextSnippet: r.extracted_text ? String(r.extracted_text) : undefined,
          triageStatus: (String(r.triage_status || 'auto_parsed') as 'auto_parsed' | 'needs_triage' | 'triaged'),
        }));
      }
    }
    return this.data.docketDocuments
      .map((d) => ({
        ...d,
        triageStatus: (d.triageStatus || 'auto_parsed') as 'auto_parsed' | 'needs_triage' | 'triaged',
      }))
      .filter((d) => !statusFilter || d.triageStatus === statusFilter)
      .slice(0, 200);
  }

  async resolveDocketDocumentTriage(
    sha256: string,
    patch: { propertyId?: string; caseNumber?: string; title?: string; extractedTextSnippet?: string }
  ): Promise<boolean> {
    let found = false;
    for (const d of this.data.docketDocuments) {
      if (d.sha256.toLowerCase() !== sha256.toLowerCase()) continue;
      d.triageStatus = 'triaged';
      if (patch.propertyId) d.propertyId = patch.propertyId;
      if (patch.caseNumber) d.caseNumber = patch.caseNumber;
      if (patch.title) d.title = patch.title;
      if (patch.extractedTextSnippet) d.extractedTextSnippet = patch.extractedTextSnippet;
      found = true;
    }
    if (isPostgresConfigured()) {
      const res = await queryPg(
        `UPDATE public.docket_documents
         SET triage_status = 'triaged',
             property_id = COALESCE($2, property_id),
             case_number = COALESCE($3, case_number),
             document_title = COALESCE($4, document_title),
             extracted_text = COALESCE($5, extracted_text)
         WHERE lower(sha256_hash) = lower($1)`,
        [
          sha256,
          patch.propertyId && UUID_REGEX.test(patch.propertyId) ? patch.propertyId : null,
          patch.caseNumber || null,
          patch.title || null,
          patch.extractedTextSnippet || null,
        ]
      ).catch(() => null);
      if (res && (res.rowCount || 0) > 0) found = true;
    }
    return found;
  }

  getBrainVaultNodes(scope?: string): BrainVaultNodeInput[] {
    return scope
      ? this.data.brainVaultNodes.filter((n) => n.vaultScope === scope)
      : [...this.data.brainVaultNodes];
  }

  async upsertCountyPortals(portals: CountyPortalRecord[]): Promise<void> {
    if (portals.length === 0) return;
    const byId = new Map(this.data.countyPortals.map((p) => [p.id, p]));
    for (const p of portals) byId.set(p.id, p);
    this.data.countyPortals = Array.from(byId.values());
    if (isPostgresConfigured()) {
      for (const p of portals.slice(0, 500)) {
        await queryPg(
          `INSERT INTO public.county_portals (
             id, fips, state_code, county_name, timezone, adapter_type, is_fee_state,
             free_workaround_strategy, probate_search_url, assessor_gis_url, public_notice_url,
             crawl_enabled, last_crawled_at, last_status, active_listings_count
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           ON CONFLICT (state_code, county_name) DO UPDATE SET
             probate_search_url = EXCLUDED.probate_search_url,
             last_crawled_at = COALESCE(EXCLUDED.last_crawled_at, public.county_portals.last_crawled_at),
             last_status = EXCLUDED.last_status,
             active_listings_count = EXCLUDED.active_listings_count,
             updated_at = NOW()`,
          [
            p.id,
            p.fips || null,
            p.stateCode,
            p.countyName,
            p.timezone,
            p.adapterType,
            p.isFeeState,
            p.freeWorkaroundStrategy || null,
            p.probateSearchUrl,
            p.assessorGisUrl || null,
            p.publicNoticeUrl || null,
            p.crawlEnabled,
            p.lastCrawledAt || null,
            p.lastStatus,
            p.activeListingsCount,
          ]
        ).catch(() => null);
      }
    }
  }

  async getCountyPortals(stateCode?: string): Promise<CountyPortalRecord[]> {
    const filterState = stateCode?.trim().toUpperCase();
    if (isPostgresConfigured()) {
      const sql = filterState
        ? 'SELECT * FROM public.county_portals WHERE state_code = $1 ORDER BY county_name ASC'
        : 'SELECT * FROM public.county_portals ORDER BY state_code ASC, county_name ASC';
      const res = await queryPg<{
        id: string;
        fips: string | null;
        state_code: string;
        county_name: string;
        timezone: CountyPortalRecord['timezone'];
        adapter_type: string;
        is_fee_state: boolean;
        free_workaround_strategy: string | null;
        probate_search_url: string;
        assessor_gis_url: string | null;
        public_notice_url: string | null;
        crawl_enabled: boolean;
        last_crawled_at: string | null;
        last_status: string;
        active_listings_count: number;
      }>(sql, filterState ? [filterState] : []);
      if (res) {
        return res.rows.map((r) => ({
          id: r.id,
          fips: r.fips || undefined,
          stateCode: r.state_code,
          countyName: r.county_name,
          timezone: r.timezone,
          adapterType: r.adapter_type,
          isFeeState: Boolean(r.is_fee_state),
          freeWorkaroundStrategy: r.free_workaround_strategy || undefined,
          probateSearchUrl: r.probate_search_url,
          assessorGisUrl: r.assessor_gis_url || undefined,
          publicNoticeUrl: r.public_notice_url || undefined,
          crawlEnabled: Boolean(r.crawl_enabled),
          lastCrawledAt: r.last_crawled_at ? String(r.last_crawled_at) : undefined,
          lastStatus: r.last_status,
          activeListingsCount: Number(r.active_listings_count || 0),
        }));
      }
    }
    return filterState
      ? this.data.countyPortals.filter((p) => p.stateCode === filterState)
      : [...this.data.countyPortals];
  }

  /**
   * Counts paying non-admin subscribers (used to keep courthouse sync dormant at $0
   * until activePaidCount >= 1).
   */
  async getActivePaidSubscriberCount(): Promise<number> {
    const [users, txns] = await Promise.all([this.getUsers(), this.getLedgerTransactions()]);
    const paidEmails = new Set<string>();

    for (const u of users) {
      const email = u.email.toLowerCase();
      if (email === FOUNDER_ADMIN_EMAIL.toLowerCase()) continue;
      if (u.subscriptionTier === 'pro' || u.subscriptionTier === 'vip_lifetime') {
        paidEmails.add(email);
      }
    }
    for (const t of txns) {
      const email = (t.userEmail || '').toLowerCase();
      if (!email || email === FOUNDER_ADMIN_EMAIL.toLowerCase()) continue;
      if (t.status === 'paid' && Number(t.grossUsd || 0) > 0) {
        paidEmails.add(email);
      }
    }
    return paidEmails.size;
  }

  async appendCourtMinutes(
    items: Array<CourtMinuteRecord & { propertyId?: string; stateCode: string; countyName: string; caseNumber: string }>
  ): Promise<void> {
    if (items.length === 0) return;
    this.data.courtMinutes = [...items, ...this.data.courtMinutes].slice(0, 2000);
    if (isPostgresConfigured()) {
      for (const m of items) {
        await queryPg(
          `INSERT INTO public.court_minutes (
             property_id, state_code, county_name, case_number, minute_date, event_title, event_description, judge_or_clerk, source_url, sha256_hash
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (state_code, county_name, case_number, sha256_hash) DO NOTHING`,
          [
            m.propertyId ? toDeterministicUuid(m.propertyId) : null,
            m.stateCode,
            m.countyName,
            m.caseNumber,
            m.date.slice(0, 10),
            m.title,
            m.description,
            m.judgeOrClerk || null,
            m.sourceUrl || null,
            m.sha256,
          ]
        ).catch(() => null);
      }
    }
  }

  async appendDocketDocuments(
    docs: Array<DocketDocumentRecord & { propertyId?: string; stateCode: string; countyName: string; caseNumber: string; triageStatus?: string }>
  ): Promise<void> {
    if (docs.length === 0) return;
    this.data.docketDocuments = [...docs, ...this.data.docketDocuments].slice(0, 2000);
    if (isPostgresConfigured()) {
      for (const d of docs) {
        await queryPg(
          `INSERT INTO public.docket_documents (
             property_id, state_code, county_name, case_number, document_title, document_type,
             filed_date, source_url, sha256_hash, extraction_method, ocr_confidence, extracted_text, triage_status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (state_code, county_name, case_number, sha256_hash) DO NOTHING`,
          [
            d.propertyId ? toDeterministicUuid(d.propertyId) : null,
            d.stateCode,
            d.countyName,
            d.caseNumber,
            d.title,
            d.documentType,
            d.filedDate ? d.filedDate.slice(0, 10) : null,
            d.sourceUrl || null,
            d.sha256,
            d.extractionMethod,
            d.ocrConfidence,
            d.extractedTextSnippet || null,
            d.triageStatus || 'auto_parsed',
          ]
        ).catch(() => null);
      }
    }
  }

  async appendPropertyChangeEvents(events: PropertyChangeEvent[]): Promise<void> {
    if (events.length === 0) return;
    this.data.propertyChangeHistory = [...events, ...this.data.propertyChangeHistory].slice(0, 3000);
    if (isPostgresConfigured()) {
      for (const ev of events) {
        await queryPg(
          `INSERT INTO public.property_change_history (
             property_id, case_number, change_type, field_name, previous_value, next_value, summary, source_label, detected_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            ev.propertyId ? toDeterministicUuid(ev.propertyId) : null,
            ev.caseNumber,
            ev.changeType,
            ev.fieldName,
            ev.previousValue || null,
            ev.nextValue || null,
            ev.summary,
            ev.sourceLabel,
            ev.detectedAt,
          ]
        ).catch(() => null);
      }
    }
  }

  // --- Second Brain Vaults, Legal Acceptances, Compliance Rules & Privacy ---
  async upsertBrainVaultNode(node: BrainVaultNodeInput): Promise<string> {
    const id = node.id || toDeterministicUuid(node.vaultPath);
    const enriched = { ...node, id };
    const idx = this.data.brainVaultNodes.findIndex((n) => n.vaultPath === node.vaultPath);
    if (idx >= 0) this.data.brainVaultNodes[idx] = enriched;
    else this.data.brainVaultNodes.unshift(enriched);

    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.brain_vault_nodes (
           id, vault_scope, owner_user_id, property_id, vault_path, slug, title, node_type,
           state_code, county_name, timezone, frontmatter, markdown_body, tags, content_sha256, lint_status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16)
         ON CONFLICT (vault_path) DO UPDATE SET
           title = EXCLUDED.title,
           frontmatter = EXCLUDED.frontmatter,
           markdown_body = EXCLUDED.markdown_body,
           tags = EXCLUDED.tags,
           content_sha256 = EXCLUDED.content_sha256,
           lint_status = EXCLUDED.lint_status,
           updated_at = NOW()`,
        [
          id,
          node.vaultScope,
          node.ownerUserId && UUID_REGEX.test(node.ownerUserId) ? node.ownerUserId : null,
          node.propertyId ? toDeterministicUuid(node.propertyId) : null,
          node.vaultPath,
          node.slug,
          node.title,
          node.nodeType,
          node.stateCode || null,
          node.countyName || null,
          node.timezone || null,
          JSON.stringify(node.frontmatter || {}),
          node.markdownBody,
          node.tags || [],
          node.contentSha256,
          node.lintStatus || 'healthy',
        ]
      ).catch(() => null);
    }
    return id;
  }

  async addBrainVaultEdge(sourceNodeId: string, targetNodeId: string, edgeType: string, weight = 1.0): Promise<void> {
    this.data.brainVaultEdges.push({ sourceNodeId, targetNodeId, edgeType, weight });
    if (isPostgresConfigured() && UUID_REGEX.test(sourceNodeId) && UUID_REGEX.test(targetNodeId)) {
      await queryPg(
        `INSERT INTO public.brain_vault_edges (source_node_id, target_node_id, edge_type, weight)
         VALUES ($1,$2,$3,$4) ON CONFLICT (source_node_id, target_node_id, edge_type) DO NOTHING`,
        [sourceNodeId, targetNodeId, edgeType, weight]
      ).catch(() => null);
    }
  }

  async addBrainRawArtifact(artifact: {
    vaultScope: string;
    propertyId?: string;
    artifactType: string;
    sourceUrl?: string;
    storagePath: string;
    sha256Hash: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const rec = { ...artifact, id: toDeterministicUuid(`${artifact.storagePath}:${artifact.sha256Hash}`), capturedAt: new Date().toISOString() };
    this.data.brainRawArtifacts.unshift(rec);
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.brain_raw_artifacts (id, vault_scope, property_id, artifact_type, source_url, storage_path, sha256_hash, metadata, captured_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) ON CONFLICT (id) DO NOTHING`,
        [
          rec.id,
          rec.vaultScope,
          rec.propertyId ? toDeterministicUuid(rec.propertyId) : null,
          rec.artifactType,
          rec.sourceUrl || null,
          rec.storagePath,
          rec.sha256Hash,
          JSON.stringify(rec.metadata || {}),
          rec.capturedAt,
        ]
      ).catch(() => null);
    }
  }

  async upsertComplianceStateRules(rules: ComplianceStateRuleRecord[]): Promise<void> {
    const byCode = new Map(this.data.complianceStateRules.map((r) => [r.stateCode, r]));
    for (const r of rules) byCode.set(r.stateCode, r);
    this.data.complianceStateRules = Array.from(byCode.values());
    if (isPostgresConfigured()) {
      for (const r of rules) {
        await queryPg(
          `INSERT INTO public.compliance_state_rules (
             state_code, state_name, timezone, calling_curfew_start, calling_curfew_end,
             sunday_calls_prohibited, max_calls_per_24h, state_privacy_act, biometric_privacy_act,
             privacy_opt_out_mandated, wholesaling_disclosure_required, bereavement_buffer_days,
             contract_rescission_clause, probate_administration_note, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
           ON CONFLICT (state_code) DO UPDATE SET
             calling_curfew_start = EXCLUDED.calling_curfew_start,
             calling_curfew_end = EXCLUDED.calling_curfew_end,
             sunday_calls_prohibited = EXCLUDED.sunday_calls_prohibited,
             max_calls_per_24h = EXCLUDED.max_calls_per_24h,
             state_privacy_act = EXCLUDED.state_privacy_act,
             privacy_opt_out_mandated = EXCLUDED.privacy_opt_out_mandated,
             wholesaling_disclosure_required = EXCLUDED.wholesaling_disclosure_required,
             updated_at = NOW()`,
          [
            r.stateCode,
            r.stateName,
            r.timezone,
            r.callingCurfewStart,
            r.callingCurfewEnd,
            r.sundayCallsProhibited,
            r.maxCallsPer24h ?? null,
            r.statePrivacyAct,
            r.biometricPrivacyAct || null,
            r.privacyOptOutMandated,
            r.wholesalingDisclosureRequired,
            r.bereavementBufferDays,
            r.contractRescissionClause,
            r.probateAdministrationNote,
          ]
        ).catch(() => null);
      }
    }
  }

  async addPrivacyOptOutRequest(req: Omit<PrivacyOptOutRequest, 'id' | 'createdAt'>): Promise<PrivacyOptOutRequest> {
    const created: PrivacyOptOutRequest = {
      ...req,
      id: toDeterministicUuid(`dsar:${req.requesterEmail}:${req.requestType}:${Date.now()}`),
      createdAt: new Date().toISOString(),
    };
    this.data.privacyOptOutRequests.unshift(created);
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.privacy_opt_out_requests (
           id, requester_email, state_code, request_type, target_phone_or_address, status, notes, created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          created.id,
          created.requesterEmail.toLowerCase(),
          created.stateCode,
          created.requestType,
          created.targetPhoneOrAddress || null,
          created.status,
          created.notes || null,
          created.createdAt,
        ]
      ).catch(() => null);
    }
    return created;
  }

  async recordLegalAcceptance(entry: Omit<LegalAcceptanceRecord, 'id' | 'acceptedAt'>): Promise<LegalAcceptanceRecord> {
    const rec: LegalAcceptanceRecord = {
      ...entry,
      id: toDeterministicUuid(`legal:${entry.userEmail}:${entry.agreementType}:${entry.versionHash}:${Date.now()}`),
      acceptedAt: new Date().toISOString(),
    };
    this.data.legalAcceptances.unshift(rec);
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.legal_acceptances (id, user_email, agreement_type, state_code, version_hash, ip_address, user_agent, accepted_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          rec.id,
          rec.userEmail.toLowerCase(),
          rec.agreementType,
          rec.stateCode,
          rec.versionHash,
          rec.ipAddress || null,
          rec.userAgent || null,
          rec.acceptedAt,
        ]
      ).catch(() => null);
    }
    return rec;
  }

  async getComplianceStateRules(): Promise<ComplianceStateRuleRecord[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<{
        state_code: string;
        state_name: string;
        timezone: 'ET' | 'CT' | 'MT' | 'PT';
        calling_curfew_start: string;
        calling_curfew_end: string;
        sunday_calls_prohibited: boolean;
        max_calls_per_24h: number | null;
        state_privacy_act: string;
        biometric_privacy_act: string | null;
        privacy_opt_out_mandated: boolean;
        wholesaling_disclosure_required: boolean;
        bereavement_buffer_days: number;
        contract_rescission_clause: string;
        probate_administration_note: string;
      }>('SELECT * FROM public.compliance_state_rules ORDER BY state_code ASC');
      if (res && res.rows.length > 0) {
        return res.rows.map((r) => ({
          stateCode: r.state_code,
          stateName: r.state_name,
          timezone: r.timezone,
          callingCurfewStart: r.calling_curfew_start,
          callingCurfewEnd: r.calling_curfew_end,
          sundayCallsProhibited: Boolean(r.sunday_calls_prohibited),
          maxCallsPer24h: r.max_calls_per_24h,
          statePrivacyAct: r.state_privacy_act,
          biometricPrivacyAct: r.biometric_privacy_act,
          privacyOptOutMandated: Boolean(r.privacy_opt_out_mandated),
          wholesalingDisclosureRequired: Boolean(r.wholesaling_disclosure_required),
          bereavementBufferDays: Number(r.bereavement_buffer_days || 14),
          contractRescissionClause: r.contract_rescission_clause,
          probateAdministrationNote: r.probate_administration_note,
        }));
      }
    }
    return [...this.data.complianceStateRules];
  }

  async getPrivacyOptOutRequests(requesterEmail?: string): Promise<PrivacyOptOutRequest[]> {
    const cleanEmail = requesterEmail?.trim().toLowerCase();
    if (isPostgresConfigured()) {
      const sql = cleanEmail
        ? 'SELECT * FROM public.privacy_opt_out_requests WHERE LOWER(requester_email) = $1 ORDER BY created_at DESC LIMIT 200'
        : 'SELECT * FROM public.privacy_opt_out_requests ORDER BY created_at DESC LIMIT 200';
      const res = await queryPg<{
        id: string;
        requester_email: string;
        state_code: string;
        request_type: PrivacyOptOutRequest['requestType'];
        target_phone_or_address: string | null;
        status: PrivacyOptOutRequest['status'];
        notes: string | null;
        created_at: string;
        resolved_at: string | null;
      }>(sql, cleanEmail ? [cleanEmail] : []);
      if (res) {
        return res.rows.map((r) => ({
          id: r.id,
          requesterEmail: r.requester_email,
          stateCode: r.state_code,
          requestType: r.request_type,
          targetPhoneOrAddress: r.target_phone_or_address || undefined,
          status: r.status,
          notes: r.notes || undefined,
          createdAt: String(r.created_at),
          resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
        }));
      }
    }
    return cleanEmail
      ? this.data.privacyOptOutRequests.filter((r) => r.requesterEmail.toLowerCase() === cleanEmail)
      : [...this.data.privacyOptOutRequests];
  }

  async getLegalAcceptances(userEmail?: string): Promise<LegalAcceptanceRecord[]> {
    const cleanEmail = userEmail?.trim().toLowerCase();
    if (isPostgresConfigured()) {
      const sql = cleanEmail
        ? 'SELECT * FROM public.legal_acceptances WHERE LOWER(user_email) = $1 ORDER BY accepted_at DESC LIMIT 100'
        : 'SELECT * FROM public.legal_acceptances ORDER BY accepted_at DESC LIMIT 200';
      const res = await queryPg<{
        id: string;
        user_email: string;
        agreement_type: LegalAcceptanceRecord['agreementType'];
        state_code: string;
        version_hash: string;
        ip_address: string | null;
        user_agent: string | null;
        accepted_at: string;
      }>(sql, cleanEmail ? [cleanEmail] : []);
      if (res) {
        return res.rows.map((r) => ({
          id: r.id,
          userEmail: r.user_email,
          agreementType: r.agreement_type,
          stateCode: r.state_code,
          versionHash: r.version_hash,
          ipAddress: r.ip_address || undefined,
          userAgent: r.user_agent || undefined,
          acceptedAt: String(r.accepted_at),
        }));
      }
    }
    return cleanEmail
      ? this.data.legalAcceptances.filter((r) => r.userEmail.toLowerCase() === cleanEmail)
      : [...this.data.legalAcceptances];
  }

  async recordSearchTelemetry(ev: {
    userEmail?: string;
    queryText: string;
    resolvedState?: string;
    resolvedCounty?: string;
    resultsCount: number;
    latencyMs: number;
  }): Promise<void> {
    const rec = {
      id: toDeterministicUuid(`search:${ev.queryText}:${Date.now()}:${crypto.randomUUID()}`),
      ...ev,
      createdAt: new Date().toISOString(),
    };
    this.data.telemetrySearchEvents = [rec, ...this.data.telemetrySearchEvents].slice(0, 500);
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.telemetry_search_events (id, user_email, query_text, resolved_state, resolved_county, results_count, latency_ms, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          rec.id,
          rec.userEmail || null,
          rec.queryText,
          rec.resolvedState || null,
          rec.resolvedCounty || null,
          rec.resultsCount,
          rec.latencyMs,
          rec.createdAt,
        ]
      ).catch(() => null);
    }
  }

  async getSearchTelemetrySummary(): Promise<{ dailySearches: number; totalSearches: number }> {
    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    if (isPostgresConfigured()) {
      const res = await queryPg<{ daily_cnt: string; total_cnt: string }>(
        `SELECT
           COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::text AS daily_cnt,
           COUNT(*)::text AS total_cnt
         FROM public.telemetry_search_events`
      ).catch(() => null);
      if (res && res.rows[0]) {
        return {
          dailySearches: Number(res.rows[0].daily_cnt || 0),
          totalSearches: Number(res.rows[0].total_cnt || 0),
        };
      }
    }
    const events = this.data.telemetrySearchEvents || [];
    const dailySearches = events.filter((e) => {
      const ts = Date.parse(e.createdAt);
      return Number.isFinite(ts) && ts >= cutoffMs;
    }).length;
    return { dailySearches, totalSearches: events.length };
  }

  async saveAgentApiKey(rec: AgentApiKeyRecord & { keyHash: string; userEmail?: string }): Promise<void> {
    this.data.agentApiKeys = [rec, ...this.data.agentApiKeys.filter((k) => k.id !== rec.id)];
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.agent_api_keys (id, user_id, user_email, label, key_prefix, key_hash, scopes, rate_limit_rpm, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (key_hash) DO NOTHING`,
        [
          toDeterministicUuid(rec.id),
          UUID_REGEX.test(rec.userId) ? rec.userId : null,
          rec.userEmail || null,
          rec.label,
          rec.keyPrefix,
          rec.keyHash,
          rec.scopes,
          rec.rateLimitRpm,
          rec.createdAt,
        ]
      ).catch(() => null);
    }
  }

  async recordAffiliateAttributionAndCommission(params: {
    attribution?: { affiliateId?: string; referralCode: string; eventType: string; referredUserEmail?: string; amountUsd?: number };
    commission?: AffiliateCommissionLedgerEntry;
  }): Promise<void> {
    if (params.attribution) {
      const a = params.attribution;
      const rec = {
        id: toDeterministicUuid(`attr:${a.referralCode}:${a.eventType}:${Date.now()}:${crypto.randomUUID()}`),
        affiliateId: a.affiliateId,
        referralCode: a.referralCode,
        eventType: a.eventType,
        referredUserEmail: a.referredUserEmail,
        amountUsd: a.amountUsd || 0,
        createdAt: new Date().toISOString(),
      };
      this.data.affiliateAttributionEvents.unshift(rec);
      if (isPostgresConfigured()) {
        await queryPg(
          `INSERT INTO public.affiliate_attribution_events (id, affiliate_id, referral_code, event_type, referred_user_email, amount_usd, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            rec.id,
            rec.affiliateId && UUID_REGEX.test(rec.affiliateId) ? rec.affiliateId : null,
            rec.referralCode,
            rec.eventType,
            rec.referredUserEmail || null,
            rec.amountUsd,
            rec.createdAt,
          ]
        ).catch(() => null);
      }
    }
    if (params.commission) {
      const c = params.commission;
      this.data.affiliateCommissionLedger.unshift(c);
      if (isPostgresConfigured()) {
        await queryPg(
          `INSERT INTO public.affiliate_commission_ledger (
             id, affiliate_id, affiliate_code, referred_user_id, payment_provider, external_transaction_id,
             cohort_tag, billing_cycle_number, gross_usd, commission_rate_pct, commission_usd,
             commission_status, matured_at, created_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           ON CONFLICT (payment_provider, external_transaction_id) DO NOTHING`,
          [
            toDeterministicUuid(c.id),
            toDeterministicUuid(c.affiliateId),
            c.affiliateCode,
            toDeterministicUuid(c.referredUserId),
            c.paymentProvider,
            c.externalTransactionId,
            c.cohortTag,
            c.billingCycleNumber,
            c.grossUsd,
            c.commissionRatePct,
            c.commissionUsd,
            c.commissionStatus,
            c.maturedAt,
            c.createdAt,
          ]
        ).catch(() => null);
      }
    }
  }

  async hasProcessedWebhook(paymentProvider: string, transactionId: string): Promise<boolean> {
    if (!transactionId) return false;
    if (isPostgresConfigured()) {
      const res = await queryPg<{ id: string }>(
        'SELECT id FROM public.webhook_events WHERE payment_provider = $1 AND transaction_id = $2 LIMIT 1',
        [paymentProvider, transactionId]
      ).catch(() => null);
      if (res && res.rows.length > 0) return true;
    }
    return this.data.webhookEvents.some(
      (evt) => evt.paymentProvider === paymentProvider && evt.transactionId === transactionId
    );
  }

  async getCommissionLedger(): Promise<AffiliateCommissionLedgerEntry[]> {
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.affiliate_commission_ledger ORDER BY created_at DESC LIMIT 500'
      ).catch(() => null);
      if (res && res.rows.length > 0) {
        return res.rows.map((r) => ({
          id: String(r.id),
          affiliateId: String(r.affiliate_id),
          affiliateCode: String(r.affiliate_code),
          referredUserId: String(r.referred_user_id),
          paymentProvider: String(r.payment_provider) as AffiliateCommissionLedgerEntry['paymentProvider'],
          externalTransactionId: String(r.external_transaction_id),
          cohortTag: String(r.cohort_tag || 'organic'),
          billingCycleNumber: Number(r.billing_cycle_number || 1),
          grossUsd: Number(r.gross_usd || 0),
          commissionRatePct: Number(r.commission_rate_pct || 0),
          commissionUsd: Number(r.commission_usd || 0),
          commissionStatus: String(r.commission_status || 'pending') as AffiliateCommissionLedgerEntry['commissionStatus'],
          maturedAt: String(r.matured_at),
          createdAt: String(r.created_at),
        }));
      }
    }
    return this.data.affiliateCommissionLedger;
  }

  async updateCommissionStatus(
    id: string,
    nextStatus: AffiliateCommissionLedgerEntry['commissionStatus']
  ): Promise<AffiliateCommissionLedgerEntry | null> {
    const idx = this.data.affiliateCommissionLedger.findIndex(
      (c) => c.id === id || toDeterministicUuid(c.id) === id
    );
    let updated: AffiliateCommissionLedgerEntry | null = null;
    if (idx >= 0) {
      this.data.affiliateCommissionLedger[idx] = {
        ...this.data.affiliateCommissionLedger[idx],
        commissionStatus: nextStatus,
      };
      updated = this.data.affiliateCommissionLedger[idx];
    }
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        `UPDATE public.affiliate_commission_ledger
         SET commission_status = $2, updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [toDeterministicUuid(id), nextStatus]
      ).catch(() => null);
      if (res && res.rows[0] && !updated) {
        const r = res.rows[0];
        updated = {
          id: String(r.id),
          affiliateId: String(r.affiliate_id),
          affiliateCode: String(r.affiliate_code),
          referredUserId: String(r.referred_user_id),
          paymentProvider: String(r.payment_provider) as AffiliateCommissionLedgerEntry['paymentProvider'],
          externalTransactionId: String(r.external_transaction_id),
          cohortTag: String(r.cohort_tag || 'organic'),
          billingCycleNumber: Number(r.billing_cycle_number || 1),
          grossUsd: Number(r.gross_usd || 0),
          commissionRatePct: Number(r.commission_rate_pct || 0),
          commissionUsd: Number(r.commission_usd || 0),
          commissionStatus: String(r.commission_status || nextStatus) as AffiliateCommissionLedgerEntry['commissionStatus'],
          maturedAt: String(r.matured_at),
          createdAt: String(r.created_at),
        };
      }
    }
    return updated;
  }

  async reverseCommissionByExternalTxn(paymentProvider: string, transactionId: string): Promise<number> {
    let count = 0;
    for (const c of this.data.affiliateCommissionLedger) {
      if (c.paymentProvider === paymentProvider && c.externalTransactionId === transactionId && c.commissionStatus !== 'reversed') {
        c.commissionStatus = 'reversed';
        count++;
      }
    }
    if (isPostgresConfigured()) {
      const res = await queryPg(
        `UPDATE public.affiliate_commission_ledger
         SET commission_status = 'reversed', updated_at = NOW()
         WHERE payment_provider = $1 AND external_transaction_id = $2 AND commission_status <> 'reversed'`,
        [paymentProvider, transactionId]
      ).catch(() => null);
      if (res?.rowCount) count = Math.max(count, res.rowCount);
    }
    return count;
  }

  async recordBillingInvoiceWebhookAndEmail(params: {
    invoice?: { invoiceNumber: string; userEmail: string; planLabel: string; cohortTag: string; lockedPlanPrice: number; totalUsd: number; stateCode?: string; status: string };
    webhook?: WebhookEventRecord;
    email?: { recipientEmail: string; subject: string; textBody: string; category: string };
  }): Promise<void> {
    if (params.invoice) {
      const inv = {
        id: toDeterministicUuid(`inv:${params.invoice.invoiceNumber}`),
        ...params.invoice,
        issuedAt: new Date().toISOString(),
      };
      this.data.billingInvoices.unshift(inv);
      if (isPostgresConfigured()) {
        await queryPg(
          `INSERT INTO public.billing_invoices (id, invoice_number, user_email, plan_label, cohort_tag, locked_plan_price, subtotal_usd, total_usd, state_code, status, issued_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (invoice_number) DO NOTHING`,
          [
            inv.id,
            inv.invoiceNumber,
            inv.userEmail.toLowerCase(),
            inv.planLabel,
            inv.cohortTag,
            inv.lockedPlanPrice,
            inv.totalUsd,
            inv.totalUsd,
            inv.stateCode || null,
            inv.status,
            inv.issuedAt,
          ]
        ).catch(() => null);
      }
    }
    if (params.webhook) {
      const wh = params.webhook;
      this.data.webhookEvents.unshift(wh);
      if (isPostgresConfigured()) {
        await queryPg(
          `INSERT INTO public.webhook_events (id, payment_provider, transaction_id, event_type, external_customer_id, cohort_tag, payload_sha256, processing_status, processed_at, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (payment_provider, transaction_id) DO NOTHING`,
          [
            toDeterministicUuid(wh.id),
            wh.paymentProvider,
            wh.transactionId,
            wh.eventType,
            wh.externalCustomerId || null,
            wh.cohortTag,
            wh.payloadSha256,
            wh.processingStatus,
            wh.processedAt || null,
            wh.createdAt,
          ]
        ).catch(() => null);
      }
    }
    if (params.email) {
      const em = {
        id: toDeterministicUuid(`mail:${params.email.recipientEmail}:${Date.now()}:${crypto.randomUUID()}`),
        ...params.email,
        status: 'queued',
        createdAt: new Date().toISOString(),
      };
      this.data.emailOutbox.unshift(em);
      if (isPostgresConfigured()) {
        await queryPg(
          `INSERT INTO public.email_outbox (id, recipient_email, subject, text_body, category, status, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [em.id, em.recipientEmail.toLowerCase(), em.subject, em.textBody, em.category, em.status, em.createdAt]
        ).catch(() => null);
      }
    }
  }

  async getBillingInvoicesForEmail(email: string, includeAll = false) {
    const clean = email.toLowerCase();
    if (isPostgresConfigured()) {
      const res = includeAll
        ? await queryPg<Record<string, unknown>>(
            'SELECT * FROM public.billing_invoices ORDER BY issued_at DESC LIMIT 200'
          ).catch(() => null)
        : await queryPg<Record<string, unknown>>(
            'SELECT * FROM public.billing_invoices WHERE LOWER(user_email) = $1 ORDER BY issued_at DESC LIMIT 100',
            [clean]
          ).catch(() => null);
      if (res && res.rows.length > 0) {
        return res.rows.map((r) => ({
          id: String(r.id),
          invoiceNumber: String(r.invoice_number),
          userEmail: String(r.user_email),
          planLabel: String(r.plan_label),
          cohortTag: String(r.cohort_tag || 'organic'),
          lockedPlanPrice: Number(r.locked_plan_price || 0),
          totalUsd: Number(r.total_usd || 0),
          stateCode: r.state_code ? String(r.state_code) : undefined,
          status: String(r.status || 'paid'),
          issuedAt: String(r.issued_at),
        }));
      }
    }
    return includeAll
      ? this.data.billingInvoices
      : this.data.billingInvoices.filter((inv) => inv.userEmail.toLowerCase() === clean);
  }

  async getBillingInvoiceByNumber(invoiceNumber: string) {
    const target = invoiceNumber.trim();
    if (isPostgresConfigured()) {
      const res = await queryPg<Record<string, unknown>>(
        'SELECT * FROM public.billing_invoices WHERE invoice_number = $1 LIMIT 1',
        [target]
      ).catch(() => null);
      if (res && res.rows[0]) {
        const r = res.rows[0];
        return {
          id: String(r.id),
          invoiceNumber: String(r.invoice_number),
          userEmail: String(r.user_email),
          planLabel: String(r.plan_label),
          cohortTag: String(r.cohort_tag || 'organic'),
          lockedPlanPrice: Number(r.locked_plan_price || 0),
          totalUsd: Number(r.total_usd || 0),
          stateCode: r.state_code ? String(r.state_code) : undefined,
          status: String(r.status || 'paid'),
          issuedAt: String(r.issued_at),
        };
      }
    }
    return this.data.billingInvoices.find((inv) => inv.invoiceNumber === target) || null;
  }

  async hasSeedChunkApplied(chunkId: string, chunkSha256: string): Promise<boolean> {
    if (isPostgresConfigured()) {
      const res = await queryPg<{ chunk_sha256: string }>(
        'SELECT chunk_sha256 FROM public.seed_manifest WHERE chunk_id = $1 LIMIT 1',
        [chunkId]
      ).catch(() => null);
      if (res && res.rows[0]?.chunk_sha256 === chunkSha256) return true;
    }
    return this.data.seedManifest.some((s) => s.chunkId === chunkId && s.chunkSha256 === chunkSha256);
  }

  async markSeedChunkApplied(chunkId: string, chunkSha256: string, recordCount: number): Promise<void> {
    const entry = { chunkId, chunkSha256, recordCount, appliedAt: new Date().toISOString() };
    this.data.seedManifest = [entry, ...this.data.seedManifest.filter((s) => s.chunkId !== chunkId)];
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.seed_manifest (chunk_id, chunk_sha256, record_count, applied_at)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (chunk_id) DO UPDATE SET
           chunk_sha256 = EXCLUDED.chunk_sha256,
           record_count = EXCLUDED.record_count,
           applied_at = EXCLUDED.applied_at`,
        [chunkId, chunkSha256, recordCount, entry.appliedAt]
      ).catch(() => null);
    }
  }

  async updatePrivacyOptOutStatus(
    id: string,
    status: PrivacyOptOutRequest['status'],
    notes?: string
  ): Promise<PrivacyOptOutRequest | null> {
    const resolvedAt = status === 'completed' || status === 'rejected' ? new Date().toISOString() : undefined;
    if (isPostgresConfigured()) {
      const res = await queryPg<{
        id: string;
        requester_email: string;
        state_code: string;
        request_type: PrivacyOptOutRequest['requestType'];
        target_phone_or_address: string | null;
        status: PrivacyOptOutRequest['status'];
        notes: string | null;
        created_at: string;
        resolved_at: string | null;
      }>(
        `UPDATE public.privacy_opt_out_requests
         SET status = $2,
             notes = COALESCE($3, notes),
             resolved_at = $4
         WHERE id = $1
         RETURNING *`,
        [id, status, notes ?? null, resolvedAt ?? null]
      ).catch(() => null);
      if (res && res.rows[0]) {
        const r = res.rows[0];
        return {
          id: r.id,
          requesterEmail: r.requester_email,
          stateCode: r.state_code,
          requestType: r.request_type,
          targetPhoneOrAddress: r.target_phone_or_address || undefined,
          status: r.status,
          notes: r.notes || undefined,
          createdAt: String(r.created_at),
          resolvedAt: r.resolved_at ? String(r.resolved_at) : undefined,
        };
      }
    }
    const idx = this.data.privacyOptOutRequests.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    const updated: PrivacyOptOutRequest = {
      ...this.data.privacyOptOutRequests[idx],
      status,
      notes: notes ?? this.data.privacyOptOutRequests[idx].notes,
      resolvedAt: resolvedAt ?? this.data.privacyOptOutRequests[idx].resolvedAt,
    };
    this.data.privacyOptOutRequests[idx] = updated;
    return updated;
  }

  async getAllAgentApiKeys(): Promise<Array<AgentApiKeyRecord & { userEmail?: string }>> {
    if (isPostgresConfigured()) {
      const res = await queryPg<{
        id: string;
        user_id: string | null;
        user_email: string | null;
        label: string;
        key_prefix: string;
        scopes: string[] | null;
        rate_limit_rpm: number | null;
        last_used_at: string | null;
        revoked_at: string | null;
        created_at: string;
      }>(
        'SELECT id, user_id, user_email, label, key_prefix, scopes, rate_limit_rpm, last_used_at, revoked_at, created_at FROM public.agent_api_keys ORDER BY created_at DESC LIMIT 200'
      ).catch(() => null);
      if (res) {
        return res.rows.map((r) => ({
          id: r.id,
          userId: r.user_id || '',
          userEmail: r.user_email || undefined,
          label: r.label,
          keyPrefix: r.key_prefix,
          scopes: Array.isArray(r.scopes) ? r.scopes : [],
          rateLimitRpm: Number(r.rate_limit_rpm || 60),
          lastUsedAt: r.last_used_at ? String(r.last_used_at) : undefined,
          revokedAt: r.revoked_at ? String(r.revoked_at) : undefined,
          createdAt: String(r.created_at),
        }));
      }
    }
    return this.data.agentApiKeys.map(({ keyHash: _unused, ...rest }) => rest);
  }

  async revokeAgentApiKey(id: string): Promise<boolean> {
    const revokedAt = new Date().toISOString();
    let found = false;
    this.data.agentApiKeys = this.data.agentApiKeys.map((k) => {
      if (k.id === id || toDeterministicUuid(k.id) === id) {
        found = true;
        return { ...k, revokedAt };
      }
      return k;
    });
    if (isPostgresConfigured()) {
      const res = await queryPg(
        'UPDATE public.agent_api_keys SET revoked_at = $2 WHERE id = $1',
        [toDeterministicUuid(id), revokedAt]
      ).catch(() => null);
      if (res && (res.rowCount || 0) > 0) found = true;
    }
    return found;
  }

  async enqueueEmailOutbox(entry: {
    recipientEmail: string;
    subject: string;
    textBody: string;
    category: string;
  }): Promise<{ id: string; recipientEmail: string; subject: string; textBody: string; category: string; status: string; createdAt: string }> {
    const em = {
      id: toDeterministicUuid(`mail:${entry.recipientEmail}:${Date.now()}:${crypto.randomUUID()}`),
      recipientEmail: entry.recipientEmail.toLowerCase(),
      subject: entry.subject,
      textBody: entry.textBody,
      category: entry.category,
      status: 'queued',
      createdAt: new Date().toISOString(),
    };
    this.data.emailOutbox.unshift(em);
    if (this.data.emailOutbox.length > 500) this.data.emailOutbox.length = 500;
    if (isPostgresConfigured()) {
      await queryPg(
        `INSERT INTO public.email_outbox (id, recipient_email, subject, text_body, category, status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [em.id, em.recipientEmail, em.subject, em.textBody, em.category, em.status, em.createdAt]
      ).catch(() => null);
    }
    return em;
  }

  async getRecentEmailOutbox(limit = 50) {
    const safeLimit = Math.min(200, Math.max(1, limit));
    if (isPostgresConfigured()) {
      const res = await queryPg<{
        id: string;
        recipient_email: string;
        subject: string;
        text_body: string;
        category: string;
        status: string;
        created_at: string;
      }>(
        'SELECT id, recipient_email, subject, text_body, category, status, created_at FROM public.email_outbox ORDER BY created_at DESC LIMIT $1',
        [safeLimit]
      ).catch(() => null);
      if (res) {
        return res.rows.map((r) => ({
          id: r.id,
          recipientEmail: r.recipient_email,
          subject: r.subject,
          textBody: r.text_body,
          category: r.category,
          status: r.status,
          createdAt: String(r.created_at),
        }));
      }
    }
    return this.data.emailOutbox.slice(0, safeLimit);
  }
}

export function createDeterministicHash(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}
