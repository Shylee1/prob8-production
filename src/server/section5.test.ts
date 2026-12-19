import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractProbateDocumentDeterministic } from './documentExtractor.ts';
import {
  buildCanonicalPropertyVaultTree,
  buildOsintDorkTemplates,
  htmlToVaultMarkdown,
  runVaultLint,
  searchVaultNodesBm25,
} from './secondBrainVaults.ts';
import { Prob8PersistenceStore } from './persistenceStore.ts';
import type { PropertyRecord } from '../types.ts';

function sampleProperty(): PropertyRecord {
  return {
    id: 'prop-vault-1',
    apn: '010-222333',
    address: '88 Maple Ln',
    city: 'Columbus',
    state: 'OH',
    zip: '43215',
    county: 'Franklin County',
    probateCaseNumber: '2026-PR-5511',
    decedentName: 'Sample Decedent',
    executorName: 'Sample Executor',
    filingDate: '2026-10-12',
    status: 'active',
    avmValue: 285000,
    assessorData: { assessedValue: 215000, annualTaxes: 2950, taxYear: 2026 },
    courtMinutes: [],
    docketDocuments: [],
    changeHistory: [],
  } as unknown as PropertyRecord;
}

describe('Section 5: Extractor, 5-Vault Second Brain & Cursor Notifications', () => {
  it('§5.1 Stage 1 parses clean digital probate filings deterministically at $0 AI cost', () => {
    const raw = `
      Franklin County Probate Court
      Case No: 2026-PR-9001
      Estate of Jordan Example
      Executor: Taylor Example
      Subject Property: 420 Elm Street
      APN: 010-445566
      Inventory Value: $312,000
      Date Filed: 2026-11-14
      11/14/2026 Petition for Probate filed with clerk
      https://www.franklincountyohio.gov/docket/2026-PR-9001
    `;
    const res = extractProbateDocumentDeterministic(raw);
    assert.equal(res.stageUsed, 'deterministic_pdf');
    assert.equal(res.triageStatus, 'auto_parsed');
    assert.equal(res.fields.caseNumber, '2026-PR-9001');
    assert.equal(res.fields.apn, '010-445566');
    assert.equal(res.fields.valuationUsd, 312000);
    assert.ok(res.fields.docketLinks.length === 1);
  });

  it('§5.1 Stage 2 recovers OCR noise + assessor GIS hints; Stage 3 queues hopeless docs for Admin Manual Triage', () => {
    const noisyOcr = `
      C4se N0: 2026-PR-7744
      Est4te of Alex Sample
      Pers0nal Rep: Morgan Sample
      4PN: 010-889900
    `;
    const s2 = extractProbateDocumentDeterministic(noisyOcr, {
      isScannedHint: true,
      assessorRollHints: [{ apn: '010-889900', address: '123 Oak Rd', assessedValue: 225000 }],
    });
    assert.equal(s2.stageUsed, 'ocr_fuzzy_fallback');
    assert.equal(s2.triageStatus, 'auto_parsed');
    assert.equal(s2.fields.streetAddress, '123 Oak Rd');
    assert.equal(s2.fields.valuationUsd, 225000);

    const hopeless = extractProbateDocumentDeterministic('%%% illegible scan smudge %%%');
    assert.equal(hopeless.stageUsed, 'manual_triage');
    assert.equal(hopeless.triageStatus, 'needs_triage');
  });

  it('§5.2 builds canonical Vault 1 root + 7 child branches, OSINT templates, Turndown MD, BM25 & vault_lint', () => {
    const prop = sampleProperty();
    const tree = buildCanonicalPropertyVaultTree(prop, {
      contacts: [{ name: 'Sample Executor', role: 'PR', phone: '614-555-0101', source: 'OSINT' }],
      cachedAt: '2026-12-19T12:00:00.000Z',
    });
    assert.equal(tree.childBranches.length, 7);
    assert.ok(tree.rootPath.endsWith('/_index.md'));
    assert.ok(tree.osintTemplates.length >= 3);
    assert.equal(buildOsintDorkTemplates(prop)[0].searchUrl.startsWith('https://duckduckgo.com/'), true);
    assert.equal(htmlToVaultMarkdown('<h2>Order</h2><p>Granted</p>'), '## Order\n\nGranted');

    const allNodes = [tree.rootNode, ...tree.childBranches];
    const searchHits = searchVaultNodesBm25(allNodes, 'skip trace executor 5511');
    assert.ok(searchHits.length >= 1);

    const lint = runVaultLint(allNodes);
    assert.equal(lint.brokenWikilinks.length, 0);
    assert.equal(lint.missingRequiredFields.length, 0);
    assert.equal(lint.byScope.properties, 8);
  });

  it('§5.1 & §5.3 persist triage resolution and mark notifications read cleanly', async () => {
    const store = new Prob8PersistenceStore();
    await store.appendDocketDocuments([
      {
        id: 'triage-doc-1',
        stateCode: 'OH',
        countyName: 'Franklin County',
        caseNumber: 'UNASSIGNED',
        title: 'Scanned Petition',
        documentType: 'petition',
        extractionMethod: 'tesseract_ocr',
        ocrConfidence: 0.25,
        sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        triageStatus: 'needs_triage',
      },
    ]);
    const pending = await store.getDocketDocumentsForTriage('needs_triage');
    assert.equal(pending.length, 1);

    const resolved = await store.resolveDocketDocumentTriage('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', {
      caseNumber: '2026-PR-5511',
      propertyId: 'prop-vault-1',
    });
    assert.equal(resolved, true);
    assert.equal((await store.getDocketDocumentsForTriage('needs_triage')).length, 0);

    const note = await store.addUserNotification({
      userId: 'investor@example.com',
      userEmail: 'investor@example.com',
      category: 'property_diff',
      title: 'New Clerk Minute',
      message: 'Letters Testamentary uploaded.',
      highlightField: 'courtMinutes',
    });
    assert.equal(note.isRead, false);
    const marked = await store.markNotificationRead('investor@example.com', note.id);
    assert.equal(marked, 1);
    const after = await store.getUserNotifications('investor@example.com');
    assert.equal(after[0].isRead, true);
  });
});
