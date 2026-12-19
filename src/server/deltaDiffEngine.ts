import crypto from 'node:crypto';
import type {
  CourtMinuteRecord,
  DocketDocumentRecord,
  PropertyChangeEvent,
  PropertyRecord,
} from '../types.ts';

export interface DeltaDiffStats {
  totalIncoming: number;
  duplicatesRemoved: number;
  skippedUnchanged: number;
  newFilings: number;
  updatedFilings: number;
  newCourtMinutes: number;
  newDocketPdfs: number;
  valuationChanges: number;
  taxChanges: number;
  executorUpdates: number;
  soldPurged: number;
  reenteredProbate: number;
}

export interface DeltaDiffResult {
  toUpsert: PropertyRecord[];
  newMinutes: Array<CourtMinuteRecord & { propertyId: string; stateCode: string; countyName: string; caseNumber: string }>;
  newDocuments: Array<DocketDocumentRecord & { propertyId: string; stateCode: string; countyName: string; caseNumber: string }>;
  changeEvents: PropertyChangeEvent[];
  stats: DeltaDiffStats;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function normalizeToken(raw?: string | null): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .trim();
}

export function computeMinuteSha256(minute: Pick<CourtMinuteRecord, 'date' | 'title' | 'description' | 'judgeOrClerk' | 'sha256'>): string {
  if (minute.sha256 && /^[a-f0-9]{64}$/i.test(minute.sha256)) {
    return minute.sha256.toLowerCase();
  }
  return sha256Hex(
    [
      (minute.date || '').trim(),
      (minute.title || '').trim(),
      (minute.description || '').trim(),
      (minute.judgeOrClerk || '').trim(),
    ].join('|')
  );
}

export function computeDocumentSha256(
  doc: Pick<DocketDocumentRecord, 'title' | 'documentType' | 'filedDate' | 'sourceUrl' | 'sha256'>
): string {
  if (doc.sha256 && /^[a-f0-9]{64}$/i.test(doc.sha256)) {
    return doc.sha256.toLowerCase();
  }
  return sha256Hex(
    [
      (doc.title || '').trim(),
      (doc.documentType || '').trim(),
      (doc.filedDate || '').trim(),
      (doc.sourceUrl || '').trim(),
    ].join('|')
  );
}

export function buildCanonicalCaseKey(property: Pick<PropertyRecord, 'state' | 'county' | 'probateCaseNumber'>): string | null {
  const st = normalizeToken(property.state);
  const co = normalizeToken(property.county?.replace(/\s+County$/i, ''));
  const cn = normalizeToken(property.probateCaseNumber);
  if (!st || !cn) return null;
  return `CASE:${st}:${co}:${cn}`;
}

export function buildCanonicalApnKey(property: Pick<PropertyRecord, 'state' | 'county' | 'apn'>): string | null {
  const st = normalizeToken(property.state);
  const co = normalizeToken(property.county?.replace(/\s+County$/i, ''));
  const apn = normalizeToken(property.apn);
  if (!st || !apn || apn.length < 4) return null;
  return `APN:${st}:${co}:${apn}`;
}

/**
 * Computes a deterministic SHA-256 fingerprint across a property's core fields,
 * valuation, taxes, executor, status, court minutes, and uploaded docket PDFs.
 */
export function computePropertyFingerprint(property: PropertyRecord): string {
  const minuteHashes = (property.courtMinutes || [])
    .map((m) => computeMinuteSha256(m))
    .sort();
  const docHashes = (property.docketDocuments || [])
    .map((d) => computeDocumentSha256(d))
    .sort();

  const canonical = JSON.stringify({
    state: normalizeToken(property.state),
    county: normalizeToken(property.county),
    apn: normalizeToken(property.apn),
    caseNumber: normalizeToken(property.probateCaseNumber),
    address: normalizeToken(property.address),
    status: property.status || 'active',
    avmValue: Number(property.avmValue || 0),
    assessedValue: Number(property.assessorData?.assessedValue || 0),
    annualTaxes: Number(property.assessorData?.annualTaxes || 0),
    executorName: (property.executorName || '').trim(),
    minutes: minuteHashes,
    documents: docHashes,
  });

  return sha256Hex(canonical);
}

function recordRichnessScore(p: PropertyRecord): number {
  return (p.courtMinutes?.length || 0) * 10 + (p.docketDocuments?.length || 0) * 10 + (p.avmValue > 0 ? 2 : 0);
}

/**
 * Automatically deduplicates duplicate APN or case filings within an incoming batch.
 * Merges unique court minutes and docket documents onto the richest surviving record.
 */
export function deduplicateIncomingBatch(incoming: PropertyRecord[]): {
  deduped: PropertyRecord[];
  duplicatesRemoved: number;
} {
  const surviving: PropertyRecord[] = [];
  const byCaseKey = new Map<string, number>();
  const byApnKey = new Map<string, number>();
  let duplicatesRemoved = 0;

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const caseKey = buildCanonicalCaseKey(raw);
    const apnKey = buildCanonicalApnKey(raw);
    const existingIdx =
      (caseKey !== null ? byCaseKey.get(caseKey) : undefined) ??
      (apnKey !== null ? byApnKey.get(apnKey) : undefined);

    if (existingIdx === undefined) {
      const idx = surviving.length;
      surviving.push(raw);
      if (caseKey) byCaseKey.set(caseKey, idx);
      if (apnKey) byApnKey.set(apnKey, idx);
      continue;
    }

    duplicatesRemoved += 1;
    const current = surviving[existingIdx];
    const winner = recordRichnessScore(raw) > recordRichnessScore(current) ? { ...raw } : { ...current };
    const loser = winner === raw ? current : raw;

    // Preserve unique court minutes & docket documents across duplicate records
    const minuteMap = new Map<string, CourtMinuteRecord>();
    for (const m of [...(current.courtMinutes || []), ...(raw.courtMinutes || [])]) {
      const h = computeMinuteSha256(m);
      if (!minuteMap.has(h)) minuteMap.set(h, { ...m, sha256: h });
    }
    const docMap = new Map<string, DocketDocumentRecord>();
    for (const d of [...(current.docketDocuments || []), ...(raw.docketDocuments || [])]) {
      const h = computeDocumentSha256(d);
      if (!docMap.has(h)) docMap.set(h, { ...d, sha256: h });
    }

    winner.id = current.id;
    winner.courtMinutes = Array.from(minuteMap.values());
    winner.docketDocuments = Array.from(docMap.values());
    if (!winner.executorName && loser.executorName) winner.executorName = loser.executorName;

    surviving[existingIdx] = winner;
    if (caseKey) byCaseKey.set(caseKey, existingIdx);
    if (apnKey) byApnKey.set(apnKey, existingIdx);
  }

  return { deduped: surviving, duplicatesRemoved };
}

/**
 * Delta-Only SHA-256 Change Detection (§4.3):
 * Compares deduplicated incoming records against existing records and returns ONLY
 * newly added or changed properties, new court minutes, new docket PDFs, and typed
 * PropertyChangeEvent records. Unchanged dockets are skipped at zero re-ingestion cost.
 */
export function computeDeltaBatch(
  existingProperties: PropertyRecord[],
  incomingProperties: PropertyRecord[],
  options?: { sourceLabel?: string; detectedAt?: string }
): DeltaDiffResult {
  const sourceLabel = options?.sourceLabel || 'Courthouse Delta Sync';
  const detectedAt = options?.detectedAt || new Date().toISOString();

  const existingByCase = new Map<string, PropertyRecord>();
  const existingByApn = new Map<string, PropertyRecord>();
  const existingById = new Map<string, PropertyRecord>();

  for (const prop of existingProperties) {
    existingById.set(prop.id, prop);
    const ck = buildCanonicalCaseKey(prop);
    const ak = buildCanonicalApnKey(prop);
    if (ck) existingByCase.set(ck, prop);
    if (ak) existingByApn.set(ak, prop);
  }

  const { deduped, duplicatesRemoved } = deduplicateIncomingBatch(incomingProperties);

  const toUpsert: PropertyRecord[] = [];
  const newMinutes: DeltaDiffResult['newMinutes'] = [];
  const newDocuments: DeltaDiffResult['newDocuments'] = [];
  const changeEvents: PropertyChangeEvent[] = [];

  const stats: DeltaDiffStats = {
    totalIncoming: incomingProperties.length,
    duplicatesRemoved,
    skippedUnchanged: 0,
    newFilings: 0,
    updatedFilings: 0,
    newCourtMinutes: 0,
    newDocketPdfs: 0,
    valuationChanges: 0,
    taxChanges: 0,
    executorUpdates: 0,
    soldPurged: 0,
    reenteredProbate: 0,
  };

  for (const incoming of deduped) {
    const ck = buildCanonicalCaseKey(incoming);
    const ak = buildCanonicalApnKey(incoming);
    const existing =
      existingById.get(incoming.id) ??
      (ck ? existingByCase.get(ck) : undefined) ??
      (ak ? existingByApn.get(ak) : undefined);

    if (!existing) {
      stats.newFilings += 1;
      const minutes = (incoming.courtMinutes || []).map((m) => ({
        ...m,
        sha256: computeMinuteSha256(m),
      }));
      const docs = (incoming.docketDocuments || []).map((d) => ({
        ...d,
        sha256: computeDocumentSha256(d),
      }));
      const normalizedRecord: PropertyRecord = {
        ...incoming,
        courtMinutes: minutes,
        docketDocuments: docs,
      };
      toUpsert.push(normalizedRecord);

      for (const m of minutes) {
        newMinutes.push({
          ...m,
          propertyId: normalizedRecord.id,
          stateCode: normalizedRecord.state,
          countyName: normalizedRecord.county,
          caseNumber: normalizedRecord.probateCaseNumber,
        });
        stats.newCourtMinutes += 1;
      }
      for (const d of docs) {
        newDocuments.push({
          ...d,
          propertyId: normalizedRecord.id,
          stateCode: normalizedRecord.state,
          countyName: normalizedRecord.county,
          caseNumber: normalizedRecord.probateCaseNumber,
        });
        stats.newDocketPdfs += 1;
      }

      changeEvents.push({
        id: `evt-${sha256Hex(`new:${normalizedRecord.id}:${detectedAt}`).slice(0, 12)}`,
        propertyId: normalizedRecord.id,
        caseNumber: normalizedRecord.probateCaseNumber,
        changeType: 'new_filing',
        fieldName: 'probateCaseNumber',
        nextValue: normalizedRecord.probateCaseNumber,
        summary: `New probate filing ingested (${normalizedRecord.county}, ${normalizedRecord.state}).`,
        sourceLabel,
        detectedAt,
      });
      continue;
    }

    // Fast SHA-256 skip for completely unchanged dockets ($0 re-ingestion cost)
    const existingHash = computePropertyFingerprint(existing);
    const incomingHash = computePropertyFingerprint(incoming);
    if (existingHash === incomingHash) {
      stats.skippedUnchanged += 1;
      continue;
    }

    const existingStatus = existing.status || 'active';
    const incomingStatus = incoming.status || 'active';
    const merged: PropertyRecord = {
      ...existing,
      ...incoming,
      id: existing.id,
    };

    let anyDelta = false;
    const prevWasClosed = existingStatus === 'purged_sold' || existingStatus === 'no_longer_available';
    const nextIsClosed = incomingStatus === 'purged_sold' || incomingStatus === 'no_longer_available';

    if (!prevWasClosed && nextIsClosed) {
      merged.status = 'no_longer_available';
      stats.soldPurged += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${sha256Hex(`closed:${existing.id}:${detectedAt}`).slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'status_no_longer_available',
        fieldName: 'status',
        previousValue: existingStatus,
        nextValue: 'no_longer_available',
        summary: `Case ${existing.probateCaseNumber} marked no longer available (sold/closed).`,
        sourceLabel,
        detectedAt,
      });
    } else if (prevWasClosed && !nextIsClosed) {
      merged.status = 'reentered_probate';
      merged.reenteredProbateAt = detectedAt;
      stats.reenteredProbate += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${sha256Hex(`reenter:${existing.id}:${detectedAt}`).slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'reentered_probate',
        fieldName: 'status',
        previousValue: existingStatus,
        nextValue: 'reentered_probate',
        summary: `Case ${existing.probateCaseNumber} reopened and flagged reentered_probate.`,
        sourceLabel,
        detectedAt,
      });
    }

    if (Number(existing.avmValue || 0) !== Number(incoming.avmValue || 0)) {
      stats.valuationChanges += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${sha256Hex(`val:${existing.id}:${incoming.avmValue}`).slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'valuation_change',
        fieldName: 'avmValue',
        previousValue: String(existing.avmValue || 0),
        nextValue: String(incoming.avmValue || 0),
        summary: `Valuation updated from $${Number(existing.avmValue || 0).toLocaleString()} to $${Number(incoming.avmValue || 0).toLocaleString()}.`,
        sourceLabel,
        detectedAt,
      });
    }

    if (Number(existing.assessorData?.annualTaxes || 0) !== Number(incoming.assessorData?.annualTaxes || 0)) {
      stats.taxChanges += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${sha256Hex(`tax:${existing.id}:${incoming.assessorData?.annualTaxes}`).slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'tax_delinquency_change',
        fieldName: 'assessorData.annualTaxes',
        previousValue: String(existing.assessorData?.annualTaxes || 0),
        nextValue: String(incoming.assessorData?.annualTaxes || 0),
        summary: `Annual tax figure updated from $${Number(existing.assessorData?.annualTaxes || 0).toLocaleString()} to $${Number(incoming.assessorData?.annualTaxes || 0).toLocaleString()}.`,
        sourceLabel,
        detectedAt,
      });
    }

    if ((existing.executorName || '').trim() !== (incoming.executorName || '').trim() && (incoming.executorName || '').trim()) {
      stats.executorUpdates += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${sha256Hex(`exec:${existing.id}:${incoming.executorName}`).slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'executor_updated',
        fieldName: 'executorName',
        previousValue: existing.executorName || '',
        nextValue: incoming.executorName || '',
        summary: `Personal Representative / Executor updated to ${incoming.executorName}.`,
        sourceLabel,
        detectedAt,
      });
    }

    // Court minutes delta (strictly append SHA-256-unseen minutes)
    const existingMinuteHashes = new Set((existing.courtMinutes || []).map((m) => computeMinuteSha256(m)));
    const mergedMinutes = [...(existing.courtMinutes || [])];
    for (const m of incoming.courtMinutes || []) {
      const h = computeMinuteSha256(m);
      if (existingMinuteHashes.has(h)) continue;
      existingMinuteHashes.add(h);
      const normalizedMinute: CourtMinuteRecord = { ...m, sha256: h };
      mergedMinutes.push(normalizedMinute);
      newMinutes.push({
        ...normalizedMinute,
        propertyId: existing.id,
        stateCode: existing.state,
        countyName: existing.county,
        caseNumber: existing.probateCaseNumber,
      });
      stats.newCourtMinutes += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${h.slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'new_court_minute',
        fieldName: 'courtMinutes',
        nextValue: normalizedMinute.title,
        summary: `New clerk minute: ${normalizedMinute.title}`,
        sourceLabel,
        detectedAt,
      });
    }
    merged.courtMinutes = mergedMinutes;

    // Docket PDF delta (strictly append SHA-256-unseen documents)
    const existingDocHashes = new Set((existing.docketDocuments || []).map((d) => computeDocumentSha256(d)));
    const mergedDocs = [...(existing.docketDocuments || [])];
    for (const d of incoming.docketDocuments || []) {
      const h = computeDocumentSha256(d);
      if (existingDocHashes.has(h)) continue;
      existingDocHashes.add(h);
      const normalizedDoc: DocketDocumentRecord = { ...d, sha256: h };
      mergedDocs.push(normalizedDoc);
      newDocuments.push({
        ...normalizedDoc,
        propertyId: existing.id,
        stateCode: existing.state,
        countyName: existing.county,
        caseNumber: existing.probateCaseNumber,
      });
      stats.newDocketPdfs += 1;
      anyDelta = true;
      changeEvents.push({
        id: `evt-${h.slice(0, 12)}`,
        propertyId: existing.id,
        caseNumber: existing.probateCaseNumber,
        changeType: 'new_docket_pdf',
        fieldName: 'docketDocuments',
        nextValue: normalizedDoc.title,
        summary: `New docket PDF indexed: ${normalizedDoc.title}`,
        sourceLabel,
        detectedAt,
      });
    }
    merged.docketDocuments = mergedDocs;

    if (anyDelta) {
      stats.updatedFilings += 1;
      toUpsert.push(merged);
    } else {
      stats.skippedUnchanged += 1;
    }
  }

  return {
    toUpsert,
    newMinutes,
    newDocuments,
    changeEvents,
    stats,
  };
}
