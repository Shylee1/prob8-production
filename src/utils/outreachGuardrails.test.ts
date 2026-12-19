import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildStateClosingGuardrails,
  computeStrictestOutreachRule,
  evaluateOutreachCompliance,
  isKnownTcpLitigatorNumber,
  normalizeUsPhone,
} from './outreachGuardrails.ts';
import { buildLocalizedLoiTemplate } from './countyResources.ts';
import type { PropertyRecord } from '../types.ts';

function makeSampleProperty(state: string, county: string): PropertyRecord {
  return {
    id: `prop-${state.toLowerCase()}-1`,
    address: '100 Main St',
    city: 'Sample City',
    state,
    zip: '00000',
    county,
    apn: 'APN-12345',
    lat: 35.0,
    lng: -97.0,
    decedentName: 'Estate of Sample Decedent',
    executorName: 'Sample Executor',
    probateCaseNumber: 'PB-2026-001',
    courtName: `${county} Probate Court`,
    filingDate: '2026-10-01T00:00:00.000Z',
    estimatedValue: 350000,
    beds: 3,
    baths: 2,
    sqft: 1800,
    yearBuilt: 1980,
    lotSizeSqft: 7200,
    propertyType: 'Single Family',
    equityPct: 65,
    status: 'active',
    images: [],
    assessorData: {
      assessedValue: 260000,
      annualTaxes: 3200,
      taxYear: 2026,
    },
  } as unknown as PropertyRecord;
}

describe('outreachGuardrails (§3.3)', () => {
  it('computes strictest intersection of Home State and Recipient Property State', () => {
    // AZ allows 21:00, PA bans Sunday + 20:00, FL caps 3/24h
    const rule = computeStrictestOutreachRule('PA', 'AZ');
    assert.equal(rule.curfewStart, '08:00');
    assert.equal(rule.curfewEnd, '20:00');
    assert.equal(rule.sundayCallsProhibited, true);
    assert.equal(rule.bereavementBufferDays, 14);

    const flRule = computeStrictestOutreachRule('TX', 'FL');
    assert.equal(flRule.curfewEnd, '20:00');
    assert.equal(flRule.maxCallsPer24h, 3);

    const okRule = computeStrictestOutreachRule('OK', 'CA');
    assert.equal(okRule.maxCallsPer24h, 3);
  });

  it('blocks calls outside recipient timezone curfew hours (8 AM-8 PM)', () => {
    // 2026-12-16 01:30 UTC is 20:30 ET (Wednesday) -> blocked under 08:00-20:00
    const res = evaluateOutreachCompliance({
      userHomeState: 'OH',
      recipientState: 'NY',
      channel: 'call',
      phoneNumber: '212-555-0142',
      filingDate: '2026-10-01T00:00:00.000Z',
      now: '2026-12-16T01:30:00.000Z',
    });
    assert.equal(res.allowed, false);
    assert.ok(res.blockers.some((b) => b.code === 'CURFEW_HOURS'));
  });

  it('allows calls inside recipient timezone curfew hours on weekdays', () => {
    // 2026-12-16 18:00 UTC is 13:00 ET (Wednesday)
    const res = evaluateOutreachCompliance({
      userHomeState: 'OH',
      recipientState: 'NY',
      channel: 'call',
      phoneNumber: '212-555-0142',
      filingDate: '2026-10-01T00:00:00.000Z',
      now: '2026-12-16T18:00:00.000Z',
    });
    assert.equal(res.allowed, true);
    assert.equal(res.blockers.length, 0);
  });

  it('blocks Sunday calls under PA intersection even if recipient is another state', () => {
    // 2026-12-20 is Sunday; 18:00 UTC is 13:00 ET / 10:00 PT
    const res = evaluateOutreachCompliance({
      userHomeState: 'PA',
      recipientState: 'FL',
      channel: 'call',
      phoneNumber: '305-555-0142',
      filingDate: '2026-10-01T00:00:00.000Z',
      now: '2026-12-20T18:00:00.000Z',
    });
    assert.equal(res.allowed, false);
    assert.ok(res.blockers.some((b) => b.code === 'SUNDAY_BAN'));
  });

  it('enforces FL CS/HB 761 & OK OTSA 3-per-24h contact caps and warns on 2/3', () => {
    const warnRes = evaluateOutreachCompliance({
      userHomeState: 'OH',
      recipientState: 'FL',
      channel: 'sms',
      contactsLast24h: 2,
      filingDate: '2026-10-01T00:00:00.000Z',
      now: '2026-12-16T18:00:00.000Z',
    });
    assert.equal(warnRes.allowed, true);
    assert.ok(warnRes.warnings.some((w) => w.code === 'FREQUENCY_CAP_24H'));

    const blockRes = evaluateOutreachCompliance({
      userHomeState: 'OK',
      recipientState: 'TX',
      channel: 'call',
      contactsLast24h: 3,
      filingDate: '2026-10-01T00:00:00.000Z',
      now: '2026-12-16T18:00:00.000Z',
    });
    assert.equal(blockRes.allowed, false);
    assert.ok(blockRes.blockers.some((b) => b.code === 'FREQUENCY_CAP_24H'));
  });

  it('scrubs Known Serial TCPA Litigator numbers, DNC flags, Global STOP, and <14d bereavement', () => {
    assert.equal(normalizeUsPhone('+1 (312) 555-0199'), '3125550199');
    assert.equal(isKnownTcpLitigatorNumber('(312) 555-0199'), true);
    assert.equal(isKnownTcpLitigatorNumber('555-0100', ['(614) 555-0100']), false);
    assert.equal(isKnownTcpLitigatorNumber('(614) 555-0100', ['6145550100']), true);

    const res = evaluateOutreachCompliance({
      userHomeState: 'OH',
      recipientState: 'OH',
      channel: 'call',
      phoneNumber: '+1 (312) 555-0199',
      targetAddress: '100 Main St, Columbus, OH',
      suppressedTargets: ['100 Main St, Columbus, OH'],
      onFederalDnc: true,
      hasPriorExpressWrittenConsent: false,
      filingDate: '2026-12-15T00:00:00.000Z',
      now: '2026-12-19T18:00:00.000Z',
    });
    assert.equal(res.allowed, false);
    const codes = new Set(res.blockers.map((b) => b.code));
    assert.ok(codes.has('GLOBAL_STOP_SUPPRESSED'));
    assert.ok(codes.has('KNOWN_LITIGATOR'));
    assert.ok(codes.has('DNC_RESTRICTED'));
    assert.ok(codes.has('BEREAVEMENT_BUFFER'));
  });

  it('injects state wholesaling disclosures, NJ attorney review, CA overbid, and FinCEN LLC/trust checklist into LOIs', () => {
    const caLoi = buildLocalizedLoiTemplate(makeSampleProperty('CA', 'Los Angeles County'), 525000, 5000, 30);
    assert.match(caLoi, /IAEA/i);
    assert.match(caLoi, /overbid/i);
    assert.match(caLoi, /FINCEN RESIDENTIAL REAL ESTATE REPORTING CHECKLIST/i);
    assert.match(caLoi, /31 CFR Part 1031/);

    const njLoi = buildLocalizedLoiTemplate(makeSampleProperty('NJ', 'Bergen County'), 410000);
    assert.match(njLoi, /3-business-day Attorney Review/i);

    const okLoi = buildLocalizedLoiTemplate(makeSampleProperty('OK', 'Oklahoma County'), 180000);
    assert.match(okLoi, /OK SB 1075/i);

    const ilLoi = buildLocalizedLoiTemplate(makeSampleProperty('IL', 'Cook County'), 220000);
    assert.match(ilLoi, /225 ILCS 454/i);
    assert.match(ilLoi, /5-business-day Attorney Review/i);

    const scLoi = buildLocalizedLoiTemplate(makeSampleProperty('SC', 'Charleston County'), 290000);
    assert.match(scLoi, /SC HB 4754/i);

    const ncLoi = buildLocalizedLoiTemplate(makeSampleProperty('NC', 'Mecklenburg County'), 310000);
    assert.match(ncLoi, /93A-2/i);

    const nonEntityGuardrails = buildStateClosingGuardrails('OH', {
      isCashTransaction: false,
      isEntityOrTrustBuyer: false,
    });
    assert.equal(nonEntityGuardrails.fincenChecklistRequired, false);
    assert.equal(nonEntityGuardrails.fincenChecklistItems.length, 0);
  });
});
