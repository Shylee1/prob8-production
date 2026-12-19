import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Prob8PersistenceStore,
  propertyRecordToRow,
  propertyRowToRecord,
} from './persistenceStore';
import type { PropertyRecord } from '../types';

const sampleProperty: PropertyRecord = {
  id: 'prop-oh-001',
  apn: '010-123456',
  address: '412 Oaklawn Ave',
  city: 'Columbus',
  state: 'OH',
  county: 'Franklin County',
  zip: '43215',
  lat: 39.9612,
  lng: -82.9988,
  status: 'active',
  propertyType: 'Single-Family',
  beds: 3,
  baths: 2,
  sqft: 1640,
  lotSqft: 6200,
  yearBuilt: 1962,
  probateCaseNumber: '2026-EST-0914',
  filingDate: '2026-11-12',
  probatePrice: 185000,
  courtName: 'Franklin County Probate Court',
  decedentName: 'Estate of Arthur Reed',
  executorName: 'Patricia Reed',
  executorMailingAddress: 'Columbus, OH',
  probateAttorney: 'Whitman Law LLP',
  assessorData: {
    assessedValue: 210000,
    landValue: 55000,
    improvementValue: 155000,
    annualTaxes: 4120,
    taxYear: 2026,
    lastSaleDate: '1998-05-10',
    lastSalePrice: 82000,
    zoning: 'R-3',
    parcelClass: 'Residential',
    legalDescription: 'LOT 41 OAKLAWN ADD',
    taxDelinquencyAmount: 0,
    taxHistory: [{ year: 2026, assessed: 210000, taxPaid: 4120 }],
  },
  zillowData: { sourceUrl: 'https://www.zillow.com', estimate: 274000, status: 'Off Market', photos: [] },
  redfinData: { sourceUrl: 'https://www.redfin.com', estimate: 271000, status: 'Off Market', photos: [] },
  avmValue: 272500,
  estimatedEquity: 212500,
  equityPct: 78,
  mortgageBalance: 60000,
  taxDelinquent: false,
  isVacant: true,
  preForeclosureOverlap: false,
  comps: [],
  courtDocketUrl: 'https://probate.franklincountyohio.gov/case/2026-EST-0914',
  countySearchUrl: 'https://probate.franklincountyohio.gov/',
  docketSha256: 'abc123sha',
  vaultNodePath: '/vault-system/ET/OH/Franklin County/2026-EST-0914.md',
  lastSyncedAt: '2026-12-01T16:00:00.000Z',
};

test('propertyRecordToRow and propertyRowToRecord preserve normalized columns round-trip', () => {
  const row = propertyRecordToRow(sampleProperty);
  assert.equal(row.apn, '010-123456');
  assert.equal(row.court_docket_url, sampleProperty.courtDocketUrl);
  assert.equal(row.vault_node_path, sampleProperty.vaultNodePath);
  const restored = propertyRowToRecord({ ...row, id: sampleProperty.id });
  assert.ok(restored);
  assert.equal(restored.address, sampleProperty.address);
  assert.equal(restored.courtDocketUrl, sampleProperty.courtDocketUrl);
  assert.equal(restored.docketSha256, sampleProperty.docketSha256);
});

test('Prob8PersistenceStore persists properties, promos, billing, tickets and sync state cleanly without local disk writes', async () => {
  const store = new Prob8PersistenceStore();

  await store.upsertProperties([sampleProperty]);
  await store.savePromoCodes([
    {
      id: 'promo-1',
      code: 'OHIO50',
      discountPct: 50,
      freeTrialDays: 14,
      expiresAt: '2027-12-31',
      usageLimit: 100,
      timesUsed: 1,
      isActive: true,
    },
  ]);
  await store.savePaymentSettings({
    activeProcessor: 'paypal_ppcp',
    merchantAccountId: 'ppcp-merchant-123',
    webhookSigningSecret: 'whsec_test',
    testMode: false,
    updatedAt: '2026-12-01T12:00:00.000Z',
  });
  await store.addSupportTicket({
    id: 'tkt-901',
    userId: 'user-1',
    userEmail: 'investor@example.com',
    userName: 'Jane Investor',
    subscriptionTier: 'pro',
    category: 'bug_report',
    subject: 'Docket link check',
    message: 'Testing Postgres-backed store behavior',
    status: 'open',
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
  });
  store.syncStateInstance.autoRunsCompleted = 4;
  store.persistSyncState();

  const props = await store.getAllProperties();
  assert.equal(props.length, 1);
  assert.equal(props[0].probateCaseNumber, '2026-EST-0914');

  const promos = await store.getPromoCodes();
  assert.equal(promos.length, 1);
  assert.equal(promos[0].code, 'OHIO50');

  const billing = await store.getPaymentSettings();
  assert.equal(billing.activeProcessor, 'paypal_ppcp');

  const tickets = await store.getSupportTickets('investor@example.com');
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].subject, 'Docket link check');
  assert.equal(store.syncStateInstance.autoRunsCompleted, 4);

  const note = await store.addUserNotification({
    userId: 'investor@example.com',
    userEmail: 'investor@example.com',
    propertyId: sampleProperty.id,
    category: 'property_diff',
    title: 'New Docket Uploaded',
    message: 'Inventory appraisement filed.',
    highlightField: 'docketDocuments',
  });
  const notes = await store.getUserNotifications('investor@example.com');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].id, note.id);

  await store.upsertCountyPortals([
    {
      id: '39049',
      fips: '39049',
      stateCode: 'OH',
      countyName: 'Franklin County',
      timezone: 'ET',
      adapterType: 'county_probate_web',
      isFeeState: false,
      probateSearchUrl: 'https://probate.franklincountyohio.gov/',
      crawlEnabled: true,
      lastStatus: 'ready',
      activeListingsCount: 1,
    },
  ]);

  await store.appendCourtMinutes([
    {
      id: 'min-1',
      propertyId: sampleProperty.id,
      stateCode: 'OH',
      countyName: 'Franklin County',
      caseNumber: sampleProperty.probateCaseNumber,
      date: '2026-11-15',
      title: 'Letters Testamentary Issued',
      description: 'Executor appointed.',
      sha256: 'min-sha-1',
    },
  ]);

  await store.appendDocketDocuments([
    {
      id: 'doc-1',
      propertyId: sampleProperty.id,
      stateCode: 'OH',
      countyName: 'Franklin County',
      caseNumber: sampleProperty.probateCaseNumber,
      title: 'Estate Petition PDF',
      documentType: 'petition',
      extractionMethod: 'deterministic_pdf',
      ocrConfidence: 100,
      sha256: 'doc-sha-1',
    },
  ]);

  const nodeId = await store.upsertBrainVaultNode({
    vaultScope: 'properties',
    propertyId: sampleProperty.id,
    vaultPath: '/vault-1/OH/Franklin/2026-EST-0914.md',
    slug: '2026-est-0914',
    title: '412 Oaklawn Ave',
    nodeType: 'property_dossier',
    markdownBody: '# 412 Oaklawn Ave',
    contentSha256: 'node-sha-1',
  });
  assert.ok(nodeId);

  const acc = await store.recordLegalAcceptance({
    userEmail: 'investor@example.com',
    agreementType: 'master_tos',
    stateCode: 'OH',
    versionHash: 'v2026.12',
  });
  assert.equal(acc.stateCode, 'OH');

  await store.recordBillingInvoiceWebhookAndEmail({
    invoice: {
      invoiceNumber: 'INV-2026-0001',
      userEmail: 'investor@example.com',
      planLabel: 'Prob8 Pro ($199/mo)',
      cohortTag: 'organic',
      lockedPlanPrice: 199,
      totalUsd: 199,
      stateCode: 'OH',
      status: 'paid',
    },
    webhook: {
      id: 'wh-1',
      paymentProvider: 'paypal_ppcp',
      transactionId: 'TXN-PPCP-1',
      eventType: 'PAYMENT.SALE.COMPLETED',
      cohortTag: 'organic',
      payloadSha256: 'wh-sha-1',
      processingStatus: 'processed',
      createdAt: '2026-12-01T12:00:00.000Z',
    },
    email: {
      recipientEmail: 'investor@example.com',
      subject: 'Welcome to Prob8 Pro',
      textBody: 'Your account is active.',
      category: 'transactional',
    },
  });

  await store.markSeedChunkApplied('chunk-000', 'sha-000', 42);
  assert.equal(await store.hasSeedChunkApplied('chunk-000', 'sha-000'), true);
});
