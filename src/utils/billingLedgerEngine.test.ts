import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrandfatheredUserBillingMetadata,
  calculateCohortEarnoutSummary,
  calculateStateSalesTaxNexus,
  calculateSubscriptionChargeUsd,
  canTransitionCommissionStatus,
  getPublicPricingSnapshot,
  getPublicProPriceUsd,
  hasRawCardOrBankData,
  isForbiddenLifetimePromoCode,
  normalizeGatewayWebhook,
  processWebhookIdempotently,
  resolveRenewalChargeUsd,
  transitionSubscriptionState,
  type WebhookIngestionState,
} from './billingLedgerEngine';
import type { RegisteredUserRecord } from '../types';

test('Rule 1-3: Preserves payment_provider, external_customer_id, cohort_tag, and locked_plan_price across price increases & M&A acquisitions', () => {
  assert.equal(getPublicProPriceUsd(999), 199);
  assert.equal(getPublicProPriceUsd(1000), 299);

  const earlyAdopterMeta = buildGrandfatheredUserBillingMetadata({
    paymentProvider: 'paypal_ppcp',
    externalCustomerId: 'ppcp_cust_100',
    acquisitionSource: 'affiliate_alex',
    cohortTag: 'affiliate_alex',
    referredByAffiliateId: 'aff_1',
    activePaidCount: 450,
  });
  assert.equal(earlyAdopterMeta.lockedPlanPrice, 199);

  const acquiredLegacyMeta = buildGrandfatheredUserBillingMetadata({
    paymentProvider: 'stripe_legacy',
    externalCustomerId: 'cus_legacy_999',
    acquisitionSource: 'acquired_competitor_a',
    cohortTag: 'acquired_competitor_a',
    lockedPlanPrice: 129.0,
    activePaidCount: 1500,
  });
  assert.equal(acquiredLegacyMeta.lockedPlanPrice, 129);
  assert.equal(acquiredLegacyMeta.paymentProvider, 'stripe_legacy');

  // Even after global price hits $299, grandfathered and acquired users pay strictly their locked rate
  assert.equal(
    resolveRenewalChargeUsd({ subscriptionTier: 'pro', lockedPlanPrice: earlyAdopterMeta.lockedPlanPrice }, 1500),
    199
  );
  assert.equal(
    resolveRenewalChargeUsd({ subscriptionTier: 'pro', lockedPlanPrice: acquiredLegacyMeta.lockedPlanPrice }, 1500),
    129
  );
});

test('Rule 4-5: Webhook idempotency prevents double payouts/revenue while isolating acquisition cohort earnouts and 12-month affiliate cap', () => {
  const state: WebhookIngestionState = {
    webhookEvents: [],
    transactions: [],
    commissionLedger: [],
  };

  const affUser: RegisteredUserRecord = {
    id: 'user_aff_1',
    email: 'buyer1@prob8.app',
    fullName: 'Buyer One',
    signedUpAt: '2026-01-01T00:00:00Z',
    subscriptionTier: 'pro',
    paymentProvider: 'paypal_ppcp',
    externalCustomerId: 'ppcp_u1',
    acquisitionSource: 'affiliate_alex',
    cohortTag: 'affiliate_alex',
    lockedPlanPrice: 199,
    referredByAffiliateId: 'aff_alex',
    isAdmin: false,
    forcePasswordChange: false,
  };

  const acqUser: RegisteredUserRecord = {
    id: 'user_acq_1',
    email: 'legacy@competitor-a.com',
    fullName: 'Legacy User',
    signedUpAt: '2025-06-01T00:00:00Z',
    subscriptionTier: 'pro',
    paymentProvider: 'stripe_legacy',
    externalCustomerId: 'cus_acq_1',
    acquisitionSource: 'acquired_competitor_a',
    cohortTag: 'acquired_competitor_a',
    lockedPlanPrice: 149,
    isAdmin: false,
    forcePasswordChange: false,
  };

  // Initial renewal succeeds
  const first = processWebhookIdempotently(state, {
    eventId: 'evt_1',
    paymentProvider: 'paypal_ppcp',
    transactionId: 'txn_ppcp_1001',
    eventType: 'subscription.renewed',
    payloadSha256: 'hash1',
    user: affUser,
    feeUsd: 6.04,
    billingCycleNumber: 3,
    activePaidCount: 1200,
    affiliateCode: 'ALEX8',
    affiliateActivePaidCount: 30, // Silver = 30%
    receivedAtIso: '2026-03-01T12:00:00Z',
  });

  assert.equal(first.applied, true);
  assert.equal(first.duplicateIgnored, false);
  assert.equal(first.chargedUsd, 199);
  assert.equal(first.commissionEntry?.commissionStatus, 'pending');
  assert.equal(first.commissionEntry?.commissionUsd, 59.7);

  // Duplicate webhook ping for same transaction_id MUST be ignored cleanly
  const dup = processWebhookIdempotently(state, {
    eventId: 'evt_1_retry',
    paymentProvider: 'paypal_ppcp',
    transactionId: 'txn_ppcp_1001',
    eventType: 'subscription.renewed',
    payloadSha256: 'hash1',
    user: affUser,
    feeUsd: 6.04,
    billingCycleNumber: 3,
    activePaidCount: 1200,
    affiliateCode: 'ALEX8',
    affiliateActivePaidCount: 30,
    receivedAtIso: '2026-03-01T12:05:00Z',
  });

  assert.equal(dup.applied, false);
  assert.equal(dup.duplicateIgnored, true);
  assert.equal(state.transactions.length, 1);
  assert.equal(state.commissionLedger.length, 1);

  // Acquired competitor renewal on stripe_legacy bills locked $149 rate and stays isolated in cohort earnout summary
  const acqRenewal = processWebhookIdempotently(state, {
    eventId: 'evt_2',
    paymentProvider: 'stripe_legacy',
    transactionId: 'ch_stripe_legacy_77',
    eventType: 'subscription.renewed',
    payloadSha256: 'hash2',
    user: acqUser,
    feeUsd: 4.62,
    billingCycleNumber: 14,
    activePaidCount: 1200,
    receivedAtIso: '2026-03-02T10:00:00Z',
  });
  assert.equal(acqRenewal.applied, true);
  assert.equal(acqRenewal.chargedUsd, 149);

  // Affiliate month 13+ renewal decays commission cleanly to $0 (null ledger entry)
  const month13 = processWebhookIdempotently(state, {
    eventId: 'evt_3',
    paymentProvider: 'paypal_ppcp',
    transactionId: 'txn_ppcp_1013',
    eventType: 'subscription.renewed',
    payloadSha256: 'hash3',
    user: affUser,
    feeUsd: 6.04,
    billingCycleNumber: 13,
    activePaidCount: 1200,
    affiliateCode: 'ALEX8',
    affiliateActivePaidCount: 30,
    receivedAtIso: '2027-01-01T12:00:00Z',
  });
  assert.equal(month13.applied, true);
  assert.equal(month13.commissionEntry, null);

  // Seller-financed earnout isolation verifies acquired_competitor_a excludes all affiliate/organic Prob8 revenue
  const earnout = calculateCohortEarnoutSummary(state.transactions, 'acquired_competitor_a', 20);
  assert.equal(earnout.paidRenewalsCount, 1);
  assert.equal(earnout.grossRevenueUsd, 149);
  assert.equal(earnout.netRevenueUsd, 144.38);
  assert.equal(earnout.earnoutPayoutDueUsd, 28.88);
});

test('§8.1 Autonomous pricing snapshot, cancel loses $199 lock, annual 2-months-free, Refer-3 manual redemption, 14-day dunning & zero lifetime codes', () => {
  const pre = getPublicPricingSnapshot(998);
  assert.equal(pre.proMonthlyUsd, 199);
  assert.equal(pre.earlyAdopterRemaining, 2);
  assert.equal(pre.proAnnualUsd, 1990);
  assert.equal(pre.lifetimePubliclyAvailable, false);
  assert.equal(pre.autoLaunchDiscountUsd, 0);

  const post = getPublicPricingSnapshot(1000);
  assert.equal(post.proMonthlyUsd, 299);
  assert.equal(post.earlyAdopterRemaining, 0);
  assert.equal(post.earlyAdopterActive, false);
  assert.equal(post.proAnnualUsd, 2990);

  // Annual 2-months-free calculation
  assert.deepEqual(
    calculateSubscriptionChargeUsd({ monthlyRateUsd: 199, interval: 'annual' }),
    { grossUsd: 1990, billingInterval: 'annual', appliedFreeMonth: false }
  );

  // Forbidden lifetime promo codes rejected
  assert.equal(isForbiddenLifetimePromoCode('LIFETIME100'), true);
  assert.equal(isForbiddenLifetimePromoCode('VIP_LIFE'), true);
  assert.equal(isForbiddenLifetimePromoCode('FALL20'), false);

  const baseUser: RegisteredUserRecord = {
    id: 'u_81',
    email: 'early@prob8.app',
    fullName: 'Early Investor',
    signedUpAt: '2026-01-01T00:00:00Z',
    subscriptionTier: 'free',
    isAdmin: false,
    forcePasswordChange: false,
    bankedFreeMonths: 0,
    paidReferralsCount: 2,
  };

  // Subscribe under cap -> locked $199
  const act1 = transitionSubscriptionState(baseUser, 'activate_pro', { activePaidCount: 420 });
  assert.equal(act1.ok, true);
  assert.equal(act1.user.lockedPlanPrice, 199);
  assert.equal(act1.nextChargeUsd, 199);

  // 3rd paid referral grants 1 banked credit without auto-applying
  const ref3 = transitionSubscriptionState(act1.user, 'grant_referral_credit', { activePaidCount: 421 });
  assert.equal(ref3.user.bankedFreeMonths, 1);

  // Manual redemption zeroes next cycle and decrements credit
  const red = transitionSubscriptionState(ref3.user, 'redeem_free_month', { activePaidCount: 421 });
  assert.equal(red.ok, true);
  assert.equal(red.nextChargeUsd, 0);
  assert.equal(red.user.bankedFreeMonths, 0);
  assert.equal(transitionSubscriptionState(red.user, 'redeem_free_month', { activePaidCount: 421 }).ok, false);

  // Pause retains $199 lock; resume restores active
  const paused = transitionSubscriptionState(red.user, 'pause', { activePaidCount: 1200, pauseDays: 30 });
  assert.equal(paused.user.billingStatus, 'paused');
  assert.equal(paused.user.lockedPlanPrice, 199);
  const resumed = transitionSubscriptionState(paused.user, 'resume', { activePaidCount: 1200 });
  assert.equal(resumed.user.billingStatus, 'active');
  assert.equal(resumed.nextChargeUsd, 199);

  // Cancel loses $199 grandfather lock when returning after 1,000 paid subs
  const cancelled = transitionSubscriptionState(resumed.user, 'cancel', { activePaidCount: 1200, reason: 'budget' });
  assert.equal(cancelled.user.subscriptionTier, 'free');
  assert.equal(cancelled.user.lockedPlanPrice, undefined);
  const returned = transitionSubscriptionState(cancelled.user, 'activate_pro', { activePaidCount: 1200 });
  assert.equal(returned.user.lockedPlanPrice, 299);

  // 14-day dunning retries exhaust on 4th failure
  let dUser = returned.user;
  for (let i = 1; i <= 3; i++) {
    const r = transitionSubscriptionState(dUser, 'record_payment_failed', { activePaidCount: 1200 });
    assert.equal(r.user.billingStatus, 'past_due');
    assert.equal(r.dunningExhausted, false);
    dUser = r.user;
  }
  const exhausted = transitionSubscriptionState(dUser, 'record_payment_failed', { activePaidCount: 1200 });
  assert.equal(exhausted.dunningExhausted, true);
  assert.equal(exhausted.user.subscriptionTier, 'free');
  assert.equal(exhausted.user.billingStatus, 'cancelled');
});

test('§8.2 Zero-custody PAN guard, pluggable PPCP/legacy webhook normalizer, commission state transitions & sales-tax nexus', () => {
  // Zero-custody rejects raw card or bank keys even nested
  assert.equal(hasRawCardOrBankData({ userEmail: 'a@b.com', cardNumber: '4111' }), true);
  assert.equal(hasRawCardOrBankData({ nested: { cvv: '123' } }), true);
  assert.equal(hasRawCardOrBankData({ nested: { routing_number: '021000021' } }), true);
  assert.equal(hasRawCardOrBankData({ processor: 'paypal_ppcp', transactionId: 'PP-1', userEmail: 'a@b.com' }), false);

  // Normalizes PPCP Advanced Card (2.89% + $0.29) and Stripe Legacy webhooks cleanly
  const ppcp = normalizeGatewayWebhook({
    processor: 'paypal_ppcp',
    resource: { id: 'PPCP_TXN_99' },
    event_type: 'BILLING.SUBSCRIPTION.RENEWED',
    userEmail: 'buyer@prob8.app',
    grossUsd: 199,
  });
  assert.ok(ppcp);
  assert.equal(ppcp.paymentProvider, 'paypal_ppcp');
  assert.equal(ppcp.transactionId, 'PPCP_TXN_99');
  assert.equal(ppcp.feeUsd, 6.04);

  const legacy = normalizeGatewayWebhook({
    provider: 'stripe_legacy',
    data: { object: { id: 'ch_leg_1' } },
    type: 'charge.refunded',
    userEmail: 'old@competitor.com',
  });
  assert.ok(legacy);
  assert.equal(legacy.paymentProvider, 'stripe_legacy');
  assert.equal(legacy.eventType, 'payment.refunded');

  // Commission lifecycle transitions
  assert.equal(canTransitionCommissionStatus('pending', 'approved'), true);
  assert.equal(canTransitionCommissionStatus('pending', 'paid'), false);
  assert.equal(canTransitionCommissionStatus('approved', 'paid'), true);
  assert.equal(canTransitionCommissionStatus('paid', 'reversed'), true);
  assert.equal(canTransitionCommissionStatus('reversed', 'approved'), false);

  // Sales-tax nexus summary
  const nexus = calculateStateSalesTaxNexus(
    [
      {
        id: 't1',
        date: '2026-01-01T00:00:00Z',
        userId: 'u1',
        userEmail: 'tx@prob8.app',
        plan: 'Prob8 Pro',
        processor: 'paypal_ppcp',
        grossUsd: 199,
        feeUsd: 6.04,
        netUsd: 192.96,
        status: 'paid',
      },
    ],
    [{ email: 'tx@prob8.app', homeState: 'TX' }]
  );
  assert.equal(nexus[0].stateCode, 'TX');
  assert.equal(nexus[0].grossUsd, 199);
  assert.equal(nexus[0].nexusTriggered, false);
});


