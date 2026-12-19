export type SubscriptionTier = 'free' | 'pro' | 'vip_lifetime';

export type PropertyType =
  | 'Single-Family'
  | 'Multi-Family'
  | 'Short-Term Rental'
  | 'Condo/Townhouse'
  | 'Mobile Home / Trailer Park'
  | 'Land'
  | 'Commercial';

export type PropertyStatus = 'active' | 'purged_sold' | 'no_longer_available' | 'reentered_probate';

export type PipelineStage =
  | 'New Probate Lead'
  | 'Skip Traced'
  | 'Contacted'
  | 'Engaged / Negotiating'
  | 'Offer Sent'
  | 'Under Contract'
  | 'Closed / Dead';

export const PIPELINE_STAGES: PipelineStage[] = [
  'New Probate Lead',
  'Skip Traced',
  'Contacted',
  'Engaged / Negotiating',
  'Offer Sent',
  'Under Contract',
  'Closed / Dead',
];

export type PersonRole =
  | 'Executor'
  | 'Administrator'
  | 'Heir'
  | 'Probate Attorney'
  | 'Cash Buyer'
  | 'Contractor'
  | 'Title Agent';

export const PERSON_ROLES: PersonRole[] = [
  'Executor',
  'Administrator',
  'Heir',
  'Probate Attorney',
  'Cash Buyer',
  'Contractor',
  'Title Agent',
];

export type EngagementChannel =
  | 'call'
  | 'sms'
  | 'email'
  | 'direct_mail'
  | 'loi'
  | 'offer'
  | 'note'
  | 'skip_trace';

export interface AIConfig {
  mode: 'built_in' | 'local_webllm' | 'ollama_local';
  provider: 'prob8_free' | 'webllm_local' | 'ollama_local';
  modelName: string;
  apiKey?: string;
  customEndpoint?: string;
  autoConfigured: boolean;
  lastTestedAt?: string;
}

export interface EmailConfig {
  provider: 'mailto' | 'gmail' | 'outlook' | 'smtp';
  fromName: string;
  fromEmail: string;
  smtpHost?: string;
  smtpPort?: number;
  apiKeyOrPassword?: string;
  connected: boolean;
  lastTestedAt?: string;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  emailDigestEnabled: boolean;
  buyBoxNewFilings: boolean;
  courthouseSyncSummary: boolean;
  purgedSoldAlerts: boolean;
  priceDropAndMao: boolean;
  taxDelinquencyAndPreFc: boolean;
  skipTraceComplete: boolean;
  emailRepliesAndFollowUps: boolean;
  courtHearingDeadlines: boolean;
  pipelineStageUpdates: boolean;
  fieldRouteNearbyLeads: boolean;
  affiliateAndSecurity: boolean;
}

export interface UnderwritingAssumptions {
  flipMaoPct: number;
  rehabContingencyPct: number;
  holdingMonths: number;
  refiLtvPct: number;
  closingCostPct: number;
  vacancyRatePct: number;
}

export interface PrivacyPreferences {
  doNotSellOrShare: boolean;
  essentialStorageOnly: boolean;
  marketingOptIn: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  homeState?: string;
  legalAcceptedVersionHash?: string;
  companyName?: string;
  companyLogoUrl?: string;
  mfaEnabled?: boolean;
  partnerHandle?: string;
  subscriptionTier: SubscriptionTier;
  billingStatus?: 'active' | 'past_due' | 'paused' | 'cancelled';
  billingInterval?: 'monthly' | 'annual';
  bankedFreeMonths?: number;
  paidReferralsCount?: number;
  dunningAttempts?: number;
  dunningNextRetryAt?: string;
  pausedUntil?: string;
  cancelledAt?: string;
  cancelReason?: string;
  paymentProvider?: PaymentProcessorId | 'admin_grant' | 'none';
  externalCustomerId?: string;
  externalSubscriptionId?: string;
  acquisitionSource?: string;
  cohortTag?: string;
  lockedPlanPrice?: number;
  referredByAffiliateId?: string;
  trialEndsAt?: string;
  isAdmin: boolean;
  forcePasswordChange: boolean;
  pushToken?: string;
  aiConfig: AIConfig;
  emailConfig?: EmailConfig;
  notificationPreferences?: NotificationPreferences;
  defaultUnderwritingAssumptions?: UnderwritingAssumptions;
  privacyPreferences?: PrivacyPreferences;
  acceptedStateTermsAt?: string;
  affiliateCode: string;
  referredBy?: string;
  createdAt: string;
}

export interface RegisteredUserRecord {
  id: string;
  email: string;
  fullName: string;
  homeState?: string;
  partnerHandle?: string;
  signedUpAt: string;
  subscriptionTier: SubscriptionTier;
  billingStatus?: 'active' | 'past_due' | 'paused' | 'cancelled';
  billingInterval?: 'monthly' | 'annual';
  bankedFreeMonths?: number;
  paidReferralsCount?: number;
  dunningAttempts?: number;
  dunningNextRetryAt?: string;
  pausedUntil?: string;
  cancelledAt?: string;
  cancelReason?: string;
  paymentProvider?: PaymentProcessorId | 'admin_grant' | 'none';
  externalCustomerId?: string;
  externalSubscriptionId?: string;
  acquisitionSource?: string;
  cohortTag?: string;
  lockedPlanPrice?: number;
  referredByAffiliateId?: string;
  referredBy?: string;
  acceptedStateTermsAt?: string;
  isAdmin: boolean;
  forcePasswordChange: boolean;
  mfaEnabled?: boolean;
  status?: 'active' | 'suspended';
  passwordHashOrPlain?: string;
}

export type PaymentProcessorId =
  | 'paypal_ppcp'
  | 'paypal'
  | 'braintree'
  | 'stripe_legacy'
  | 'paypal_legacy'
  | 'polar'
  | 'creem'
  | 'paddle'
  | 'fastspring'
  | 'dodo'
  | 'square'
  | 'authorizenet';

export type CommissionStatus = 'none' | 'pending' | 'approved' | 'paid' | 'reversed';

export interface PaymentProcessorConfig {
  activeProcessor: PaymentProcessorId;
  merchantAccountId: string;
  webhookSigningSecret: string;
  apiToken?: string;
  testMode: boolean;
  updatedAt: string;
}

export interface LedgerTransaction {
  id: string;
  transactionId?: string;
  date: string;
  userId: string;
  userEmail: string;
  plan: string;
  processor: PaymentProcessorId | 'admin_grant';
  promoCode?: string;
  grossUsd: number;
  feeUsd: number;
  netUsd: number;
  status: 'paid' | 'refunded' | 'trial';
  affiliateId?: string;
  affiliateCode?: string;
  commissionStatus?: CommissionStatus;
  commissionUsd?: number;
  cohortTag?: string;
  billingCycleNumber?: number;
  externalOrderId?: string;
  refundedAmountUsd?: number;
  refundedAt?: string;
  refundReason?: string;
}

export interface WebhookEventRecord {
  id: string;
  paymentProvider: PaymentProcessorId | 'admin_grant';
  transactionId: string;
  eventType: string;
  externalCustomerId?: string;
  userId?: string;
  cohortTag: string;
  payloadSha256: string;
  processingStatus: 'processing' | 'processed' | 'ignored_duplicate' | 'failed';
  processedAt?: string;
  createdAt: string;
}

export interface AffiliateCommissionLedgerEntry {
  id: string;
  affiliateId: string;
  affiliateCode: string;
  referredUserId: string;
  paymentProvider: PaymentProcessorId | 'admin_grant';
  externalTransactionId: string;
  cohortTag: string;
  billingCycleNumber: number;
  grossUsd: number;
  commissionRatePct: number;
  commissionUsd: number;
  commissionStatus: Exclude<CommissionStatus, 'none'>;
  maturedAt: string;
  payoutBatchId?: string;
  createdAt: string;
}

export interface CohortEarnoutSummary {
  cohortTag: string;
  paidRenewalsCount: number;
  uniquePayingUsers: number;
  grossRevenueUsd: number;
  processorFeesUsd: number;
  netRevenueUsd: number;
  earnoutSharePct: number;
  earnoutPayoutDueUsd: number;
}

export type SupportTicketCategory =
  | 'feature_suggestion'
  | 'refund_request'
  | 'billing_support'
  | 'bug_report'
  | 'general';

export type SupportTicketStatus = 'open' | 'in_review' | 'resolved' | 'refunded';

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  subscriptionTier: SubscriptionTier;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  relatedTransactionId?: string;
  relatedOrderId?: string;
  requestedRefundUsd?: number;
  status: SupportTicketStatus;
  adminResponse?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface CustomIntegration {
  id: string;
  name: string;
  category: string;
  endpointUrl: string;
  triggerEvent:
    | 'all_events'
    | 'deal_closed'
    | 'pro_signup'
    | 'lifetime_purchase'
    | 'new_probate_lead'
    | 'skip_trace';
  authHeader?: string;
  fieldMappings: Array<{ sourceField: string; targetField: string }>;
  enabled: boolean;
  lastTestedAt?: string;
  lastStatus?: string;
}

export interface AdminIntegration {
  id: string;
  name: string;
  category: 'Analytics' | 'Billing' | 'Data & Skip Trace' | 'Direct Mail' | 'Infrastructure' | 'Error Monitoring';
  description: string;
  isFreeTierAvailable: boolean;
  connected: boolean;
  endpointOrKeyLabel: string;
  configuredValue: string;
}

export interface PromoCode {
  id: string;
  code: string;
  discountPct: number;
  freeTrialDays: number;
  expiresAt: string;
  usageLimit: number;
  timesUsed: number;
  isActive: boolean;
}

export interface AffiliatePayoutRecord {
  id: string;
  paidAt: string;
  amountUsd: number;
  method: 'PayPal' | 'ACH Bank Transfer';
  referenceNote: string;
}

export interface AffiliateReferral {
  id: string;
  partnerName: string;
  partnerEmail: string;
  stateOfResidence: string;
  payoutMethod: 'PayPal' | 'ACH Bank Transfer';
  payoutDestination: string;
  taxFormType: 'W-9' | 'W-8BEN';
  signedFullName: string;
  signedStateAgreement: boolean;
  signedFtcDisclosure: boolean;
  signedTaxForm: boolean;
  signedAt: string;
  referralCode: string;
  clicks: number;
  signups: number;
  activeProConversions: number;
  lifetimeConversions: number;
  commissionRatePct: number;
  lifetimeFlatCommissionUsd: number;
  commissionsOwedUsd: number;
  monthlyPayoutUsd: number;
  totalPaidUsd: number;
  payoutHistory: AffiliatePayoutRecord[];
}

export interface StagedAffiliateBatchItem {
  affiliateId: string;
  partnerName: string;
  partnerEmail: string;
  referralCode: string;
  method: 'PayPal' | 'ACH Bank Transfer';
  payoutDestination: string;
  taxFormReady: boolean;
  conversions: number;
  amountUsd: number;
  halted?: boolean;
  haltReason?: string;
  releasedAt?: string;
  matured?: boolean;
  anomalyFlags?: string[];
  isBonus?: boolean;
  bonusNote?: string;
}

export interface StagedAffiliateBatch {
  id: string;
  periodLabel: string;
  createdAt: string;
  status: 'awaiting_approval' | 'approved_disbursed';
  approvedAt?: string;
  totalUsd: number;
  items: StagedAffiliateBatchItem[];
  halted?: boolean;
  haltReason?: string;
  cadence?: 'biweekly' | 'monthly';
  reviewWindowHours?: number;
  reviewEndsAt?: string;
  anomalyFlags?: string[];
  lastAnomalyScanAt?: string;
}

export interface IntegrationRequest {
  id: string;
  toolName: string;
  category: string;
  useCase: string;
  requestedByEmail: string;
  votes: number;
  status: 'submitted' | 'under_review' | 'building' | 'live';
  createdAt: string;
}

export interface BuyBoxFilters {
  states: string[];
  counties: string[];
  cities: string[];
  zips: string[];
  propertyTypes: PropertyType[];
  minAssessedValue?: number;
  maxAssessedValue?: number;
  minArv?: number;
  maxArv?: number;
  minEquityPct?: number;
  minEquityDollar?: number;
  minBeds?: number;
  minBaths?: number;
  minSqft?: number;
  maxSqft?: number;
  minLotSqft?: number;
  minYearBuilt?: number;
  maxYearBuilt?: number;
  filingDateFrom?: string;
  filingDateTo?: string;
  taxDelinquentOnly?: boolean;
  vacantOnly?: boolean;
  preForeclosureOverlap?: boolean;
}

export interface BuyBox {
  id: string;
  userId: string;
  name: string;
  isActive: boolean;
  filters: BuyBoxFilters;
  alertPush: boolean;
  createdAt: string;
}

export interface AssessorData {
  assessedValue: number;
  marketAppraisalValue?: number;
  landValue: number;
  improvementValue: number;
  annualTaxes: number;
  taxYear: number;
  millageRate?: string;
  lastSaleDate: string;
  lastSalePrice: number;
  deedBookPage?: string;
  zoning: string;
  parcelClass: string;
  landUseCode?: string;
  subdivision?: string;
  township?: string;
  parcelMapPage?: string;
  homesteadExemption?: boolean;
  legalDescription: string;
  taxDelinquencyAmount: number;
  delinquentYears?: string;
  taxHistory: Array<{ year: number; assessed: number; taxPaid: number }>;
}

export interface ListingSourceData {
  sourceUrl: string;
  estimate: number;
  rentEstimate?: number;
  status: string;
  daysOnMarket?: number;
  pricePerSqft?: number;
  hoaFeeMonthly?: number;
  parking?: string;
  heatingCooling?: string;
  constructionType?: string;
  schoolDistrict?: string;
  walkScore?: number;
  lastSoldDate?: string;
  lastSoldPrice?: number;
  propertyDescription?: string;
  photos: string[];
}

export interface ComparableSale {
  address: string;
  soldPrice: number;
  soldDate: string;
  sqft: number;
  beds: number;
  baths: number;
  distanceMiles: number;
  pricePerSqft: number;
}

export interface CourtClerkNote {
  id: string;
  date: string;
  author: string;
  note: string;
}

export interface CourtMinuteRecord {
  id: string;
  date: string;
  title: string;
  description: string;
  judgeOrClerk?: string;
  sourceUrl?: string;
  sha256: string;
}

export interface DocketDocumentRecord {
  id: string;
  title: string;
  documentType: 'petition' | 'letters_testamentary' | 'inventory' | 'creditor_notice' | 'order_of_sale' | 'tax_roll' | 'docket_snapshot' | 'probate_filing';
  filedDate?: string;
  sourceUrl?: string;
  extractionMethod: 'deterministic_pdf' | 'docling_ocr' | 'tesseract_ocr' | 'qwen_vl_fallback' | 'html_turndown';
  ocrConfidence: number;
  extractedTextSnippet?: string;
  sha256: string;
}

export interface PropertyChangeEvent {
  id: string;
  propertyId: string;
  caseNumber: string;
  changeType:
    | 'new_filing'
    | 'new_court_minute'
    | 'new_docket_pdf'
    | 'valuation_change'
    | 'tax_delinquency_change'
    | 'status_no_longer_available'
    | 'reentered_probate'
    | 'executor_updated';
  fieldName: string;
  previousValue?: string;
  nextValue?: string;
  summary: string;
  sourceLabel: string;
  detectedAt: string;
}

export interface PropertyRecord {
  id: string;
  apn: string;
  address: string;
  city: string;
  state: string;
  county: string;
  zip: string;
  lat: number;
  lng: number;
  status: PropertyStatus;
  propertyType: PropertyType;
  beds: number;
  baths: number;
  sqft: number;
  lotSqft: number;
  yearBuilt: number;
  probateCaseNumber: string;
  filingDate: string;
  hearingDate?: string;
  probatePrice: number;
  courtName: string;
  courtDivision?: string;
  judgeName?: string;
  bondAmount?: number;
  estateInventoryValue?: number;
  decedentName: string;
  decedentDateOfDeath?: string;
  executorName: string;
  executorMailingAddress: string;
  probateAttorney: string;
  attorneyPhone?: string;
  assessorData: AssessorData;
  zillowData: ListingSourceData;
  redfinData: ListingSourceData;
  avmValue: number;
  estimatedEquity: number;
  equityPct: number;
  mortgageBalance: number;
  taxDelinquent: boolean;
  isVacant: boolean;
  preForeclosureOverlap: boolean;
  comps: ComparableSale[];
  courtDocketUrl?: string;
  countySearchUrl?: string;
  docketSha256?: string;
  vaultNodePath?: string;
  courtMinutes?: CourtMinuteRecord[];
  docketDocuments?: DocketDocumentRecord[];
  changeHistory?: PropertyChangeEvent[];
  reenteredProbateAt?: string;
  courtClerkNotes?: CourtClerkNote[];
  lastSyncedAt: string;
}

export interface PhoneEntry {
  number: string;
  type: 'Mobile' | 'Landline' | 'Office';
  verified: boolean;
}

export interface EmailEntry {
  address: string;
  verified: boolean;
}

export interface PersonRecord {
  id: string;
  userId: string;
  fullName: string;
  role: PersonRole;
  phones: PhoneEntry[];
  emails: EmailEntry[];
  mailingAddress: string;
  notes: string;
  skipTraced: boolean;
  createdAt: string;
}

export interface PropertyPersonLink {
  id: string;
  userId: string;
  propertyId: string;
  personId: string;
  relationshipType: PersonRole | string;
}

export interface DealPartnerShare {
  id: string;
  handle: string;
  fullName: string;
  role: 'co_owner' | 'capital_partner' | 'acquisitions' | 'view_only';
  addedAt: string;
}

export interface PartnerPortfolio {
  id: string;
  name: string;
  description: string;
  ownerHandle: string;
  members: DealPartnerShare[];
  defaultEquitySplitPct: number;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineDeal {
  id: string;
  userId: string;
  propertyId: string;
  stage: PipelineStage;
  offerAmount?: number;
  arvEstimate?: number;
  rehabEstimate?: number;
  maoEstimate?: number;
  projectedCashFlow?: number;
  strategyLabel?: string;
  nextFollowUp?: string;
  taskTitle?: string;
  notes: string;
  property: PropertyRecord;
  isNoLongerAvailable?: boolean;
  unavailableReason?: string;
  unavailableDetectedAt?: string;
  isArchived?: boolean;
  reenteredProbateAt?: string;
  partners?: DealPartnerShare[];
  partnerPortfolioId?: string;
  lastPartnerUpdatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioAsset {
  id: string;
  userId: string;
  propertyId?: string;
  address: string;
  city: string;
  state: string;
  zip?: string;
  assetClass: PropertyType;
  acquisitionDate: string;
  purchasePrice: number;
  currentValue: number;
  loanBalance: number;
  monthlyRent: number;
  monthlyExpenses: number;
  occupancyPct: number;
  notes: string;
  createdAt: string;
}

export interface FieldRouteStop {
  id: string;
  property?: PropertyRecord;
  address: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  visitedAt: string;
  gpsAccuracyMeters?: number;
  conditionTag: 'Vacant / Overgrown' | 'Boarded / Distressed' | 'Probate Lead' | 'Follow-Up Needed';
  notes: string;
}

export interface EngagementRecord {
  id: string;
  userId: string;
  propertyId?: string;
  personId?: string;
  channel: EngagementChannel;
  direction: 'outbound' | 'inbound' | 'internal';
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  propertyId: string;
  docType: 'loi' | 'purchase_contract' | 'county_form' | 'probate_filing' | 'underwriting_report';
  title: string;
  storagePath: string;
  content: string;
  createdAt: string;
}

export interface CountyResource {
  state: string;
  county: string;
  probateCourtClerk: {
    officeName: string;
    phone: string;
    address: string;
    portalUrl: string;
    filingFeeEstimate: string;
  };
  taxAssessor: {
    officeName: string;
    phone: string;
    portalUrl: string;
    millageSummary: string;
  };
  stateProbateRules: {
    administrationTypes: string;
    creditorClaimWindow: string;
    typicalTimelineMonths: string;
    smallEstateThreshold: string;
    homesteadNotes: string;
  };
  countyMarketMetrics: {
    medianDaysOnMarket: number;
    medianSalePrice: number;
    yoyAppreciationPct: number;
    investorSharePct: number;
  };
  localForms: Array<{
    title: string;
    formCode: string;
    description: string;
  }>;
}

export interface UserNotificationRecord {
  id: string;
  userId: string;
  propertyId?: string;
  category:
    | 'property_diff'
    | 'reentered_probate'
    | 'no_longer_available'
    | 'buybox_match'
    | 'admin_broadcast'
    | 'security'
    | 'billing'
    | 'affiliate';
  title: string;
  message: string;
  highlightField?: string;
  isRead: boolean;
  createdAt: string;
}

export interface SystemAuditLogRecord {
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
}

export interface SystemErrorTelemetryRecord {
  id: string;
  source: 'client' | 'server' | 'crawler' | 'webhook';
  severity: 'info' | 'warn' | 'error' | 'critical';
  route: string;
  errorMessage: string;
  stackTrace?: string;
  userEmail?: string;
  metadata?: Record<string, unknown>;
  resolved: boolean;
  createdAt: string;
}

export interface PrivacyOptOutRequest {
  id: string;
  requesterEmail: string;
  stateCode: string;
  requestType: 'data_export' | 'right_to_delete' | 'do_not_sell_share' | 'owner_suppression' | 'tcpa_global_stop';
  targetPhoneOrAddress?: string;
  status: 'pending' | 'verified' | 'completed' | 'rejected';
  notes?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AgentApiKeyRecord {
  id: string;
  userId: string;
  label: string;
  keyPrefix: string;
  scopes: string[];
  rateLimitRpm: number;
  lastUsedAt?: string;
  revokedAt?: string;
  createdAt: string;
}

