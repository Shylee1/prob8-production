import crypto from 'node:crypto';
import type { DocketDocumentRecord } from '../types.ts';

export type ExtractionStage = 'deterministic_pdf' | 'ocr_fuzzy_fallback' | 'manual_triage';

export interface ExtractedProbateFields {
  caseNumber?: string;
  streetAddress?: string;
  apn?: string;
  decedentName?: string;
  executorName?: string;
  attorneyName?: string;
  valuationUsd?: number;
  filingDate?: string;
  courtMinutes: string[];
  docketLinks: string[];
}

export interface DocumentExtractionResult {
  sha256: string;
  stageUsed: ExtractionStage;
  triageStatus: 'auto_parsed' | 'needs_triage';
  confidence: number;
  fields: ExtractedProbateFields;
  missingFields: string[];
  notes: string[];
}

export interface TriageQueueItem {
  sha256: string;
  title: string;
  documentType: DocketDocumentRecord['documentType'];
  stateCode: string;
  countyName: string;
  caseNumber: string;
  propertyId?: string;
  sourceUrl?: string;
  extractedTextSnippet?: string;
  extractionMethod: DocketDocumentRecord['extractionMethod'];
  ocrConfidence: number;
  triageStatus: 'auto_parsed' | 'needs_triage' | 'triaged';
  filedDate?: string;
}

function cleanText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
}

function normalizeOcrArtifacts(raw: string): string {
  return cleanText(raw)
    .replace(/\bC[a4]se\s*(?:N[o0]\.?|#)/gi, 'Case #')
    .replace(/\b[A4]PN\s*[:#-]?/gi, 'APN: ')
    .replace(/\bEst[a4]te\s+of\b/gi, 'Estate of')
    .replace(/\bDeced[e3]nt\s*[:]/gi, 'Decedent:')
    .replace(/\bExecu[t7][o0]r\s*[:]/gi, 'Executor:')
    .replace(/\bPers[o0]n[a4]l\s+Rep(?:resentative)?\s*[:]/gi, 'Personal Representative:')
    .replace(/\bAtt[o0]rney\s*(?:for\s+Estate)?\s*[:]/gi, 'Attorney:')
    .replace(/[|¦]/g, 'I');
}

function extractAnchors(text: string): ExtractedProbateFields {
  const caseMatch = text.match(
    /(?:Case\s*(?:No\.?|Number|#)\s*:?\s*)?(\b\d{2,4}[-/](?:PR|PB|PRO|ES|EU|EST|P)[-/]\d{2,8}\b|\b(?:PR|PB|ES)[- ]\d{2,4}[- ]\d{2,8}\b)/i
  );
  const apnMatch = text.match(/(?:APN|Parcel(?:\s+ID|\s+No\.?)?|Tax\s+ID)\s*[:#]?\s*([A-Z0-9][A-Z0-9\-./]{3,28})/i);
  const addrMatch = text.match(
    /(?:Property(?:\s+Address)?|Subject\s+Property|Situs|Address)\s*[:#]?\s*(\d{1,6}\s+[A-Za-z0-9.\s]{2,42}?(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Blvd|Boulevard|Ct|Court|Way|Pl|Place|Cir|Circle|Pkwy|Parkway)\.?)/i
  ) || text.match(/\b(\d{1,6}\s+[A-Z][a-zA-Z0-9.\s]{2,34}\s+(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Blvd|Boulevard|Ct|Court|Way|Pl|Place|Cir|Circle)\.?)\b/);
  const decedentMatch =
    text.match(/(?:Estate\s+of|Decedent\s*:)\s*([A-Z][A-Za-z.'\- ]{2,60}?)(?=\n|,|\.|;|Case|APN|Executor|Personal|$)/i);
  const executorMatch =
    text.match(/(?:Executor|Administrator|Personal\s+Representative)\s*[:\-]?\s*([A-Z][A-Za-z.'\- ]{2,60}?)(?=\n|,|\.|;|Attorney|Phone|Address|$)/i);
  const attorneyMatch =
    text.match(/(?:Attorney(?:\s+for\s+Estate)?|Counsel)\s*[:\-]?\s*([A-Z][A-Za-z.'\- ]{2,60}?)(?=\n|,|\.|;|Bar|Phone|Address|$)/i);
  const valueMatch =
    text.match(/(?:Appraised|Inventory|Assessed|Estimated|Fair\s+Market)\s+Value\s*[:$]?\s*\$?\s*([\d,]{4,14}(?:\.\d{2})?)/i);
  const dateMatch =
    text.match(/(?:Filed(?:\s+Date)?|Date\s+Filed)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})/i);

  const courtMinutes = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /\b(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})\b/.test(l) && l.length >= 16)
    .slice(0, 12);

  const docketLinks = Array.from(
    new Set(
      (text.match(/https?:\/\/[^\s"'<>)]+/gi) || []).filter((u) => {
        try {
          const parsed = new URL(u);
          return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch {
          return false;
        }
      })
    )
  ).slice(0, 12);

  const valuationUsd = valueMatch
    ? Math.round(Number(valueMatch[1].replace(/,/g, '')))
    : undefined;

  return {
    caseNumber: caseMatch?.[1]?.toUpperCase(),
    streetAddress: addrMatch?.[1]?.trim(),
    apn: apnMatch?.[1]?.toUpperCase(),
    decedentName: decedentMatch?.[1]?.trim(),
    executorName: executorMatch?.[1]?.trim(),
    attorneyName: attorneyMatch?.[1]?.trim(),
    valuationUsd: Number.isFinite(valuationUsd) && (valuationUsd || 0) > 0 ? valuationUsd : undefined,
    filingDate: dateMatch?.[1]?.trim(),
    courtMinutes,
    docketLinks,
  };
}

function scoreConfidence(fields: ExtractedProbateFields): { score: number; missing: string[] } {
  const weights: Array<[keyof ExtractedProbateFields, number, string]> = [
    ['caseNumber', 0.28, 'caseNumber'],
    ['streetAddress', 0.24, 'streetAddress'],
    ['apn', 0.14, 'apn'],
    ['decedentName', 0.12, 'decedentName'],
    ['executorName', 0.10, 'executorName'],
    ['valuationUsd', 0.06, 'valuationUsd'],
    ['filingDate', 0.06, 'filingDate'],
  ];
  let score = 0;
  const missing: string[] = [];
  for (const [key, weight, label] of weights) {
    const val = fields[key];
    if (val !== undefined && val !== '' && (!Array.isArray(val) || val.length > 0)) {
      score += weight;
    } else {
      missing.push(label);
    }
  }
  return { score: Number(Math.min(1, score).toFixed(2)), missing };
}

/**
 * 2-Stage Zero-AI Deterministic Probate Document Extractor + Stage 3 Manual Triage Queue (§5.1):
 * - Stage 1: Native deterministic regex/anchor extraction.
 * - Stage 2: OCR artifact normalization + fuzzy multi-pattern anchor + assessor GIS cross-match fallback.
 * - Stage 3: Documents still below threshold queue automatically as `needs_triage`.
 */
export function extractProbateDocumentDeterministic(
  rawText: string,
  options?: {
    assessorRollHints?: Array<{ apn?: string; address?: string; assessedValue?: number }>;
    isScannedHint?: boolean;
  }
): DocumentExtractionResult {
  const notes: string[] = [];
  const normalizedRaw = cleanText(rawText || '');
  const sha256 = crypto.createHash('sha256').update(normalizedRaw || 'empty', 'utf8').digest('hex');

  // Stage 1: Primary deterministic extraction
  const stage1Fields = extractAnchors(normalizedRaw);
  const stage1Score = scoreConfidence(stage1Fields);

  if (!options?.isScannedHint && stage1Score.score >= 0.62 && stage1Fields.caseNumber) {
    notes.push('Stage 1 native deterministic parser succeeded ($0 AI cost).');
    return {
      sha256,
      stageUsed: 'deterministic_pdf',
      triageStatus: 'auto_parsed',
      confidence: stage1Score.score,
      fields: stage1Fields,
      missingFields: stage1Score.missing,
      notes,
    };
  }

  // Stage 2: OCR artifact cleanup + fuzzy re-extraction + County Assessor GIS roll cross-match
  notes.push('Stage 1 incomplete; invoking Stage 2 deterministic OCR cleanup & assessor cross-match.');
  const ocrCleaned = normalizeOcrArtifacts(normalizedRaw);
  const stage2Fields = extractAnchors(ocrCleaned);

  const merged: ExtractedProbateFields = {
    caseNumber: stage1Fields.caseNumber || stage2Fields.caseNumber,
    streetAddress: stage1Fields.streetAddress || stage2Fields.streetAddress,
    apn: stage1Fields.apn || stage2Fields.apn,
    decedentName: stage1Fields.decedentName || stage2Fields.decedentName,
    executorName: stage1Fields.executorName || stage2Fields.executorName,
    attorneyName: stage1Fields.attorneyName || stage2Fields.attorneyName,
    valuationUsd: stage1Fields.valuationUsd || stage2Fields.valuationUsd,
    filingDate: stage1Fields.filingDate || stage2Fields.filingDate,
    courtMinutes: stage1Fields.courtMinutes.length >= stage2Fields.courtMinutes.length
      ? stage1Fields.courtMinutes
      : stage2Fields.courtMinutes,
    docketLinks: Array.from(new Set([...stage1Fields.docketLinks, ...stage2Fields.docketLinks])),
  };

  if (Array.isArray(options?.assessorRollHints) && options.assessorRollHints.length > 0) {
    const matchedHint = options.assessorRollHints.find((h) => {
      if (merged.apn && h.apn && h.apn.toUpperCase() === merged.apn.toUpperCase()) return true;
      if (
        merged.streetAddress &&
        h.address &&
        h.address.toLowerCase().includes(merged.streetAddress.toLowerCase().slice(0, 10))
      ) {
        return true;
      }
      return false;
    });
    if (matchedHint) {
      if (!merged.apn && matchedHint.apn) merged.apn = matchedHint.apn.toUpperCase();
      if (!merged.streetAddress && matchedHint.address) merged.streetAddress = matchedHint.address;
      if (!merged.valuationUsd && matchedHint.assessedValue) merged.valuationUsd = matchedHint.assessedValue;
      notes.push('Cross-matched missing parcel fields against County Assessor GIS roll hint.');
    }
  }

  const stage2Score = scoreConfidence(merged);
  if (stage2Score.score >= 0.56 && (merged.caseNumber || merged.streetAddress)) {
    return {
      sha256,
      stageUsed: 'ocr_fuzzy_fallback',
      triageStatus: 'auto_parsed',
      confidence: stage2Score.score,
      fields: merged,
      missingFields: stage2Score.missing,
      notes,
    };
  }

  // Stage 3: Queue for Founder Admin Manual Triage UI
  notes.push('Both deterministic stages fell below threshold; queued for Admin Manual Triage.');
  return {
    sha256,
    stageUsed: 'manual_triage',
    triageStatus: 'needs_triage',
    confidence: stage2Score.score,
    fields: merged,
    missingFields: stage2Score.missing,
    notes,
  };
}
