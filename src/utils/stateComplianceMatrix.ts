export interface StateComplianceRule {
  stateCode: string;
  stateName: string;
  timezone: 'ET' | 'CT' | 'MT' | 'PT';
  callingCurfewStart: string;
  callingCurfewEnd: string;
  sundayCallsProhibited: boolean;
  maxCallsPer24h: number | null;
  statePrivacyAct: string;
  biometricPrivacyAct: string | null;
  privacyOptOutMandated: boolean;
  wholesalingDisclosureRequired: boolean;
  bereavementBufferDays: number;
  contractRescissionClause: string;
  probateAdministrationNote: string;
  arbitrationCarveOut: string;
}

export const PLATFORM_LEGAL_VERSION_HASH = 'prob8-legal-v2026.12';

type StateSeedTuple = [
  code: string,
  name: string,
  tz: 'ET' | 'CT' | 'MT' | 'PT',
  curfewEnd: string,
  sundayBan: boolean,
  max24h: number | null,
  privacyAct: string,
  biometric: string | null,
  optOutMandated: boolean,
  wholesaleReq: boolean,
  rescission: string,
  probateNote: string,
  arbCarveOut?: string,
];

const DEFAULT_PROBATE_NOTE =
  'Verify Letters Testamentary/Administration, creditor-claim window, and fiduciary deed authority with local title counsel prior to closing.';
const DEFAULT_RESCISSION =
  'No automatic statutory residential rescission period beyond contract terms; verify local attorney-review or HOA rescission statutes.';
const DEFAULT_ARB =
  'Individual binding arbitration where enforceable; small-claims court & non-waivable statutory remedies carved out.';

const STATE_TUPLES: StateSeedTuple[] = [
  ['AL', 'Alabama', 'CT', '20:00', false, null, 'AL Data Breach Notification Act (SB 318)', null, false, false, DEFAULT_RESCISSION, 'AL Probate Court oversees administration; verify publication notice and 6-month creditor claim period.'],
  ['AK', 'Alaska', 'PT', '20:00', false, null, 'AK Personal Information Protection Act (AS 45.48)', null, false, false, DEFAULT_RESCISSION, 'UPC-modeled probate; confirm Personal Representative powers before executing real property transfer.'],
  ['AZ', 'Arizona', 'MT', '21:00', false, null, 'AZ Consumer Fraud & Data Breach Act (ARS § 18-551)', null, false, true, DEFAULT_RESCISSION, 'AZ wholesaling equitable-interest disclosure required (ARS § 44-5101); verify independent vs. supervised probate.'],
  ['AR', 'Arkansas', 'CT', '20:00', false, null, 'AR Personal Information Protection Act (Ark. Code § 4-110)', null, false, false, DEFAULT_RESCISSION, 'Court approval generally required for real estate sales unless will grants explicit power of sale.'],
  ['CA', 'California', 'PT', '20:00', false, null, 'CCPA / CPRA (Cal. Civ. Code § 1798.100 et seq.)', null, true, true, 'Natural Hazard & TDS/Probate disclosures apply; verify IAEA notice timelines.', 'CA IAEA (Independent Administration) vs. Court Confirmation overbid rules (Prob. Code §§ 10300+).', 'California public-injunctive-relief claims (McGill Rule) and non-waivable statutory consumer rights preserved.'],
  ['CO', 'Colorado', 'MT', '20:00', false, null, 'CPA (Colorado Privacy Act, C.R.S. § 6-1-1301)', null, true, false, DEFAULT_RESCISSION, 'Colorado Universal Opt-Out Mechanism (UOOM) honored; verify Personal Representative Deed authority.'],
  ['CT', 'Connecticut', 'ET', '20:00', false, null, 'CTDPA (Connecticut Data Privacy Act, PA 22-15)', null, true, false, DEFAULT_RESCISSION, 'CT Probate Court may require sale approval and statutory notice to heirs/creditors.'],
  ['DE', 'Delaware', 'ET', '20:00', false, null, 'DPDPA (Delaware Personal Data Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'Register of Wills jurisdiction; verify 8-month creditor claim window before insurable closing.'],
  ['DC', 'District of Columbia', 'ET', '20:00', false, null, 'DC Consumer Security Breach Notification Act', null, false, false, 'DC Tenant Opportunity to Purchase Act (TOPA) review required if occupied.', 'Superior Court Probate Division; confirm unsupervised vs. supervised personal representative status.'],
  ['FL', 'Florida', 'ET', '20:00', false, 3, 'FDBR (Florida Digital Bill of Rights) / FTSA CS/HB 761', null, true, true, 'FL CS/HB 761 caps calls/texts to 3 per 24h on same subject.', 'Homestead protections & Summary vs. Formal Administration require Florida probate counsel review.'],
  ['GA', 'Georgia', 'ET', '20:00', false, null, 'GA Fair Business Practices Act (O.C.G.A. § 10-1-393)', null, false, false, DEFAULT_RESCISSION, 'Verify Leave to Sell petition or power-of-sale clause in Letters Testamentary.'],
  ['HI', 'Hawaii', 'PT', '20:00', false, null, 'HI Personal Information Protection (HRS § 487N)', null, false, false, DEFAULT_RESCISSION, 'Confirm Informal vs. Formal probate proceeding and Hawaii real property conveyance disclosures.'],
  ['ID', 'Idaho', 'MT', '20:00', false, null, 'ID Consumer Protection & Breach Notice (IC § 28-51)', null, false, false, DEFAULT_RESCISSION, 'UPC-modeled probate; confirm PR appointment and community-property interests.'],
  ['IL', 'Illinois', 'CT', '20:00', false, null, 'IL PIPA / IDFPR Wholesaling Rule (225 ILCS 454)', 'IL BIPA (740 ILCS 14/1 et seq.)', true, true, 'Standard 5-business-day Attorney Review & Inspection modification period.', 'IDFPR license/disclosure required for >1 wholesale transaction/12 mo; verify Independent vs. Supervised estate.', 'Illinois BIPA statutory biometric protections non-waivable; small-claims remedies preserved.'],
  ['IN', 'Indiana', 'ET', '20:00', false, null, 'INCDPA (Indiana Consumer Data Protection Act)', null, true, false, DEFAULT_RESCISSION, 'Unsupervised vs. Supervised probate; verify court-ordered sale requirements if supervised.'],
  ['IA', 'Iowa', 'CT', '20:00', false, null, 'ICDPA (Iowa Consumer Data Protection Act)', null, true, false, DEFAULT_RESCISSION, 'Iowa requires court authorization or will power-of-sale; verify 4-month creditor notice.'],
  ['KS', 'Kansas', 'CT', '20:00', false, null, 'KS Consumer Protection Act (KSA § 50-623)', null, false, false, DEFAULT_RESCISSION, 'Distinguish Simplified vs. Full probate administration; confirm court sale order.'],
  ['KY', 'Kentucky', 'ET', '20:00', false, null, 'KCDPA (Kentucky Consumer Data Protection Act)', null, true, false, DEFAULT_RESCISSION, 'Confirm District Court probate order, fiduciary bond, and statutory creditor period.'],
  ['LA', 'Louisiana', 'CT', '20:00', false, null, 'LA Database Security Breach Notification Law', null, false, false, DEFAULT_RESCISSION, 'Civil-law Succession proceeding (Independent vs. Judicial Administration); forced heirship review required.'],
  ['ME', 'Maine', 'ET', '20:00', false, null, 'ME Confidentiality of Internet Privacy / Breach Act', null, false, false, DEFAULT_RESCISSION, 'Verify Maine Probate Code PR deed authority and 9-month creditor period.'],
  ['MD', 'Maryland', 'ET', '20:00', false, null, 'MODPA (Maryland Online Data Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'Orphans’ Court / Register of Wills oversight; confirm Regular vs. Modified estate administration.'],
  ['MA', 'Massachusetts', 'ET', '20:00', false, null, 'MA 201 CMR 17.00 Data Security / M.G.L. c. 93H', null, false, false, DEFAULT_RESCISSION, 'MUPC Informal vs. Formal probate; License to Sell real estate often required unless power of sale exists.', 'Massachusetts M.G.L. c. 93A non-waivable consumer remedies preserved.'],
  ['MI', 'Michigan', 'ET', '20:00', false, null, 'MI Identity Theft Protection Act (MCL 445.61)', null, false, false, DEFAULT_RESCISSION, 'EPIC Informal vs. Formal probate; confirm PR restrictions printed directly on Letters of Authority.'],
  ['MN', 'Minnesota', 'CT', '20:00', false, null, 'MCDPA (Minnesota Consumer Data Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'Verify Informal vs. Formal probate and statutory spousal homestead protections.'],
  ['MS', 'Mississippi', 'CT', '20:00', false, null, 'MS Breach Notification Law (Miss. Code § 75-24-29)', null, false, false, DEFAULT_RESCISSION, 'Chancery Court supervises probate real estate sales unless will grants express authority.'],
  ['MO', 'Missouri', 'CT', '20:00', false, null, 'MO Merchandising Practices Act (RSMo § 407)', null, false, false, DEFAULT_RESCISSION, 'Independent vs. Supervised administration; verify 6-month creditor claim period.'],
  ['MT', 'Montana', 'MT', '20:00', false, null, 'MTCDPA (Montana Consumer Data Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'UPC-modeled probate; confirm Personal Representative deed and water/mineral rights disclosures.'],
  ['NE', 'Nebraska', 'CT', '20:00', false, null, 'NDPA (Nebraska Data Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'Verify Informal vs. Formal probate in County Court and PR powers over real estate.'],
  ['NV', 'Nevada', 'PT', '20:00', false, null, 'NV Privacy Law (NRS 603A / SB 220 Opt-Out)', null, true, false, DEFAULT_RESCISSION, 'Confirm Full Administration vs. Summary Administration and mandatory court confirmation rules.'],
  ['NH', 'New Hampshire', 'ET', '20:00', false, null, 'NHPA (New Hampshire Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'Circuit Court Probate Division; verify License to Sell real estate requirements.'],
  ['NJ', 'New Jersey', 'ET', '20:00', false, null, 'NJDPA (New Jersey Data Privacy Act)', null, true, false, 'Mandatory 3-business-day Attorney Review clause on residential real estate contracts.', 'Surrogate’s Court qualification required; confirm executor deed and NJ inheritance/estate tax waiver.', 'New Jersey Plain-Language & CFA non-waivable statutory notice preserved.'],
  ['NM', 'New Mexico', 'MT', '20:00', false, null, 'NM Data Breach Notification Act (NMSA § 57-12C)', null, false, false, DEFAULT_RESCISSION, 'UPC-modeled Informal vs. Formal probate; verify community-property title vesting.'],
  ['NY', 'New York', 'ET', '20:00', false, null, 'NY SHIELD Act (GBS § 899-bb)', null, false, false, 'Customary attorney-drafted contract; 3-day rescission rarely automatic without contract term.', 'Surrogate’s Court restrictions on Letters Testamentary/Administration frequently prohibit sale without order.', 'New York GBL § 349 & § 399-c statutory consumer venue rules preserved.'],
  ['NC', 'North Carolina', 'ET', '20:00', false, null, 'NC Identity Theft Protection Act (N.C.G.S. § 75-60)', null, false, true, 'Standard Due Diligence Period fee/termination mechanics apply.', 'NC § 93A-2 equitable-interest/wholesaling licensing caution; verify Clerk of Superior Court sale approval.'],
  ['ND', 'North Dakota', 'CT', '20:00', false, null, 'ND Notice of Security Breach (N.D.C.C. § 51-30)', null, false, false, DEFAULT_RESCISSION, 'UPC-modeled Informal vs. Formal probate; confirm mineral-interest title exceptions.'],
  ['OH', 'Ohio', 'ET', '20:00', false, null, 'OH Consumer Sales Practices Act / Data Protection Act', null, false, true, 'Ohio R.C. § 4735 equitable-interest & brokerage rules apply to assignment marketing.', 'Probate Court Consent to Power to Sell Real Estate (or will authority) required before closing.'],
  ['OK', 'Oklahoma', 'CT', '20:00', false, 3, 'OK OTSA Mini-TCPA (3/24h cap) / SB 1075 Wholesale Act', null, false, true, 'OK SB 1075 written equitable-interest disclosure mandatory before contract marketing.', 'District Court probate requires court confirmation unless authorized under Oklahoma special rules.'],
  ['OR', 'Oregon', 'PT', '20:00', false, null, 'OCPA (Oregon Consumer Privacy Act)', null, true, true, 'OR Residential Wholesaling Registration & written disclosure (HB 4058) enforced.', 'Verify Personal Representative authority and 4-month creditor notice in Circuit Court.'],
  ['PA', 'Pennsylvania', 'ET', '20:00', true, null, 'PA Breach of Personal Information Notification Act', null, false, true, 'No Sunday solicitation calls permitted; review PA wholesaling disclosure statutes.', 'Register of Wills / Orphans’ Court; confirm Pennsylvania Inheritance Tax clearance requirements.'],
  ['RI', 'Rhode Island', 'ET', '20:00', false, null, 'RIDTPPA (Rhode Island Data Transparency & Privacy Protection Act)', null, true, false, DEFAULT_RESCISSION, 'Municipal Probate Court approval generally required for real estate sales without will power.'],
  ['SC', 'South Carolina', 'ET', '20:00', false, null, 'SC Insurance/Financial Breach & SC HB 4754', null, false, true, 'SC HB 4754 restricts wholesale contract assignment marketing without license/disclosure.', 'SC Probate Court oversees estates; confirm PR Deed and statutory creditor window.'],
  ['SD', 'South Dakota', 'CT', '20:00', false, null, 'SD Data Breach Notice (SDCL § 22-40-19)', null, false, false, DEFAULT_RESCISSION, 'Informal vs. Formal probate; verify PR deed authority and county recording requirements.'],
  ['TN', 'Tennessee', 'CT', '20:00', false, null, 'TIPA (Tennessee Information Protection Act)', null, true, false, DEFAULT_RESCISSION, 'Chancery/Probate Court; verify TennCare estate recovery release before closing.'],
  ['TX', 'Texas', 'CT', '21:00', false, null, 'TDPSA (Texas Data Privacy and Security Act)', 'TX CUBI (Bus. & Com. Code § 503.001)', true, true, 'TX Occ. Code § 1101.0045 equitable-interest disclosure required in writing.', 'Independent Administration (no court sale approval) vs. Dependent Administration (court order required).'],
  ['UT', 'Utah', 'MT', '20:00', false, null, 'UCPA (Utah Consumer Privacy Act)', null, true, false, DEFAULT_RESCISSION, 'UPC-modeled probate; confirm Informal vs. Formal status and title underwriter clearance.'],
  ['VT', 'Vermont', 'ET', '20:00', false, null, 'VT Data Broker Registry & Breach Act (9 V.S.A. § 2430)', null, true, false, DEFAULT_RESCISSION, 'Probate Division license to sell required unless will expressly grants real estate power of sale.'],
  ['VA', 'Virginia', 'ET', '20:00', false, null, 'VCDPA (Virginia Consumer Data Protection Act)', null, true, true, 'VA § 54.1-2100 real estate licensing rules apply to frequent wholesalers.', 'Circuit Court / Commissioner of Accounts; confirm qualification of executor and list of heirs.'],
  ['WA', 'Washington', 'PT', '20:00', false, null, 'WA My Health My Data Act / Breach Notice (RCW 19.255)', 'WA Biometric Privacy (RCW 19.375 / H.B. 1493)', true, false, DEFAULT_RESCISSION, 'Nonintervention probate allows broad PR authority once Nonintervention Order is entered.'],
  ['WV', 'West Virginia', 'ET', '20:00', false, null, 'WV Consumer Credit & Protection Act (W. Va. Code § 46A)', null, false, false, DEFAULT_RESCISSION, 'County Commission oversees probate; confirm fiduciary sale approval and state tax clearances.'],
  ['WI', 'Wisconsin', 'CT', '20:00', false, null, 'WI Notice of Unauthorized Acquisition (§ 134.98)', null, false, false, DEFAULT_RESCISSION, 'Informal vs. Formal probate; verify marital property rights and domiciliary letters.'],
  ['WY', 'Wyoming', 'MT', '20:00', false, null, 'WY Breach of Security of Data System (W.S. § 40-12-501)', null, false, false, DEFAULT_RESCISSION, 'Summary distribution vs. formal probate; confirm District Court order authorizing conveyance.'],
];

export const ALL_51_STATE_COMPLIANCE_RULES: StateComplianceRule[] = STATE_TUPLES.map(
  ([
    stateCode,
    stateName,
    timezone,
    callingCurfewEnd,
    sundayCallsProhibited,
    maxCallsPer24h,
    statePrivacyAct,
    biometricPrivacyAct,
    privacyOptOutMandated,
    wholesalingDisclosureRequired,
    contractRescissionClause,
    probateAdministrationNote,
    arbitrationCarveOut,
  ]) => ({
    stateCode,
    stateName,
    timezone,
    callingCurfewStart: '08:00',
    callingCurfewEnd,
    sundayCallsProhibited,
    maxCallsPer24h,
    statePrivacyAct,
    biometricPrivacyAct,
    privacyOptOutMandated,
    wholesalingDisclosureRequired,
    bereavementBufferDays: 14,
    contractRescissionClause,
    probateAdministrationNote,
    arbitrationCarveOut: arbitrationCarveOut || DEFAULT_ARB,
  })
);

export function getComplianceRuleForState(code?: string | null): StateComplianceRule {
  const upper = (code || 'OH').trim().toUpperCase();
  return (
    ALL_51_STATE_COMPLIANCE_RULES.find((r) => r.stateCode === upper) ||
    ALL_51_STATE_COMPLIANCE_RULES.find((r) => r.stateCode === 'OH')!
  );
}
