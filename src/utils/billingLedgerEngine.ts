import type {
  AffiliateCommissionLedgerEntry,
  CohortEarnoutSummary,
  LedgerTransaction,
  PaymentProcessorId,
  RegisteredUserRecord,
  WebhookEventRecord,
} from '../types';

export const EARLY_ADOPTER_PRICE_USD = 199.0;
export const STANDARD_PRICE_USD = 299.0;
export const EARLY_ADOPTER_SUB_CAP = 1000;
export const AFFILIATE_CAP_MONTHS = 12;

export function getPublicProPriceUsd(activePaidCount: number): number {
  return activePaidCount >= EARLY_ADOPTER_SUB_CAP ? STANDARD_PRICE_USD : EARLY_ADOPTER_PRICE_USD;
}

export function resolveRenewalChargeUsd(
  user: Pick<RegisteredUserRecord, 'subscriptionTier' | 'lockedPlanPrice'>,
  activePaidCount: number
): number {
  if (user.subscriptionTier === 'free' || user.subscriptionTier === 'vip_lifetime') {
    return 0;
  }
  if (typeof user.lockedPlanPrice === 'number' && Number.isFinite(user.lockedPlanPrice) && user.lockedPlanPrice >= 0) {
    return Number(user.lockedPlanPrice.toFixed(2));
  }
  return getPublicProPriceUsd(activePaidCount);
}

export function buildGrandfatheredUserBillingMetadata(params: {
  paymentProvider: PaymentProcessorId | 'admin_grant' | 'none';
  externalCustomerId?: string;
  externalSubscriptionId?: string;
  acquisitionSource?: string;
  cohortTag?: string;
  referredByAffiliateId?: string;
  lockedPlanPrice?: number;
  activePaidCount: number;
}) {
  const cleanSource = (params.acquisitionSource || 'organic').trim().toLowerCase() || 'organic';
  const cleanCohort = (params.cohortTag || cleanSource).trim().toLowerCase() || 'organic';
  const lockedPlanPrice =
    typeof params.lockedPlanPrice === 'number' && Number.isFinite(params.lockedPlanPrice)
      ? Number(params.lockedPlanPrice.toFixed(2))
      : getPublicProPriceUsd(params.activePaidCount);

  return {
    paymentProvider: params.paymentProvider,
    externalCustomerId: params.externalCustomerId?.trim() || undefined,
    externalSubscriptionId: params.externalSubscriptionId?.trim() || undefined,
    acquisitionSource: cleanSource,
    cohortTag: cleanCohort,
    lockedPlanPrice,
    referredByAffiliateId: params.referredByAffiliateId?.trim() || undefined,
  };
}

export function getAffiliateTierRatePct(activePaidConversions: number): number {
  if (activePaidConversions >= 200) return 40;
  if (activePaidConversions >= 75) return 35;
  if (activePaidConversions >= 25) return 30;
  return 25;
}

export function buildProcessorAgnosticCommissionEntry(params: {
  id: string;
  affiliateId: string;
  affiliateCode: string;
  referredUserId: string;
  paymentProvider: PaymentProcessorId | 'admin_grant';
  externalTransactionId: string;
  cohortTag: string;
  billingCycleNumber: number;
  grossUsd: number;
  affiliateActivePaidCount: number;
  paidAtIso: string;
}): AffiliateCommissionLedgerEntry | null {
  if (params.billingCycleNumber > AFFILIATE_CAP_MONTHS || params.grossUsd <= 0 || params.paymentProvider === 'admin_grant') {
    return null;
  }
  const ratePct = getAffiliateTierRatePct(params.affiliateActivePaidCount);
  const commissionUsd = Number(((params.grossUsd * ratePct) / 100).toFixed(2));
  const maturedDate = new Date(Date.parse(params.paidAtIso) + 30 * 24 * 60 * 60 * 1000);
  return {
    id: params.id,
    affiliateId: params.affiliateId,
    affiliateCode: params.affiliateCode,
    referredUserId: params.referredUserId,
    paymentProvider: params.paymentProvider,
    externalTransactionId: params.externalTransactionId,
    cohortTag: params.cohortTag,
    billingCycleNumber: params.billingCycleNumber,
    grossUsd: Number(params.grossUsd.toFixed(2)),
    commissionRatePct: ratePct,
    commissionUsd,
    commissionStatus: 'pending',
    maturedAt: Number.isNaN(maturedDate.getTime()) ? params.paidAtIso : maturedDate.toISOString(),
    createdAt: params.paidAtIso,
  };
}

export interface WebhookIngestionState {
  webhookEvents: WebhookEventRecord[];
  transactions: LedgerTransaction[];
  commissionLedger: AffiliateCommissionLedgerEntry[];
}

export interface IncomingBillingWebhook {
  eventId: string;
  paymentProvider: PaymentProcessorId;
  transactionId: string;
  eventType: 'subscription.renewed' | 'subscription.created' | 'payment.refunded';
  payloadSha256: string;
  user: RegisteredUserRecord;
  grossUsd?: number;
  feeUsd: number;
  billingCycleNumber: number;
  activePaidCount: number;
  affiliateCode?: string;
  affiliateActivePaidCount?: number;
  receivedAtIso: string;
}

export interface WebhookProcessingResult {
  applied: boolean;
  duplicateIgnored: boolean;
  chargedUsd: number;
  transaction?: LedgerTransaction;
  commissionEntry?: AffiliateCommissionLedgerEntry | null;
}

export function processWebhookIdempotently(
  state: WebhookIngestionState,
  incoming: IncomingBillingWebhook
): WebhookProcessingResult {
  const provider = incoming.paymentProvider;
  const txnId = incoming.transactionId.trim();
  const alreadyProcessed = state.webhookEvents.some(
    (evt) => evt.paymentProvider === provider && evt.transactionId === txnId
  );
  if (alreadyProcessed || !txnId) {
    return { applied: false, duplicateIgnored: true, chargedUsd: 0 };
  }

  const cohortTag = (incoming.user.cohortTag || incoming.user.acquisitionSource || 'organic').trim().toLowerCase();
  const chargedUsd =
    typeof incoming.grossUsd === 'number' && Number.isFinite(incoming.grossUsd)
      ? Number(incoming.grossUsd.toFixed(2))
      : resolveRenewalChargeUsd(incoming.user, incoming.activePaidCount);

  state.webhookEvents.push({
    id: incoming.eventId,
    paymentProvider: provider,
    transactionId: txnId,
    eventType: incoming.eventType,
    externalCustomerId: incoming.user.externalCustomerId,
    userId: incoming.user.id,
    cohortTag,
    payloadSha256: incoming.payloadSha256,
    processingStatus: 'processed',
    processedAt: incoming.receivedAtIso,
    createdAt: incoming.receivedAtIso,
  });

  if (incoming.eventType === 'payment.refunded') {
    for (const entry of state.commissionLedger) {
      if (entry.externalTransactionId === txnId && entry.paymentProvider === provider) {
        entry.commissionStatus = 'reversed';
      }
    }
    return { applied: true, duplicateIgnored: false, chargedUsd: 0 };
  }

  const commissionEntry =
    incoming.user.referredByAffiliateId && incoming.affiliateCode
      ? buildProcessorAgnosticCommissionEntry({
          id: `comm_${txnId}`,
          affiliateId: incoming.user.referredByAffiliateId,
          affiliateCode: incoming.affiliateCode,
          referredUserId: incoming.user.id,
          paymentProvider: provider,
          externalTransactionId: txnId,
          cohortTag,
          billingCycleNumber: incoming.billingCycleNumber,
          grossUsd: chargedUsd,
          affiliateActivePaidCount: incoming.affiliateActivePaidCount ?? 0,
          paidAtIso: incoming.receivedAtIso,
        })
      : null;

  if (commissionEntry) {
    state.commissionLedger.push(commissionEntry);
  }

  const netUsd = Number(Math.max(0, chargedUsd - incoming.feeUsd).toFixed(2));
  const transaction: LedgerTransaction = {
    id: `txn_${txnId}`,
    transactionId: txnId,
    date: incoming.receivedAtIso,
    userId: incoming.user.id,
    userEmail: incoming.user.email,
    plan: `Prob8 Pro ($${chargedUsd.toFixed(2)}/mo)`,
    processor: provider,
    grossUsd: chargedUsd,
    feeUsd: Number(incoming.feeUsd.toFixed(2)),
    netUsd,
    status: 'paid',
    affiliateId: incoming.user.referredByAffiliateId,
    affiliateCode: incoming.affiliateCode,
    commissionStatus: commissionEntry ? commissionEntry.commissionStatus : 'none',
    commissionUsd: commissionEntry ? commissionEntry.commissionUsd : 0,
    cohortTag,
    billingCycleNumber: incoming.billingCycleNumber,
    externalOrderId: txnId,
  };

  state.transactions.push(transaction);
  return { applied: true, duplicateIgnored: false, chargedUsd, transaction, commissionEntry };
}

export function calculateCohortEarnoutSummary(
  transactions: LedgerTransaction[],
  targetCohortTag: string,
  earnoutSharePct: number
): CohortEarnoutSummary {
  const cleanCohort = targetCohortTag.trim().toLowerCase();
  const matching = transactions.filter(
    (t) => t.status === 'paid' && (t.cohortTag || 'organic').trim().toLowerCase() === cleanCohort
  );
  const users = new Set(matching.map((t) => t.userId));
  const grossRevenueUsd = Number(matching.reduce((sum, t) => sum + t.grossUsd, 0).toFixed(2));
  const processorFeesUsd = Number(matching.reduce((sum, t) => sum + t.feeUsd, 0).toFixed(2));
  const netRevenueUsd = Number(matching.reduce((sum, t) => sum + t.netUsd, 0).toFixed(2));
  const earnoutPayoutDueUsd = Number(((netRevenueUsd * earnoutSharePct) / 100).toFixed(2));

  return {
    cohortTag: cleanCohort,
    paidRenewalsCount: matching.length,
    uniquePayingUsers: users.size,
    grossRevenueUsd,
    processorFeesUsd,
    netRevenueUsd,
    earnoutSharePct,
    earnoutPayoutDueUsd,
  };
}
