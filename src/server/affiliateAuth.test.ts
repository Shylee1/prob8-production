import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  IsolatedAffiliateAuthStore,
  compute1099NecStatus,
  issueAffiliateSessionToken,
  renderOfflineAffiliateQrSvg,
  verifyAffiliateSessionToken,
} from './affiliateAuth.ts';

describe('affiliateAuth isolated portal (§7.2)', () => {
  it('registers partner with scrypt password, enforces unique referral codes, and issues/verifies isolated session tokens', () => {
    const store = new IsolatedAffiliateAuthStore();
    const res1 = store.register({
      fullName: 'Jordan Partner',
      email: 'partner@example.com',
      password: 'StrongPassword99!',
      stateOfResidence: 'TX',
      referralCode: 'jordan26',
      payoutMethod: 'PayPal',
      payoutDestination: 'partner@example.com',
      taxFormType: 'W-9',
      signedFullName: 'Jordan Partner',
      signedStateAgreement: true,
      signedFtcDisclosure: true,
      signedTaxForm: true,
    });
    assert.equal(res1.ok, true);
    assert.ok(res1.account);
    assert.equal(res1.account!.referralCode, 'JORDAN26');
    assert.ok(!res1.account!.passwordHash.includes('StrongPassword99!'));

    const dupCode = store.register({
      fullName: 'Other Partner',
      email: 'other@example.com',
      password: 'StrongPassword99!',
      stateOfResidence: 'OH',
      referralCode: 'JORDAN26',
      payoutMethod: 'PayPal',
      payoutDestination: 'other@example.com',
      taxFormType: 'W-9',
      signedFullName: 'Other Partner',
      signedStateAgreement: true,
      signedFtcDisclosure: true,
      signedTaxForm: true,
    });
    assert.equal(dupCode.ok, false);
    assert.match(dupCode.error || '', /already taken/i);

    const authOk = store.authenticate('partner@example.com', 'StrongPassword99!');
    assert.equal(authOk.ok, true);
    const authBad = store.authenticate('partner@example.com', 'WrongPass123!');
    assert.equal(authBad.ok, false);

    const token = issueAffiliateSessionToken(res1.account!);
    const payload = verifyAffiliateSessionToken(token);
    assert.ok(payload);
    assert.equal(payload!.referralCode, 'JORDAN26');
    assert.equal(verifyAffiliateSessionToken(`${token}tampered`), null);
  });

  it('tracks $600 1099-NEC threshold and triggers tax-hold guard without signed W-9', () => {
    const hold = compute1099NecStatus({ annualPaidUsd: 450, pendingOwedUsd: 200, taxFormType: 'W-9', signedTaxForm: false });
    assert.equal(hold.requires1099Nec, true);
    assert.equal(hold.taxHoldActive, true);
    assert.equal(hold.progressPct, 100);

    const clear = compute1099NecStatus({ annualPaidUsd: 450, pendingOwedUsd: 200, taxFormType: 'W-9', signedTaxForm: true });
    assert.equal(clear.taxHoldActive, false);

    const intl = compute1099NecStatus({ annualPaidUsd: 900, pendingOwedUsd: 0, taxFormType: 'W-8BEN', signedTaxForm: true });
    assert.equal(intl.requires1099Nec, false);
    assert.equal(intl.taxHoldActive, false);
  });

  it('generates offline SVG QR codes without external API calls', async () => {
    const svg = await renderOfflineAffiliateQrSvg('https://prob8.app/app?ref=JORDAN26');
    assert.ok(svg.includes('<svg'));
    assert.ok(svg.includes('</svg>'));
  });
});
