import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COURT_SOURCE_POLICIES,
  canAutomateSource,
  classifySourceResponse,
  computeConservativeDelayMs,
  parseRetryAfter,
} from './sourceAccessPolicy.ts';

describe('court source authorization and conservative access controls', () => {
  it('fails closed for every adapter until endpoint-specific authorization is verified', () => {
    for (const [source, p] of Object.entries(COURT_SOURCE_POLICIES)) {
      assert.equal(p.maxConcurrentRequests, 1, source);
      assert.equal(p.robotsTxtRequired, true, source);
      assert.equal(canAutomateSource(source as keyof typeof COURT_SOURCE_POLICIES, {
        approved: false, robotsAllowed: false,
      }).allowed, false, source);
    }
  });

  it('hard-blocks sources whose official rules prohibit automated collection', () => {
    assert.equal(COURT_SOURCE_POLICIES.mycase_in.authorization, 'prohibited');
    assert.equal(COURT_SOURCE_POLICIES.casenet_mo.authorization, 'prohibited');
    assert.equal(canAutomateSource('mycase_in', {
      approved: true, robotsAllowed: true, termsReviewedAt: '2026-12-28',
      authorizationReference: 'operator override',
    }).allowed, false);
    assert.equal(canAutomateSource('casenet_mo', {
      approved: true, robotsAllowed: true, termsReviewedAt: '2026-12-28',
      authorizationReference: 'operator override',
    }).allowed, false);
  });

  it('requires written agreement for WCCA and does not infer permission from public access', () => {
    assert.equal(COURT_SOURCE_POLICIES.wcca.authorization, 'agreement_required');
    assert.equal(canAutomateSource('wcca', {
      approved: true, robotsAllowed: true, termsReviewedAt: '2026-12-28',
      authorizationReference: 'public website',
    }).allowed, false);
    assert.equal(canAutomateSource('wcca', {
      approved: true, robotsAllowed: true, termsReviewedAt: '2026-12-28',
      authorizationReference: 'signed bulk agreement', agreementVerified: true,
    }).allowed, true);
  });

  it('allows only explicit, documented authorization and robots permission', () => {
    const p = COURT_SOURCE_POLICIES.oscn;
    const allowed = canAutomateSource('oscn', {
      approved: true, robotsAllowed: true, termsReviewedAt: '2026-12-28',
      authorizationReference: 'written permission ref',
    });
    assert.equal(allowed.allowed, false); // registry remains pending_review until reviewed in code
    assert.ok(p.minimumIntervalMs >= 10_000);
  });

  it('parses Retry-After delta seconds and HTTP dates', () => {
    assert.equal(parseRetryAfter('3'), 3000);
    assert.equal(parseRetryAfter('invalid'), null);
    assert.equal(parseRetryAfter('Thu, 01 Jan 1970 00:00:05 GMT', 1000), 4000);
  });

  it('pauses rather than rotating IPs or bypassing challenges', () => {
    assert.equal(classifySourceResponse(403), 'pause_source');
    assert.equal(classifySourceResponse(429), 'pause_source');
    assert.equal(classifySourceResponse(503), 'pause_source');
    assert.equal(classifySourceResponse(200, 'Please verify you are human'), 'pause_source');
    assert.equal(classifySourceResponse(200, 'ok'), 'continue');
  });

  it('uses conservative minimum intervals and exponential backoff', () => {
    assert.equal(computeConservativeDelayMs('oscn', 0), 10_000);
    assert.equal(computeConservativeDelayMs('oscn', 2), 40_000);
    assert.equal(computeConservativeDelayMs('oscn', 0, 60_000), 60_000);
    assert.equal(computeConservativeDelayMs('oscn', 0, null, 1), 11_000);
  });
});
