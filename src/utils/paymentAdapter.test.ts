import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStateLocalizedAffiliateAgreement,
  calculateAffiliateCommission,
  calculateCheckoutTotals,
  exportLedgerToCsv,
  extractReferralParams,
  formatTierLabel,
  isEligibleForAffiliatePayout,
  validatePromoCode,
} from './paymentAdapter';

test('formatTierLabel returns unified §8.1 tier names (zero public Lifetime pricing)', () => {
  assert.equal(formatTierLabel('free'), 'Free Tier ($0/mo)');
  assert.equal(formatTierLabel('pro'), 'Prob8 Pro ($199/$299/mo)');
  assert.equal(formatTierLabel('vip_lifetime'), 'VIP Lifetime ($0 Admin Comp)');
});

test('calculateCheckoutTotals calculates $199 Early Adopter Pro, $0 Admin Comp Lifetime, and $0 trial', () => {
  const pro = calculateCheckoutTotals({ plan: 'pro', processor: 'paddle' });
  assert.equal(pro.grossUsd, 199);
  assert.equal(pro.feeUsd, 10.45);
  assert.equal(pro.netUsd, 188.55);

  const lifetimeComp = calculateCheckoutTotals({ plan: 'vip_lifetime', processor: 'square', discountPct: 10 });
  assert.equal(lifetimeComp.grossUsd, 0);
  assert.equal(lifetimeComp.netUsd, 0);

  const trial = calculateCheckoutTotals({ plan: 'pro', processor: 'paddle', isTrial: true });
  assert.equal(trial.grossUsd, 0);
  assert.equal(trial.netUsd, 0);
});

test('calculateAffiliateCommission applies 25% Bronze entry recurring rate and $0 comp Lifetime math', () => {
  const res = calculateAffiliateCommission(4, 2);
  assert.equal(res.monthlyRecurringUsd, 199);
  assert.equal(res.lifetimeFlatUsd, 0);
  assert.equal(res.totalCommissionUsd, 199);

  assert.equal(isEligibleForAffiliatePayout({ commissionsOwedUsd: 49.99 }), false);
  assert.equal(isEligibleForAffiliatePayout({ commissionsOwedUsd: 50 }), true);
});

test('buildStateLocalizedAffiliateAgreement embeds state jurisdiction, 25%-40% tiered cap, and zero public Lifetime', () => {
  const doc = buildStateLocalizedAffiliateAgreement({
    partnerName: 'Jordan Vance',
    stateOfResidence: 'TX',
    referralCode: 'JORDAN25',
  });
  assert.match(doc, /TX JURISDICTION/);
  assert.match(doc, /25%–40%/);
  assert.match(doc, /Months 1–12/);
  assert.match(doc, /\$0 comp/);
  assert.match(doc, /60-day/);
});

test('exportLedgerToCsv generates valid CSV header and rows', () => {
  const csv = exportLedgerToCsv([
    {
      id: 'txn-1',
      date: '2026-11-14T10:00:00.000Z',
      userId: 'u-1',
      userEmail: 'buyer@example.com',
      plan: 'Prob8 Pro ($199/mo)',
      processor: 'paypal_ppcp',
      grossUsd: 199,
      feeUsd: 6.04,
      netUsd: 192.96,
      status: 'paid',
    },
  ]);
  assert.match(csv, /Transaction ID,Date,User Email/);
  assert.match(csv, /txn-1,2026-11-14,buyer@example\.com,Prob8 Pro \(\$199\/mo\),paypal_ppcp,,199\.00,6\.04,192\.96,paid,/);
});

test('validatePromoCode validates active, paused, exhausted, expired, and unknown codes', () => {
  const promos = [
    {
      id: 'p1',
      code: 'PROBATE50',
      discountPct: 50,
      freeTrialDays: 14,
      expiresAt: '2027-12-31',
      usageLimit: 10,
      timesUsed: 2,
      isActive: true,
    },
    {
      id: 'p2',
      code: 'PAUSED20',
      discountPct: 20,
      freeTrialDays: 7,
      expiresAt: '2027-12-31',
      usageLimit: 10,
      timesUsed: 0,
      isActive: false,
    },
    {
      id: 'p3',
      code: 'MAXEDOUT',
      discountPct: 25,
      freeTrialDays: 7,
      expiresAt: '2027-12-31',
      usageLimit: 5,
      timesUsed: 5,
      isActive: true,
    },
    {
      id: 'p4',
      code: 'EXPIRED10',
      discountPct: 10,
      freeTrialDays: 7,
      expiresAt: '2025-01-01',
      usageLimit: 10,
      timesUsed: 0,
      isActive: true,
    },
  ];
  const refDate = new Date('2026-11-14T12:00:00Z');

  const okRes = validatePromoCode(' probate50 ', promos, refDate);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.discountPct, 50);
  assert.equal(okRes.freeTrialDays, 14);
  assert.equal(okRes.promo?.code, 'PROBATE50');

  assert.equal(validatePromoCode('PAUSED20', promos, refDate).ok, false);
  assert.equal(validatePromoCode('MAXEDOUT', promos, refDate).ok, false);
  assert.equal(validatePromoCode('EXPIRED10', promos, refDate).ok, false);
  assert.equal(validatePromoCode('DOESNOTEXIST', promos, refDate).ok, false);
});

test('extractReferralParams parses ?ref= parameter cleanly', () => {
  assert.deepEqual(extractReferralParams('?ref=founder8'), {
    refCode: 'FOUNDER8',
  });
  assert.deepEqual(extractReferralParams('?ref=vip10'), {
    refCode: 'VIP10',
  });
  assert.deepEqual(extractReferralParams(''), {
    refCode: undefined,
  });
});
