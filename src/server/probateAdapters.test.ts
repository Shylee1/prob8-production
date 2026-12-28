import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  AUTO_SKIP_TRACE_ON_INGESTION,
  PROBATE_ADAPTER_REGISTRY,
  buildBaselineCountyPortalRegistry,
  buildCountySearchUrl,
  computeJitteredDelayMs,
  detectWafOrThrottleResponse,
  getAdapterAuditSummary,
  getAdapterForState,
  parseProbateDocketListingHtml,
} from './probateAdapters.ts';
import {
  createInitialCourthouseState,
  evaluateDormantAutoResume,
} from '../utils/courthouseSync.ts';
import { Prob8PersistenceStore } from './persistenceStore.ts';
import { MAX_SEED_CHUNK_BYTES, writeChunkedJsonlGz } from './seedBootstrapper.ts';

describe('probateAdapters & dormant auto-wake (§4.1)', () => {
  it('registers all 14 SQL-constrained zero-fee adapter types and covers all 51 jurisdictions', () => {
    const summary = getAdapterAuditSummary();
    assert.equal(summary.totalAdapters, 14);
    assert.equal(summary.totalJurisdictionsCovered, 51);
    assert.equal(summary.portalFeeUsd, 0);
    assert.equal(summary.autoSkipTraceOnIngestion, false);
    assert.equal(AUTO_SKIP_TRACE_ON_INGESTION, false);

    const portals = buildBaselineCountyPortalRegistry();
    assert.equal(portals.length, 51);
    for (const portal of portals) {
      assert.ok(portal.adapterType in PROBATE_ADAPTER_REGISTRY);
      assert.match(portal.probateSearchUrl, /^https:\/\//);
      assert.equal(portal.crawlEnabled, false, `${portal.stateCode} must remain disabled until source authorization is verified`);
      assert.equal(portal.lastStatus, 'authorization_required');
    }

    assert.equal(getAdapterForState('OK').adapterType, 'oscn');
    assert.equal(getAdapterForState('WI').adapterType, 'wcca');
    assert.equal(getAdapterForState('IN').adapterType, 'mycase_in');
    assert.equal(getAdapterForState('MO').adapterType, 'casenet_mo');
    assert.equal(getAdapterForState('PA').adapterType, 'pa_ujs');
    assert.equal(getAdapterForState('MD').adapterType, 'md_casesearch');
    assert.equal(getAdapterForState('NY').adapterType, 'ny_websurrogate');
    assert.equal(getAdapterForState('AL').adapterType, 'public_notice_aggregator');
  });

  it('builds county URLs, computes jittered pacing delays, detects WAF responses, and parses docket HTML', () => {
    const oscn = getAdapterForState('OK');
    assert.equal(
      buildCountySearchUrl(oscn, 'Oklahoma County', 'OK'),
      'https://www.oscn.net/dockets/Results.aspx?db=oklahoma&dcct=PB'
    );

    assert.equal(computeJitteredDelayMs(oscn, 0), oscn.baseDelayMs);
    assert.equal(computeJitteredDelayMs(oscn, 1), oscn.baseDelayMs + oscn.jitterMaxMs);
    assert.equal(detectWafOrThrottleResponse(429, ''), true);
    assert.equal(detectWafOrThrottleResponse(200, 'Attention Required! Cloudflare cf-ray'), true);
    assert.equal(detectWafOrThrottleResponse(200, '<html>Probate Docket</html>'), false);

    const html = `
      <table>
        <tr><td><a href="/dockets/GetCaseInformation.aspx?db=oklahoma&number=PB-2026-1042">PB-2026-1042 Estate of Sample</a></td></tr>
        <tr><td><a href="/dockets/GetCaseInformation.aspx?db=oklahoma&number=PB-2026-1042">Duplicate Link PB-2026-1042</a></td></tr>
        <tr><td><a href="javascript:alert(1)">2026-PR-8821 Safe Scheme</a></td></tr>
      </table>
    `;
    const parsed = parseProbateDocketListingHtml(html, {
      stateCode: 'OK',
      countyName: 'Oklahoma County',
      adapterType: 'oscn',
      baseUrl: 'https://www.oscn.net',
    });
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].caseNumber, 'PB-2026-1042');
    assert.equal(parsed[0].docketUrl, 'https://www.oscn.net/dockets/GetCaseInformation.aspx?db=oklahoma&number=PB-2026-1042');
    // javascript: URL rejected back to safe baseUrl
    assert.equal(parsed[1].docketUrl, 'https://www.oscn.net');
  });

  it('keeps courthouseSyncPaused = true until activePaidCount >= 1, then auto-resumes', async () => {
    const state = createInitialCourthouseState(0);
    assert.equal(state.courthouseSyncPaused, true);
    assert.equal(state.activePaidCount, 0);

    const stillPaused = evaluateDormantAutoResume(state, 0);
    assert.equal(stillPaused.paused, true);
    assert.equal(stillPaused.resumedNow, false);

    const resumed = evaluateDormantAutoResume(state, 1);
    assert.equal(resumed.paused, false);
    assert.equal(resumed.resumedNow, true);
    assert.ok(state.autoResumedAt);

    // Founder admin account alone must not wake dormant sync
    const store = new Prob8PersistenceStore();
    assert.equal(await store.getActivePaidSubscriberCount(), 0);
  });

  it('writes compressed county portal seed chunks strictly below 95MB ceiling', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prob8-chunks-'));
    try {
      const portals = buildBaselineCountyPortalRegistry();
      const chunks = writeChunkedJsonlGz(
        tmpDir,
        '002-test-portals',
        portals.map((p) => ({ kind: 'county_portal' as const, data: p }))
      );
      assert.ok(chunks.length >= 1);
      for (const chunk of chunks) {
        assert.ok(chunk.compressedBytes < MAX_SEED_CHUNK_BYTES);
        assert.ok(fs.existsSync(chunk.filePath));
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
