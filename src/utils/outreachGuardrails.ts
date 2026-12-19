import { getComplianceRuleForState, type StateComplianceRule } from './stateComplianceMatrix.ts';
import { getUsStateOption } from './usStates.ts';

export type OutreachChannel = 'call' | 'sms' | 'email' | 'direct_mail';

export interface OutreachComplianceInput {
  userHomeState: string;
  recipientState: string;
  channel: OutreachChannel;
  phoneNumber?: string | null;
  targetAddress?: string | null;
  filingDate?: string | null;
  contactsLast24h?: number;
  onFederalDnc?: boolean;
  onStateDnc?: boolean;
  hasPriorExpressWrittenConsent?: boolean;
  isKnownLitigator?: boolean;
  /** Optional custom list of normalized/raw known TCPA litigator phone numbers. */
  knownLitigatorNumbers?: string[];
  /** Optional global STOP / owner-suppression phones or addresses from privacy_opt_out_requests. */
  suppressedTargets?: string[];
  /** Optional timestamp override for deterministic timezone curfew & Sunday evaluation. */
  now?: Date | string | number;
  /** Override timezone IANA zone when county differs from state default. */
  recipientTimeZone?: string;
}

export interface OutreachBlocker {
  code:
    | 'GLOBAL_STOP_SUPPRESSED'
    | 'KNOWN_LITIGATOR'
    | 'DNC_RESTRICTED'
    | 'BEREAVEMENT_BUFFER'
    | 'SUNDAY_BAN'
    | 'CURFEW_HOURS'
    | 'FREQUENCY_CAP_24H';
  severity: 'block' | 'warn';
  message: string;
  statuteRef: string;
}

export interface EffectiveOutreachRule {
  userHomeState: string;
  recipientState: string;
  recipientTimezoneLabel: 'ET' | 'CT' | 'MT' | 'PT';
  recipientIanaTimezone: string;
  recipientLocalTime: string;
  recipientLocalDay: string;
  curfewStart: string;
  curfewEnd: string;
  sundayCallsProhibited: boolean;
  maxCallsPer24h: number | null;
  bereavementBufferDays: number;
  governingStates: string[];
}

export interface OutreachComplianceResult {
  allowed: boolean;
  channel: OutreachChannel;
  effectiveRule: EffectiveOutreachRule;
  normalizedPhone: string | null;
  daysSinceFiling: number | null;
  blockers: OutreachBlocker[];
  warnings: OutreachBlocker[];
  checkedAt: string;
}

export interface ClosingGuardrailOptions {
  homeState?: string | null;
  isCashTransaction?: boolean;
  isEntityOrTrustBuyer?: boolean;
  isAssignableOrWholesale?: boolean;
}

export interface StateClosingGuardrails {
  propertyState: string;
  homeState: string;
  wholesaleDisclosureTitle: string | null;
  wholesaleDisclosureBody: string | null;
  attorneyReviewClause: string;
  probateContingencyClause: string;
  fincenChecklistRequired: boolean;
  fincenChecklistItems: string[];
}

const TZ_TO_IANA: Record<'ET' | 'CT' | 'MT' | 'PT', string> = {
  ET: 'America/New_York',
  CT: 'America/Chicago',
  MT: 'America/Denver',
  PT: 'America/Los_Angeles',
};

const STATE_WHOLESALE_STATUTES: Record<string, { title: string; body: string }> = {
  OK: {
    title: 'OKLAHOMA EQUITABLE INTEREST / WHOLESALING DISCLOSURE (OK SB 1075)',
    body: 'Buyer discloses in writing prior to marketing or assigning any equitable interest that Buyer holds only a contractual right to purchase the property (not legal fee-simple title) and may assign this contract for compensation. Marketing must comply with Oklahoma Real Estate License Code & SB 1075 requirements.',
  },
  IL: {
    title: 'ILLINOIS WHOLESALING & IDFPR DISCLOSURE (225 ILCS 454)',
    body: 'Pursuant to the Illinois Real Estate License Act (225 ILCS 454, IDFPR wholesaling rule), engaging in more than one wholesale transaction per 12-month period requires appropriate licensure or legal closing in Buyer’s name prior to remarketing. Buyer discloses whether Buyer acts as principal or intends to assign.',
  },
  SC: {
    title: 'SOUTH CAROLINA EQUITABLE INTEREST DISCLOSURE (SC HB 4754)',
    body: 'Pursuant to South Carolina HB 4754, Buyer certifies that any marketing of an equitable interest or contract assignment complies with South Carolina real estate brokerage licensing and written seller-disclosure laws. This contract may not be publicly marketed as a listed property without Seller consent and statutory compliance.',
  },
  NC: {
    title: 'NORTH CAROLINA REAL ESTATE LICENSING & EQUITABLE INTEREST NOTICE (N.C.G.S. § 93A-2)',
    body: 'Pursuant to N.C.G.S. § 93A-2, Buyer discloses Buyer’s principal purchasing intent and confirms Buyer is not acting as a real estate broker representing Seller. Any assignment or resale of equitable interest requires full written disclosure and NC Real Estate Commission compliance.',
  },
  AZ: {
    title: 'ARIZONA WHOLESALING DISCLOSURE (A.R.S. § 44-5101)',
    body: 'Pursuant to A.R.S. § 44-5101, Buyer discloses in writing that Buyer is a wholesale buyer/principal and may assign this contract for a fee prior to closing. Seller has the statutory right to receive this disclosure before signing.',
  },
  TX: {
    title: 'TEXAS EQUITABLE INTEREST DISCLOSURE (TX Occ. Code § 1101.0045)',
    body: 'Pursuant to Texas Occupations Code § 1101.0045, Buyer discloses in writing to Seller and any subsequent purchaser that Buyer holds an equitable interest only under this purchase contract and is not transferring legal title prior to closing.',
  },
  OR: {
    title: 'OREGON RESIDENTIAL WHOLESALING DISCLOSURE (OR HB 4058)',
    body: 'Pursuant to Oregon HB 4058, Buyer provides written notice of residential wholesaling status, registration compliance (if applicable), and any intent to assign or market an equitable interest in the property.',
  },
  PA: {
    title: 'PENNSYLVANIA WHOLESALING & EQUITABLE INTEREST NOTICE',
    body: 'Buyer discloses in writing whether Buyer intends to close directly or assign this contract for compensation and confirms compliance with Pennsylvania State Real Estate Commission rules governing equitable-interest marketing.',
  },
  OH: {
    title: 'OHIO EQUITABLE INTEREST & BROKERAGE DISCLOSURE (O.R.C. § 4735)',
    body: 'Buyer discloses Buyer acts solely as principal/investor (not Seller’s agent) and any contract assignment or marketing of equitable interest complies with O.R.C. § 4735.',
  },
  VA: {
    title: 'VIRGINIA REAL ESTATE WHOLESALING LICENSING NOTICE (VA Code § 54.1-2100)',
    body: 'Pursuant to Va. Code § 54.1-2100 et seq., frequent residential wholesaling/equitable-interest marketing may require a Virginia real estate license. Buyer discloses principal intent and assignment status in writing.',
  },
  CA: {
    title: 'CALIFORNIA EQUITABLE INTEREST & PRINCIPAL DISCLOSURE',
    body: 'Buyer discloses in writing whether Buyer holds a California real estate license, acts solely as principal, and whether this contract is assignable prior to closing. All mandatory statutory TDS/NHD/probate advisories apply.',
  },
  FL: {
    title: 'FLORIDA EQUITABLE INTEREST & PRINCIPAL DISCLOSURE (F.S. Ch. 475)',
    body: 'Buyer discloses Buyer is purchasing as principal (not acting as a broker for Seller under F.S. Ch. 475) and provides written notice prior to assigning or marketing any equitable interest.',
  },
};

const STATE_PROBATE_CONTINGENCY_CLAUSES: Record<string, string> = {
  CA: 'CALIFORNIA PROBATE OVERBID / IAEA CONTINGENCY (Cal. Prob. Code §§ 10300+, 10500+): Closing is expressly conditioned on verification of Personal Representative authority under the Independent Administration of Estates Act (IAEA). If Full Authority applies, Seller must serve a 15-day Notice of Proposed Action (NOPA). If Limited Authority or Court Confirmation applies, this Agreement is subject to Superior Court confirmation hearing, statutory overbid proceedings (10% of first $10,000 + 5% of balance minimum overbid), and deposit of required court bid funds.',
  NY: 'NEW YORK SURROGATE’S COURT CONTINGENCY: Closing is subject to review of Letters Testamentary or Letters of Administration issued by the Surrogate’s Court and confirmation that no judicial restriction bars conveyance without a specific court order approving the sale.',
  NJ: 'NEW JERSEY SURROGATE & TAX WAIVER CONTINGENCY: Closing is subject to Seller qualification with the County Surrogate’s Court, Executor Deed authority, and clearance or escrow holdback for applicable New Jersey Inheritance/Estate Tax waivers.',
  FL: 'FLORIDA HOMESTEAD & PROBATE ORDER CONTINGENCY: Closing is subject to Florida probate counsel verification of Formal vs. Summary Administration status and, if applicable, an Order Determining Homestead Status of Real Property confirming marketable title.',
  TX: 'TEXAS INDEPENDENT VS. DEPENDENT ADMINISTRATION CONTINGENCY: Closing is conditioned on verification of Letters Testamentary/Administration confirming Independent Administration with power of sale (or a final Dependent Administration court order authorizing conveyance).',
  OK: 'OKLAHOMA PROBATE COURT CONFIRMATION CONTINGENCY (58 O.S. § 411+): Closing is subject to Oklahoma District Court confirmation of sale and statutory return-of-sale/overbid procedures unless expressly exempted by valid power of sale under Oklahoma law.',
  OH: 'OHIO PROBATE COURT AUTHORITY CONTINGENCY (O.R.C. § 2127): Closing is conditioned on verification of executor power of sale under the will, Consent to Power to Sell Real Estate, or Probate Court order authorizing conveyance, plus verification of creditor-claim window.',
  PA: 'PENNSYLVANIA INHERITANCE TAX & ORPHANS’ COURT CONTINGENCY: Closing is subject to Register of Wills Letters verification, Orphans’ Court approval where required, and Pennsylvania Inheritance Tax clearance or escrow arrangement.',
};

/**
 * Default pluggable list containing ONLY reserved RFC/NANP test numbers (555-0100..555-0199)
 * so production deploys never fabricate real people's phone numbers while allowing callers to
 * inject live plaintiff/litigator scrubs via `knownLitigatorNumbers` or environment feeds.
 */
const DEFAULT_LITIGATOR_TEST_BLOCKLIST = new Set<string>([
  '2025550199',
  '3125550199',
  '3055550199',
  '4055550199',
  '2155550199',
  '3105550199',
]);

export function normalizeUsPhone(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const digits = raw.replace(/\D+/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return digits.slice(1);
  }
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return null;
}

export function normalizeAddressKey(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseHhMmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

function resolveRecipientLocalClock(
  now: Date,
  ianaTimezone: string
): { hour: number; minute: number; dayShort: string; formatted: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ianaTimezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const dayShort = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { hour, minute, dayShort, formatted };
}

export function computeStrictestOutreachRule(
  userHomeState: string,
  recipientState: string
): {
  homeRule: StateComplianceRule;
  recipientRule: StateComplianceRule;
  curfewStart: string;
  curfewEnd: string;
  sundayCallsProhibited: boolean;
  maxCallsPer24h: number | null;
  bereavementBufferDays: number;
} {
  const homeRule = getComplianceRuleForState(userHomeState);
  const recipientRule = getComplianceRuleForState(recipientState);

  const startMin = Math.max(
    parseHhMmToMinutes(homeRule.callingCurfewStart),
    parseHhMmToMinutes(recipientRule.callingCurfewStart)
  );
  const endMin = Math.min(
    parseHhMmToMinutes(homeRule.callingCurfewEnd),
    parseHhMmToMinutes(recipientRule.callingCurfewEnd)
  );

  const formatMin = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

  const caps = [homeRule.maxCallsPer24h, recipientRule.maxCallsPer24h].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
  );

  return {
    homeRule,
    recipientRule,
    curfewStart: formatMin(startMin),
    curfewEnd: formatMin(endMin),
    sundayCallsProhibited: homeRule.sundayCallsProhibited || recipientRule.sundayCallsProhibited,
    maxCallsPer24h: caps.length > 0 ? Math.min(...caps) : null,
    bereavementBufferDays: Math.max(homeRule.bereavementBufferDays, recipientRule.bereavementBufferDays, 14),
  };
}

export function isKnownTcpLitigatorNumber(
  phoneNumber?: string | null,
  extraNumbers?: string[]
): boolean {
  const normalized = normalizeUsPhone(phoneNumber);
  if (!normalized) return false;
  if (DEFAULT_LITIGATOR_TEST_BLOCKLIST.has(normalized)) return true;
  if (Array.isArray(extraNumbers) && extraNumbers.length > 0) {
    for (const candidate of extraNumbers) {
      if (normalizeUsPhone(candidate) === normalized) return true;
    }
  }
  return false;
}

export function isGloballySuppressedTarget(
  input: { phoneNumber?: string | null; targetAddress?: string | null },
  suppressedTargets?: string[]
): boolean {
  if (!Array.isArray(suppressedTargets) || suppressedTargets.length === 0) return false;
  const phone = normalizeUsPhone(input.phoneNumber);
  const addr = normalizeAddressKey(input.targetAddress);

  for (const rawTarget of suppressedTargets) {
    if (!rawTarget || typeof rawTarget !== 'string') continue;
    const rawTrim = rawTarget.trim();
    if (!rawTrim) continue;

    if (phone) {
      const targetPhone = normalizeUsPhone(rawTrim);
      if (targetPhone && targetPhone === phone) return true;
    }
    if (addr && addr.length >= 6) {
      const targetAddr = normalizeAddressKey(rawTrim);
      if (targetAddr && (targetAddr === addr || addr.includes(targetAddr) || targetAddr.includes(addr))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Evaluates Federal TCPA + strictest intersection of User Home State & Recipient Property State
 * across calling curfews, PA Sunday bans, FL/OK 24h contact caps, known litigator scrubs,
 * DNC flags, global STOP/suppression targets, and 14-day bereavement cooling-off buffers.
 */
export function evaluateOutreachCompliance(input: OutreachComplianceInput): OutreachComplianceResult {
  const nowDate = input.now ? new Date(input.now) : new Date();
  const safeNow = Number.isNaN(nowDate.getTime()) ? new Date() : nowDate;

  const strictest = computeStrictestOutreachRule(input.userHomeState, input.recipientState);
  const recipientStateMeta = getUsStateOption(strictest.recipientRule.stateCode);
  const ianaTimezone = input.recipientTimeZone || TZ_TO_IANA[strictest.recipientRule.timezone] || 'America/New_York';
  const localClock = resolveRecipientLocalClock(safeNow, ianaTimezone);
  const normalizedPhone = normalizeUsPhone(input.phoneNumber);

  const blockers: OutreachBlocker[] = [];
  const warnings: OutreachBlocker[] = [];
  const isTelecomChannel = input.channel === 'call' || input.channel === 'sms';

  // 1. Instant global STOP / Owner Suppression check (applies across all channels)
  if (
    isGloballySuppressedTarget(
      { phoneNumber: input.phoneNumber, targetAddress: input.targetAddress },
      input.suppressedTargets
    )
  ) {
    blockers.push({
      code: 'GLOBAL_STOP_SUPPRESSED',
      severity: 'block',
      message: 'Target matches an active global STOP / privacy opt-out or owner-suppression record. Do not contact.',
      statuteRef: 'Federal TCPA Revocation Rule / State Privacy Opt-Out',
    });
  }

  // 2. Known Serial TCPA Litigator / Plaintiff Number Scrub
  if (
    isTelecomChannel &&
    (input.isKnownLitigator || isKnownTcpLitigatorNumber(input.phoneNumber, input.knownLitigatorNumbers))
  ) {
    blockers.push({
      code: 'KNOWN_LITIGATOR',
      severity: 'block',
      message: 'Phone number flagged by Known Serial TCPA Litigator scrub. Automated and manual outreach blocked.',
      statuteRef: '47 U.S.C. § 227 (TCPA Private Right of Action Risk)',
    });
  }

  // 3. Federal / State DNC scrub flag
  if (isTelecomChannel && (input.onFederalDnc || input.onStateDnc) && !input.hasPriorExpressWrittenConsent) {
    blockers.push({
      code: 'DNC_RESTRICTED',
      severity: 'block',
      message: 'Recipient is flagged on the Federal or State Do-Not-Call registry with no Prior Express Written Consent (PEWC).',
      statuteRef: '47 C.F.R. § 64.1200(c) / State DNC Registry',
    });
  }

  // 4. <14-day Bereavement Cooling-Off Buffer
  let daysSinceFiling: number | null = null;
  if (input.filingDate) {
    const filed = new Date(input.filingDate);
    if (!Number.isNaN(filed.getTime())) {
      daysSinceFiling = Math.floor((safeNow.getTime() - filed.getTime()) / (1000 * 60 * 60 * 24));
      if (daysSinceFiling < strictest.bereavementBufferDays) {
        blockers.push({
          code: 'BEREAVEMENT_BUFFER',
          severity: 'block',
          message: `Estate filing is ${Math.max(0, daysSinceFiling)} day(s) old — within the mandatory ${strictest.bereavementBufferDays}-day bereavement cooling-off buffer.`,
          statuteRef: 'Prob8 Bereavement Protection Policy',
        });
      }
    }
  }

  // 5. Sunday call/SMS prohibition (PA intersection)
  if (isTelecomChannel && strictest.sundayCallsProhibited && localClock.dayShort === 'Sun') {
    blockers.push({
      code: 'SUNDAY_BAN',
      severity: 'block',
      message: `Sunday solicitation calls/texts are prohibited under the strictest governing state rule (${strictest.homeRule.stateCode} ∩ ${strictest.recipientRule.stateCode}).`,
      statuteRef: 'PA Telemarketer Registration Act (73 P.S. § 2241+)',
    });
  }

  // 6. Recipient-timezone curfew enforcement (8 AM–8 PM / 8 AM–9 PM intersection)
  if (isTelecomChannel) {
    const localMins = localClock.hour * 60 + localClock.minute;
    const startMins = parseHhMmToMinutes(strictest.curfewStart);
    const endMins = parseHhMmToMinutes(strictest.curfewEnd);
    if (localMins < startMins || localMins >= endMins) {
      blockers.push({
        code: 'CURFEW_HOURS',
        severity: 'block',
        message: `Recipient local time is ${localClock.formatted} ${recipientStateMeta.timezone}. Outreach restricted to ${strictest.curfewStart}–${strictest.curfewEnd} recipient time.`,
        statuteRef: '47 C.F.R. § 64.1200(c)(1) & State Mini-TCPA Curfews',
      });
    }
  }

  // 7. 24-hour contact frequency cap (FL CS/HB 761 = 3, OK OTSA = 3)
  const contactsLast24h = Math.max(0, Math.floor(Number(input.contactsLast24h || 0)));
  if (
    isTelecomChannel &&
    strictest.maxCallsPer24h !== null &&
    contactsLast24h >= strictest.maxCallsPer24h
  ) {
    blockers.push({
      code: 'FREQUENCY_CAP_24H',
      severity: 'block',
      message: `24-hour contact cap reached (${contactsLast24h}/${strictest.maxCallsPer24h} attempts) under governing mini-TCPA intersection.`,
      statuteRef: 'FL FTSA CS/HB 761 / OK OTSA Mini-TCPA',
    });
  } else if (isTelecomChannel && strictest.maxCallsPer24h !== null && contactsLast24h === strictest.maxCallsPer24h - 1) {
    warnings.push({
      code: 'FREQUENCY_CAP_24H',
      severity: 'warn',
      message: `Final permitted contact in current 24-hour window (${contactsLast24h}/${strictest.maxCallsPer24h} used).`,
      statuteRef: 'FL FTSA CS/HB 761 / OK OTSA Mini-TCPA',
    });
  }

  return {
    allowed: blockers.length === 0,
    channel: input.channel,
    effectiveRule: {
      userHomeState: strictest.homeRule.stateCode,
      recipientState: strictest.recipientRule.stateCode,
      recipientTimezoneLabel: recipientStateMeta.timezone,
      recipientIanaTimezone: ianaTimezone,
      recipientLocalTime: localClock.formatted,
      recipientLocalDay: localClock.dayShort,
      curfewStart: strictest.curfewStart,
      curfewEnd: strictest.curfewEnd,
      sundayCallsProhibited: strictest.sundayCallsProhibited,
      maxCallsPer24h: strictest.maxCallsPer24h,
      bereavementBufferDays: strictest.bereavementBufferDays,
      governingStates: Array.from(new Set([strictest.homeRule.stateCode, strictest.recipientRule.stateCode])),
    },
    normalizedPhone,
    daysSinceFiling,
    blockers,
    warnings,
    checkedAt: safeNow.toISOString(),
  };
}

/**
 * Generates state-mandatory real estate closing guardrails for LOIs and Purchase Contracts:
 * - Wholesale / Equitable Interest Marketing Disclosures (OK SB 1075, IL IDFPR, SC HB 4754, NC § 93A-2, etc.)
 * - Attorney-Review / Rescission clauses (NJ 3-day, IL 5-business-day, etc.)
 * - Probate Overbid / Court Confirmation contingencies (CA IAEA vs. Court Confirmation, NY, NJ, OK, etc.)
 * - FinCEN Residential Real Estate Cash LLC/Trust Transferee Reporting Checklist (31 CFR Part 1031)
 */
export function buildStateClosingGuardrails(
  propertyStateCode: string,
  options: ClosingGuardrailOptions = {}
): StateClosingGuardrails {
  const propRule = getComplianceRuleForState(propertyStateCode);
  const homeRule = getComplianceRuleForState(options.homeState || propertyStateCode);
  const isWholesale = options.isAssignableOrWholesale !== false;
  const isCash = options.isCashTransaction !== false;
  const isEntityOrTrust = options.isEntityOrTrustBuyer !== false;

  const wholesaleSpec = STATE_WHOLESALE_STATUTES[propRule.stateCode];
  const needsWholesale = isWholesale && (propRule.wholesalingDisclosureRequired || Boolean(wholesaleSpec));

  const wholesaleDisclosureTitle = needsWholesale
    ? wholesaleSpec?.title || `${propRule.stateName.toUpperCase()} EQUITABLE INTEREST & WHOLESALING DISCLOSURE`
    : null;
  const wholesaleDisclosureBody = needsWholesale
    ? wholesaleSpec?.body ||
      `Buyer discloses in writing that Buyer acts solely as principal, is not representing Seller as a licensed broker, and provides written notice prior to assigning or marketing any equitable interest under ${propRule.stateName} law.`
    : null;

  const attorneyReviewClause =
    propRule.contractRescissionClause +
    (homeRule.stateCode !== propRule.stateCode && homeRule.contractRescissionClause.toLowerCase().includes('attorney review')
      ? ` (Buyer Home State reference — ${homeRule.stateCode}: ${homeRule.contractRescissionClause})`
      : '');

  const probateContingencyClause =
    STATE_PROBATE_CONTINGENCY_CLAUSES[propRule.stateCode] ||
    `${propRule.stateName.toUpperCase()} PROBATE AUTHORITY CONTINGENCY: ${propRule.probateAdministrationNote}`;

  const fincenChecklistRequired = isCash && isEntityOrTrust;
  const fincenChecklistItems = fincenChecklistRequired
    ? [
        'Identify the Reporting Person (settlement agent, title company, or closing attorney) per FinCEN Residential Real Estate Rule (31 CFR Part 1031).',
        'Collect legal entity / trust transferee details: full legal name, trade name/DBA, principal business address, and IRS TIN/EIN.',
        'Collect Beneficial Owner(s) (≥25% ownership or substantial control) & Signing Individual(s): full legal name, DOB, residential street address, citizenship, and TIN/passport ID.',
        'Document non-financed payment details: total consideration, method of payment (wire/cashier’s check/funds source), originating financial institution, and account number.',
        'Confirm estate/trust transferor identification (decedent/estate name, Personal Representative details, court case number, and county) and retain Real Estate Report filing record for 5 years.',
      ]
    : [];

  return {
    propertyState: propRule.stateCode,
    homeState: homeRule.stateCode,
    wholesaleDisclosureTitle,
    wholesaleDisclosureBody,
    attorneyReviewClause,
    probateContingencyClause,
    fincenChecklistRequired,
    fincenChecklistItems,
  };
}
