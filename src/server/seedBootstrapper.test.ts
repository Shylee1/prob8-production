import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildDisasterRecoveryBackup,
  ensureSeededFromRepoChunks,
  MAX_SEED_CHUNK_BYTES,
  writeChunkedJsonlGz,
  type SeedChunkItem,
} from './seedBootstrapper';
import { Prob8PersistenceStore } from './persistenceStore';

test('writeChunkedJsonlGz enforces chunk sizing and ensureSeededFromRepoChunks bootstraps idempotently', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prob8-seed-test-'));
  try {
    const items: SeedChunkItem[] = [
      {
        kind: 'compliance_rule',
        data: {
          stateCode: 'OH',
          stateName: 'Ohio',
          timezone: 'ET',
          callingCurfewStart: '08:00',
          callingCurfewEnd: '20:00',
          sundayCallsProhibited: false,
          maxCallsPer24h: null,
          statePrivacyAct: 'Ohio Data Protection Act (ORC 1354)',
          biometricPrivacyAct: null,
          privacyOptOutMandated: false,
          wholesalingDisclosureRequired: true,
          bereavementBufferDays: 14,
          contractRescissionClause: 'Standard Ohio Probate Court & Fiduciary Disclosure.',
          probateAdministrationNote: 'Ohio Revised Code Chapter 2113 Full/Release of Administration.',
        },
      },
      {
        kind: 'county_portal',
        data: {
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
      },
    ];

    const written = writeChunkedJsonlGz(tmpDir, '001-test-seed', items, MAX_SEED_CHUNK_BYTES);
    assert.equal(written.length, 1);
    assert.ok(written[0].compressedBytes < MAX_SEED_CHUNK_BYTES);
    assert.equal(written[0].recordCount, 2);

    const store = new Prob8PersistenceStore();
    const first = await ensureSeededFromRepoChunks(store, { seedDir: tmpDir });
    assert.equal(first.chunksChecked, 1);
    assert.equal(first.chunksApplied, 1);
    assert.equal(first.recordsImported, 2);
    assert.equal(first.skippedAlreadyApplied, 0);

    // Second run MUST be 100% idempotent via seed_manifest check
    const second = await ensureSeededFromRepoChunks(store, { seedDir: tmpDir });
    assert.equal(second.chunksChecked, 1);
    assert.equal(second.chunksApplied, 0);
    assert.equal(second.skippedAlreadyApplied, 1);

    const backup = await buildDisasterRecoveryBackup(store);
    assert.ok(backup.compressedBytes > 20);
    assert.equal(backup.sha256.length, 64);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
