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

export const ANNUAL_MONTHS_CHARGED = 10; // 2 months free
export const REFER_FREE_MONTH_THRESHOLD = 3;
export const DUNNING_RETRY_SCHEDULE_DAYS = [1, 3, 7, 14] as const;

export interface PublicPricingSnapshot {
  freeTierPriceUsd: 0;
  freeTierDossiersPerCounty: 10;
  proMonthlyUsd: number;
  proAnnualUsd: number;
  proAnnualMonthsCharged: number;
  proAnnualSavingsUsd: number;
  earlyAdopterCap: number;
  activePaidSubscribers: number;
  earlyAdopterRemaining: number;
  earlyAdopterActive: boolean;
  autoLaunchDiscountUsd: 0;
  lifetimePubliclyAvailable: false;
  hookComment: '<!-- PROB8_AUTONOMOUS_PRICING_HOOK -->';
  updatedAt: string;
}

export function getPublicPricingSnapshot(
  activePaidSubscribers: number,
  nowIso: string = new Date().toISOString()
): PublicPricingSnapshot {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(activePaidSubscribers) ? activePaidSubscribers : 0));
  const proMonthlyUsd = getPublicProPriceUsd(safeCount);
  const proAnnualUsd = Number((proMonthlyUsd * ANNUAL_MONTHS_CHARGED).toFixed(2));
  const proAnnualSavingsUsd = Number((proMonthlyUsd * (12 - ANNUAL_MONTHS_CHARGED)).toFixed(2));
  const earlyAdopterRemaining = Math.max(0, EARLY_ADOPTER_SUB_CAP - safeCount);
  return {
    freeTierPriceUsd: 0,
    freeTierDossiersPerCounty: 10,
    proMonthlyUsd,
    proAnnualUsd,
    proAnnualMonthsCharged: ANNUAL_MONTHS_CHARGED,
    proAnnualSavingsUsd,
    earlyAdopterCap: EARLY_ADOPTER_SUB_CAP,
    activePaidSubscribers: safeCount,
    earlyAdopterRemaining,
    earlyAdopterActive: safeCount < EARLY_ADOPTER_SUB_CAP,
    autoLaunchDiscountUsd: 0,
    lifetimePubliclyAvailable: false,
    hookComment: '<!-- PROB8_AUTONOMOUS_PRICING_HOOK -->',
    updatedAt: nowIso,
  };
}

export function calculateSubscriptionChargeUsd(params: {
  monthlyRateUsd: number;
  interval: 'monthly' | 'annual';
  discountPct?: number;
  redeemFreeMonth?: boolean;
}): { grossUsd: number; billingInterval: 'monthly' | 'annual'; appliedFreeMonth: boolean } {
  if (params.redeemFreeMonth && params.interval === 'monthly') {
    return { grossUsd: 0, billingInterval: 'monthly', appliedFreeMonth: true };
  }
  const base =
    params.interval === 'annual'
      ? params.monthlyRateUsd * ANNUAL_MONTHS_CHARGED
      : params.monthlyRateUsd;
  const pct = Math.max(0, Math.min(100, params.discountPct ?? 0));
  const grossUsd = Number((base * (1 - pct / 100)).toFixed(2));
  return { grossUsd: Math.max(0, grossUsd), billingInterval: params.interval, appliedFreeMonth: false };
}

export function isForbiddenLifetimePromoCode(rawCode: string, description = ''): boolean {
  const combined = `${rawCode || ''} ${description || ''}`.toUpperCase();
  return /(LIFETIME|LIFE_?TIME|VIP_?LIFE|FOREVER|PERMANENT_?PRO|FREE_?LIFE)/.test(combined);
}

export type SubscriptionActionType =
  | 'activate_pro'
  | 'cancel'
  | 'downgrade'
  | 'pause'
  | 'resume'
  | 'redeem_free_month'
  | 'grant_referral_credit'
  | 'record_payment_failed'
  | 'record_payment_succeeded'
  | 'admin_set_vip_lifetime';

export interface SubscriptionTransitionResult {
  ok: boolean;
  error?: string;
  user: RegisteredUserRecord;
  nextChargeUsd: number;
  dunningExhausted?: boolean;
  emailNotice?: { subject: string; textBody: string; category: string };
}

export function transitionSubscriptionState(
  user: RegisteredUserRecord,
  action: SubscriptionActionType,
  options: {
    activePaidCount: number;
    interval?: 'monthly' | 'annual';
    reason?: string;
    pauseDays?: number;
    nowIso?: string;
    paymentProvider?: PaymentProcessorId | 'admin_grant';
    externalCustomerId?: string;
    externalSubscriptionId?: string;
    cohortTag?: string;
  }
): SubscriptionTransitionResult {
  const nowIso = options.nowIso || new Date().toISOString();
  const nowMs = Date.parse(nowIso) || Date.now();
  const next: RegisteredUserRecord = { ...user };

  if (action === 'activate_pro') {
    const publicRate = getPublicProPriceUsd(options.activePaidCount);
    // Returning users who previously cancelled lose their prior $199 grandfather lock
    const keepLock =
      user.subscriptionTier === 'pro' &&
      user.billingStatus !== 'cancelled' &&
      typeof user.lockedPlanPrice === 'number' &&
      Number.isFinite(user.lockedPlanPrice) &&
      user.lockedPlanPrice > 0;
    const lockedPlanPrice = keepLock ? Number(user.lockedPlanPrice!.toFixed(2)) : publicRate;
    const interval = options.interval === 'annual' ? 'annual' : 'monthly';
    next.subscriptionTier = 'pro';
    next.billingStatus = 'active';
    next.billingInterval = interval;
    next.lockedPlanPrice = lockedPlanPrice;
    next.cancelledAt = undefined;
    next.pausedUntil = undefined;
    next.cancelReason = undefined;
    next.dunningAttempts = 0;
    next.dunningNextRetryAt = undefined;
    if (options.paymentProvider) next.paymentProvider = options.paymentProvider;
    if (options.externalCustomerId) next.externalCustomerId = options.externalCustomerId;
    if (options.externalSubscriptionId) next.externalSubscriptionId = options.externalSubscriptionId;
    if (options.cohortTag) next.cohortTag = options.cohortTag.trim().toLowerCase();
    const charge = calculateSubscriptionChargeUsd({ monthlyRateUsd: lockedPlanPrice, interval });
    return { ok: true, user: next, nextChargeUsd: charge.grossUsd };
  }

  if (action === 'cancel' || action === 'downgrade') {
    const lostLock =
      typeof user.lockedPlanPrice === 'number' && user.lockedPlanPrice < STANDARD_PRICE_USD;
    next.subscriptionTier = 'free';
    next.billingStatus = 'cancelled';
    next.cancelledAt = nowIso;
    next.pausedUntil = undefined;
    next.cancelReason = (options.reason || (action === 'downgrade' ? 'user_downgraded' : 'user_cancelled')).slice(0, 240);
    // Per §8.1: canceling and returning loses $199 grandfather lock
    next.lockedPlanPrice = undefined;
    next.dunningAttempts = 0;
    next.dunningNextRetryAt = undefined;
    return {
      ok: true,
      user: next,
      nextChargeUsd: 0,
      emailNotice: {
        subject: 'Your Prob8 subscription has been cancelled',
        textBody: lostLock
          ? `Your Prob8 Pro plan has been switched to the Free Tier ($0/mo). Your prior $${user.lockedPlanPrice?.toFixed(2)}/mo grandfathered rate has been released; returning later will bill at the prevailing public rate.`
          : 'Your Prob8 Pro plan has been switched to the Free Tier ($0/mo). Your pipeline and saved records remain intact.',
        category: 'billing_lifecycle',
      },
    };
  }

  if (action === 'pause') {
    if (user.subscriptionTier !== 'pro') {
      return { ok: false, error: 'Only active Pro subscriptions can be paused.', user, nextChargeUsd: 0 };
    }
    const days = Math.min(90, Math.max(14, Math.floor(options.pauseDays ?? 30)));
    next.billingStatus = 'paused';
    next.pausedUntil = new Date(nowMs + days * 86_400_000).toISOString();
    next.cancelReason = options.reason ? options.reason.slice(0, 240) : 'temporary_pause';
    return {
      ok: true,
      user: next,
      nextChargeUsd: 0,
      emailNotice: {
        subject: `Prob8 Pro paused for ${days} days`,
        textBody: `Your subscription is paused until ${next.pausedUntil.slice(0, 10)}. Your locked rate of $${resolveRenewalChargeUsd(user, options.activePaidCount).toFixed(2)}/mo is preserved while paused.`,
        category: 'billing_lifecycle',
      },
    };
  }

  if (action === 'resume') {
    if (user.billingStatus !== 'paused') {
      return { ok: false, error: 'Subscription is not currently paused.', user, nextChargeUsd: 0 };
    }
    next.subscriptionTier = 'pro';
    next.billingStatus = 'active';
    next.pausedUntil = undefined;
    return {
      ok: true,
      user: next,
      nextChargeUsd: resolveRenewalChargeUsd(next, options.activePaidCount),
    };
  }

  if (action === 'redeem_free_month') {
    const banked = Math.max(0, Math.floor(user.bankedFreeMonths ?? 0));
    if (banked < 1) {
      return {
        ok: false,
        error: `No banked free month credits available (${REFER_FREE_MONTH_THRESHOLD} paid referrals = 1 free month).`,
        user,
        nextChargeUsd: resolveRenewalChargeUsd(user, options.activePaidCount),
      };
    }
    next.bankedFreeMonths = banked - 1;
    return {
      ok: true,
      user: next,
      nextChargeUsd: 0,
      emailNotice: {
        subject: 'Free Month Credit Applied to Next Billing Cycle',
        textBody: `You redeemed 1 banked Free Month credit ($0 due next cycle). Remaining banked credits: ${next.bankedFreeMonths}.`,
        category: 'billing_credit',
      },
    };
  }

  if (action === 'grant_referral_credit') {
    const totalRefs = Math.max(0, Math.floor((user.paidReferralsCount ?? 0) + 1));
    next.paidReferralsCount = totalRefs;
    if (totalRefs % REFER_FREE_MONTH_THRESHOLD === 0) {
      next.bankedFreeMonths = Math.max(0, Math.floor(user.bankedFreeMonths ?? 0)) + 1;
    }
    return { ok: true, user: next, nextChargeUsd: resolveRenewalChargeUsd(next, options.activePaidCount) };
  }

  if (action === 'record_payment_failed') {
    const attempt = Math.max(0, Math.floor(user.dunningAttempts ?? 0)) + 1;
    next.dunningAttempts = attempt;
    if (attempt >= DUNNING_RETRY_SCHEDULE_DAYS.length) {
      next.billingStatus = 'cancelled';
      next.subscriptionTier = 'free';
      next.cancelledAt = nowIso;
      next.cancelReason = 'dunning_exhausted_14d';
      next.lockedPlanPrice = undefined;
      next.dunningNextRetryAt = undefined;
      return {
        ok: true,
        user: next,
        nextChargeUsd: 0,
        dunningExhausted: true,
        emailNotice: {
          subject: 'Prob8 Pro paused after failed payment retries',
          textBody: 'After 14 days of automated retry attempts, your account was moved cleanly to the Free Tier ($0/mo). Update your payment method anytime to reactivate.',
          category: 'billing_dunning',
        },
      };
    }
    const daysOut = DUNNING_RETRY_SCHEDULE_DAYS[attempt] ?? 14;
    next.billingStatus = 'past_due';
    next.dunningNextRetryAt = new Date(nowMs + daysOut * 86_400_000).toISOString();
    return {
      ok: true,
      user: next,
      nextChargeUsd: resolveRenewalChargeUsd(next, options.activePaidCount),
      dunningExhausted: false,
      emailNotice: {
        subject: `Action needed: Prob8 payment declined (retry ${attempt}/${DUNNING_RETRY_SCHEDULE_DAYS.length})`,
        textBody: `We could not process your Pro renewal. We will automatically retry on ${next.dunningNextRetryAt.slice(0, 10)}. Update your card inside Settings → Subscription.`,
        category: 'billing_dunning',
      },
    };
  }

  if (action === 'record_payment_succeeded') {
    next.billingStatus = 'active';
    next.dunningAttempts = 0;
    next.dunningNextRetryAt = undefined;
    return { ok: true, user: next, nextChargeUsd: resolveRenewalChargeUsd(next, options.activePaidCount) };
  }

  if (action === 'admin_set_vip_lifetime') {
    next.subscriptionTier = 'vip_lifetime';
    next.billingStatus = 'active';
    next.paymentProvider = 'admin_grant';
    next.lockedPlanPrice = 0;
    next.dunningAttempts = 0;
    next.dunningNextRetryAt = undefined;
    next.cancelledAt = undefined;
    next.pausedUntil = undefined;
    return { ok: true, user: next, nextChargeUsd: 0 };
  }

  return { ok: false, error: 'Unsupported subscription action.', user, nextChargeUsd: 0 };
}

export const PPCP_FEE_SCHEDULE = {
  advancedCard: { pct: 0.0289, fixedUsd: 0.29, label: 'PayPal Complete Payments — Advanced Card (2.89% + $0.29)' },
  paypalWallet: { pct: 0.0349, fixedUsd: 0.49, label: 'PayPal Complete Payments — Wallet (3.49% + $0.49)' },
  payoutRails: ['PayPal Payouts', 'Hyperwallet'] as const,
} as const;

export const SUPPORTED_GATEWAY_ADAPTERS: Array<{
  id: PaymentProcessorId;
  name: string;
  mode: 'primary_hosted' | 'legacy_acquired';
  custody: 'zero_custody_hosted';
  feePct: number;
  feeFixedUsd: number;
}> = [
  { id: 'paypal_ppcp', name: 'PayPal Complete Payments (PPCP)', mode: 'primary_hosted', custody: 'zero_custody_hosted', feePct: 0.0289, feeFixedUsd: 0.29 },
  { id: 'paypal', name: 'PayPal Wallet Checkout (PPCP)', mode: 'primary_hosted', custody: 'zero_custody_hosted', feePct: 0.0349, feeFixedUsd: 0.49 },
  { id: 'braintree', name: 'Braintree (Legacy Adapter)', mode: 'legacy_acquired', custody: 'zero_custody_hosted', feePct: 0.0289, feeFixedUsd: 0.29 },
  { id: 'stripe_legacy', name: 'Stripe Legacy (M&A Cohort)', mode: 'legacy_acquired', custody: 'zero_custody_hosted', feePct: 0.029, feeFixedUsd: 0.3 },
  { id: 'paypal_legacy', name: 'PayPal Legacy (M&A Cohort)', mode: 'legacy_acquired', custody: 'zero_custody_hosted', feePct: 0.0349, feeFixedUsd: 0.49 },
];

const ZERO_CUSTODY_FORBIDDEN_KEY_RE =
  /^(pan|card_?number|cardnumber|cc_?number|cvv|cvc|security_?code|routing_?number|account_?number|bank_?account|iban|swift|exp_?month|exp_?year)$/i;

export function hasRawCardOrBankData(payload: unknown, depth = 0): boolean {
  if (!payload || typeof payload !== 'object' || depth > 5) return false;
  if (Array.isArray(payload)) {
    return payload.some((item) => hasRawCardOrBankData(item, depth + 1));
  }
  for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
    if (ZERO_CUSTODY_FORBIDDEN_KEY_RE.test(k.trim())) return true;
    if (v && typeof v === 'object' && hasRawCardOrBankData(v, depth + 1)) return true;
  }
  return false;
}

export interface NormalizedWebhookPayload {
  paymentProvider: PaymentProcessorId;
  transactionId: string;
  eventType: 'subscription.renewed' | 'subscription.created' | 'payment.refunded';
  userEmail: string;
  grossUsd?: number;
  feeUsd: number;
  billingCycleNumber: number;
  affiliateCode?: string;
  cohortTag?: string;
  paymentMethod: 'card' | 'wallet';
}

export function normalizeGatewayWebhook(raw: Record<string, unknown>): NormalizedWebhookPayload | null {
  const providerRaw = String(raw.paymentProvider || raw.processor || raw.provider || 'paypal_ppcp').trim().toLowerCase();
  const providerMap: Record<string, PaymentProcessorId> = {
    paypal_ppcp: 'paypal_ppcp',
    ppcp: 'paypal_ppcp',
    paypal: 'paypal_ppcp',
    braintree: 'braintree',
    stripe_legacy: 'stripe_legacy',
    stripe: 'stripe_legacy',
    paypal_legacy: 'paypal_legacy',
  };
  const paymentProvider = providerMap[providerRaw] || 'paypal_ppcp';

  // Extract transaction ID across PPCP / Braintree / Stripe Legacy / generic shapes
  const transactionId = String(
    raw.transactionId ||
      raw.transaction_id ||
      raw.externalOrderId ||
      (raw.resource && typeof raw.resource === 'object' ? (raw.resource as Record<string, unknown>).id : '') ||
      (raw.data && typeof raw.data === 'object' && (raw.data as Record<string, unknown>).object && typeof (raw.data as Record<string, unknown>).object === 'object'
        ? ((raw.data as Record<string, unknown>).object as Record<string, unknown>).id
        : '') ||
      ''
  ).trim();

  const eventRaw = String(raw.eventType || raw.event_type || raw.type || 'subscription.renewed').toLowerCase();
  const eventType: NormalizedWebhookPayload['eventType'] = eventRaw.includes('refund') || eventRaw.includes('reversal') || eventRaw.includes('chargeback')
    ? 'payment.refunded'
    : eventRaw.includes('created') || eventRaw.includes('activated')
      ? 'subscription.created'
      : 'subscription.renewed';

  const userEmail = String(raw.userEmail || raw.user_email || raw.customerEmail || '').trim().toLowerCase();
  if (!transactionId || !userEmail || !userEmail.includes('@')) return null;

  const grossCandidate = raw.grossUsd ?? raw.gross_usd ?? raw.amount;
  const grossUsd =
    grossCandidate !== undefined && grossCandidate !== null && Number.isFinite(Number(grossCandidate))
      ? Number(Number(grossCandidate).toFixed(2))
      : undefined;

  const paymentMethod: 'card' | 'wallet' = String(raw.paymentMethod || '').toLowerCase() === 'wallet' || paymentProvider === 'paypal_legacy' ? 'wallet' : 'card';
  const feeSchedule = paymentMethod === 'wallet' ? PPCP_FEE_SCHEDULE.paypalWallet : PPCP_FEE_SCHEDULE.advancedCard;
  const feeUsd = grossUsd !== undefined && grossUsd > 0
    ? Number((grossUsd * feeSchedule.pct + feeSchedule.fixedUsd).toFixed(2))
    : 0;

  const cycle = Math.max(1, Math.floor(Number(raw.billingCycleNumber || raw.billing_cycle_number || 1) || 1));
  return {
    paymentProvider,
    transactionId,
    eventType,
    userEmail,
    grossUsd,
    feeUsd,
    billingCycleNumber: cycle,
    affiliateCode: raw.affiliateCode ? String(raw.affiliateCode).trim().toUpperCase() : undefined,
    cohortTag: raw.cohortTag ? String(raw.cohortTag).trim().toLowerCase() : undefined,
    paymentMethod,
  };
}

export const COMMISSION_STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ['approved', 'reversed'],
  approved: ['paid', 'reversed'],
  paid: ['reversed'],
  reversed: [],
};

export function canTransitionCommissionStatus(
  fromStatus: AffiliateCommissionLedgerEntry['commissionStatus'],
  toStatus: AffiliateCommissionLedgerEntry['commissionStatus']
): boolean {
  return Boolean(COMMISSION_STATUS_TRANSITIONS[fromStatus]?.includes(toStatus));
}

export interface StateSalesTaxNexusRow {
  stateCode: string;
  grossUsd: number;
  transactionCount: number;
  revenueThresholdUsd: number;
  txnThreshold: number;
  nexusTriggered: boolean;
  pctOfThreshold: number;
}

export function calculateStateSalesTaxNexus(
  transactions: LedgerTransaction[],
  users: Array<Pick<RegisteredUserRecord, 'email' | 'homeState'>>
): StateSalesTaxNexusRow[] {
  const stateByEmail = new Map<string, string>();
  for (const u of users) {
    if (u.homeState) stateByEmail.set(u.email.toLowerCase(), u.homeState.toUpperCase());
  }
  const agg = new Map<string, { grossUsd: number; count: number }>();
  for (const t of transactions) {
    if (t.status !== 'paid' || t.grossUsd <= 0) continue;
    const st = stateByEmail.get(t.userEmail.toLowerCase()) || 'UNASSIGNED';
    const cur = agg.get(st) || { grossUsd: 0, count: 0 };
    cur.grossUsd += t.grossUsd;
    cur.count += 1;
    agg.set(st, cur);
  }
  const REVENUE_THRESHOLD = 100_000;
  const TXN_THRESHOLD = 200;
  return Array.from(agg.entries())
    .map(([stateCode, v]) => {
      const grossUsd = Number(v.grossUsd.toFixed(2));
      const pctOfThreshold = Number(
        Math.min(100, Math.max((grossUsd / REVENUE_THRESHOLD) * 100, (v.count / TXN_THRESHOLD) * 100)).toFixed(1)
      );
      return {
        stateCode,
        grossUsd,
        transactionCount: v.count,
        revenueThresholdUsd: REVENUE_THRESHOLD,
        txnThreshold: TXN_THRESHOLD,
        nexusTriggered: grossUsd >= REVENUE_THRESHOLD || v.count >= TXN_THRESHOLD,
        pctOfThreshold,
      };
    })
    .sort((a, b) => b.grossUsd - a.grossUsd);
}


