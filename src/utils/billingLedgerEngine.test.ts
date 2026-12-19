import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrandfatheredUserBillingMetadata,
  calculateCohortEarnoutSummary,
  getPublicProPriceUsd,
  processWebhookIdempotently,
  resolveRenewalChargeUsd,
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
