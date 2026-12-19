import type { CountyResource, PropertyRecord } from '../types.ts';
import { buildStateClosingGuardrails, type ClosingGuardrailOptions } from './outreachGuardrails.ts';

const STATE_PROBATE_RULES: Record<
  string,
  {
    administrationTypes: string;
    creditorClaimWindow: string;
    typicalTimelineMonths: string;
    smallEstateThreshold: string;
    homesteadNotes: string;
    courtSuffix: string;
  }
> = {
  OH: {
    administrationTypes: 'Full Administration, Summary Release, or Release from Administration',
    creditorClaimWindow: '6 months from date of death (ORC § 2117.06)',
    typicalTimelineMonths: '6–9 months',
    smallEstateThreshold: '$35,000 ($100,000 if surviving spouse)',
    homesteadNotes: 'Ohio allows Transfer-on-Death Designation Affidavits; spousal mansion house election applies.',
    courtSuffix: 'Court of Common Pleas — Probate Division',
  },
  FL: {
    administrationTypes: 'Formal Administration vs. Summary Administration',
    creditorClaimWindow: '3 months from first publication of Notice to Creditors',
    typicalTimelineMonths: '5–9 months (Formal) / 4–8 weeks (Summary)',
    smallEstateThreshold: '$75,000 non-exempt assets',
    homesteadNotes: 'Florida Constitutional Homestead passes outside probate administration with court order.',
    courtSuffix: 'Circuit Court — Probate Division',
  },
  OK: {
    administrationTypes: 'Regular Probate Administration vs. Summary Administration (58 O.S. § 245)',
    creditorClaimWindow: '2 months after Notice to Creditors publication',
    typicalTimelineMonths: '4–8 months',
    smallEstateThreshold: '$50,000 small estate affidavit',
    homesteadNotes: 'Oklahoma homestead rights & 58 O.S. probate appraisals protect estate equity during court administration.',
    courtSuffix: 'District Court — Probate Division',
  },
  TX: {
    administrationTypes: 'Independent Administration (Standard) vs. Dependent Administration / Muniment of Title',
    creditorClaimWindow: '4 months after Notice to Creditors',
    typicalTimelineMonths: '3–6 months (Independent)',
    smallEstateThreshold: '$75,000 excluding homestead & exempt property',
    homesteadNotes: 'Texas Independent Executors with power of sale close cleanly upon Letters Testamentary.',
    courtSuffix: 'Statutory Probate / County Court at Law',
  },
  AZ: {
    administrationTypes: 'Informal Probate (Registrar) vs. Formal Probate (UPC State)',
    creditorClaimWindow: '4 months from first publication of Notice to Creditors',
    typicalTimelineMonths: '4–8 months',
    smallEstateThreshold: '$100,000 real property affidavit (6 months post-death)',
    homesteadNotes: 'Arizona community property with right of survivorship & Beneficiary Deeds are common.',
    courtSuffix: 'Superior Court — Probate Registrar',
  },
  CA: {
    administrationTypes: 'IAEA (Independent Administration of Estates Act) vs. Court Confirmation',
    creditorClaimWindow: '4 months after Letters Testamentary/Administration issued',
    typicalTimelineMonths: '9–15 months',
    smallEstateThreshold: '$184,500 personal property / $61,500 real property summary',
    homesteadNotes: 'Full IAEA authority lets executor sell cleanly via 15-day Notice of Proposed Action.',
    courtSuffix: 'Superior Court — Probate Department',
  },
  IL: {
    administrationTypes: 'Independent Administration vs. Supervised Administration',
    creditorClaimWindow: '6 months from first publication of Notice',
    typicalTimelineMonths: '6–12 months',
    smallEstateThreshold: '$100,000 personal property (real property requires probate or Bond in Lieu)',
    homesteadNotes: 'Cook & collar counties require specific transfer tax stamps & municipal water certifications.',
    courtSuffix: 'Circuit Court — Probate Division',
  },
  GA: {
    administrationTypes: 'Solemn Form Probate (with Letters Testamentary) vs. Year’s Support',
    creditorClaimWindow: '3 months after final weekly Notice to Debtors and Creditors',
    typicalTimelineMonths: '4–8 months',
    smallEstateThreshold: 'No formal dollar cap if no will & all heirs consent (Order Declaring No Admin)',
    homesteadNotes: 'Georgia allows rapid closing once executor receives Letters Testamentary with power of sale.',
    courtSuffix: 'County Probate Court',
  },
  WA: {
    administrationTypes: 'Nonintervention Probate (Standard) vs. Intervention Probate',
    creditorClaimWindow: '4 months from publication of Notice to Creditors',
    typicalTimelineMonths: '4–7 months',
    smallEstateThreshold: '$100,000 personal property (Lack of Probate Affidavit for title)',
    homesteadNotes: 'Nonintervention status allows executor to convey title immediately without court confirmation.',
    courtSuffix: 'Superior Court — Probate Department',
  },
  NC: {
    administrationTypes: 'General Administration vs. Limited Personal Representative',
    creditorClaimWindow: '3 months from first publication of Notice to Creditors',
    typicalTimelineMonths: '6–10 months',
    smallEstateThreshold: '$20,000 ($30,000 spouse)',
    homesteadNotes: 'Clerk of Superior Court serves as ex-officio Judge of Probate.',
    courtSuffix: 'Superior Court — Estates Division',
  },
  CO: {
    administrationTypes: 'Informal Probate vs. Formal Probate (Uniform Probate Code)',
    creditorClaimWindow: '4 months from first publication (or 1 year from death)',
    typicalTimelineMonths: '6–9 months',
    smallEstateThreshold: '$82,000 personal property',
    homesteadNotes: 'Beneficiary deeds and informal registrar appointments streamline real estate conveyances.',
    courtSuffix: 'District Court — Probate Division',
  },
};

export function getCountyPortalDirectory(location: {
  city: string;
  state: string;
  county: string;
  zip?: string;
  apn?: string;
}): CountyResource {
  const stateCode = (location.state || 'US').toUpperCase();
  const countyClean = (location.county || location.city || 'County').replace(/\s+County$/i, '').trim();
  const countySlug = countyClean.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const stateRule = STATE_PROBATE_RULES[stateCode] ?? {
    administrationTypes: 'Independent / Informal Administration vs. Supervised Court Administration',
    creditorClaimWindow: '3–6 months following statutory Notice to Creditors publication',
    typicalTimelineMonths: '6–10 months',
    smallEstateThreshold: 'Varies by state statute ($25,000–$100,000)',
    homesteadNotes: 'Verify Letters Testamentary / Letters of Administration power-of-sale clause with title company.',
    courtSuffix: 'County Probate & Surrogate Court',
  };

  return {
    state: stateCode,
    county: location.county || `${location.city} County`,
    probateCourtClerk: {
      officeName: `${location.county || countyClean} ${stateRule.courtSuffix}`,
      phone: `Official ${countyClean} Clerk Directory`,
      address: `${location.county || countyClean} Courthouse, ${location.city}, ${stateCode}`,
      portalUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`${location.county} ${stateCode} Probate Court Clerk docket search`)}`,
      filingFeeEstimate: 'Check county clerk schedule ($150–$400 typical)',
    },
    taxAssessor: {
      officeName: `${location.county || countyClean} Tax Assessor / Auditor`,
      phone: `Official ${countyClean} Assessor Office`,
      portalUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`${location.county} ${stateCode} Tax Assessor parcel lookup ${location.apn || ''}`.trim())}`,
      millageSummary: `Public parcel tax & deed history search for ${location.county || location.city}, ${stateCode}`,
    },
    stateProbateRules: {
      administrationTypes: stateRule.administrationTypes,
      creditorClaimWindow: stateRule.creditorClaimWindow,
      typicalTimelineMonths: stateRule.typicalTimelineMonths,
      smallEstateThreshold: stateRule.smallEstateThreshold,
      homesteadNotes: stateRule.homesteadNotes,
    },
    countyMarketMetrics: {
      medianDaysOnMarket: 0,
      medianSalePrice: 0,
      yoyAppreciationPct: 0,
      investorSharePct: 0,
    },
    localForms: [
      {
        title: `${stateCode} Letters Testamentary / Authority Verification Checklist`,
        formCode: `${stateCode}-PR-101`,
        description: `Verify whether Personal Representative holds Independent Power of Sale under ${location.county} Probate Court authority.`,
      },
      {
        title: `${location.county} As-Is Probate Real Estate Purchase Agreement`,
        formCode: `${countySlug.toUpperCase().slice(0, 6) || 'US'}-PSA`,
        description: `Contract template incorporating ${stateCode} statutory disclosures and probate court contingency language.`,
      },
    ],
  };
}

export function getCountyResourcesForProperty(property: PropertyRecord): CountyResource {
  const base = getCountyPortalDirectory({
    city: property.city,
    state: property.state,
    county: property.county,
    zip: property.zip,
    apn: property.apn,
  });

  if (property.assessorData.assessedValue > 0 || property.assessorData.annualTaxes > 0) {
    base.taxAssessor.millageSummary = `Assessed at $${property.assessorData.assessedValue.toLocaleString()} · Annual Taxes $${property.assessorData.annualTaxes.toLocaleString()} (${property.assessorData.taxYear})`;
  }
  return base;
}

export function buildLocalizedLoiTemplate(
  property: PropertyRecord,
  offerPrice: number,
  earnestMoney = 2500,
  closingDays = 21,
  options: ClosingGuardrailOptions = {}
): string {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const guardrails = buildStateClosingGuardrails(property.state, options);

  const sections: string[] = [
    `LETTER OF INTENT TO PURCHASE REAL ESTATE (PROBATE ESTATE)

Date: ${today}
To: ${property.executorName || 'Personal Representative'}, Personal Representative / Executor of ${property.decedentName || 'Estate'}
Probate Case Reference: ${property.courtName || `${property.county} Probate Court`} — Case #${property.probateCaseNumber || 'TBD'}
Subject Property: ${property.address}, ${property.city}, ${property.state} ${property.zip}
County Assessor APN: ${property.apn || 'Verify Parcel ID'} (${property.county})

1. PURCHASE PRICE & TERMS
Buyer proposes an all-cash purchase price of $${offerPrice.toLocaleString()} USD, payable via wire transfer at closing, with no financing or appraisal contingencies.

2. CONDITION OF PROPERTY (AS-IS)
Property shall be conveyed in strict "As-Is, Where-Is" condition. Seller/Estate is not required to perform any repairs, cleanout, or debris removal prior to closing.

3. EARNEST MONEY & TITLE
Buyer will deposit $${earnestMoney.toLocaleString()} earnest money with a licensed ${property.state} title and escrow company within 3 business days of mutual execution.

4. CLOSING TIMELINE & PROBATE CONTINGENCY
Closing to occur within ${closingDays} calendar days, or immediately upon issuance of Court Order / Letters Testamentary confirming Personal Representative authority in ${property.county}, ${property.state}.
${guardrails.probateContingencyClause}

5. CLOSING COSTS
Buyer agrees to pay standard title policy premiums and escrow settlement fees so the Estate nets the stated proceeds (subject only to prorated property taxes and existing liens of record).

6. ATTORNEY-REVIEW & STATUTORY RESCISSION NOTICE (${guardrails.propertyState})
${guardrails.attorneyReviewClause}`,
  ];

  let nextSectionNum = 7;

  if (guardrails.wholesaleDisclosureTitle && guardrails.wholesaleDisclosureBody) {
    sections.push(`${nextSectionNum}. ${guardrails.wholesaleDisclosureTitle}
${guardrails.wholesaleDisclosureBody}`);
    nextSectionNum += 1;
  }

  if (guardrails.fincenChecklistRequired && guardrails.fincenChecklistItems.length > 0) {
    const checklist = guardrails.fincenChecklistItems.map((item, idx) => `   [ ] ${idx + 1}. ${item}`).join('\n');
    sections.push(`${nextSectionNum}. FINCEN RESIDENTIAL REAL ESTATE REPORTING CHECKLIST (CASH LLC / TRUST TRANSFEREE)
${checklist}`);
  }

  sections.push(`IMPORTANT LEGAL NOTICE
This draft is a software-generated template for informational convenience only and does not constitute legal, brokerage, tax, or appraisal advice. Consult a licensed ${guardrails.propertyState} real estate/probate attorney prior to execution.

Submitted Respectfully,
Buyer / Acquisition Partner`);

  return sections.join('\n\n');
}
