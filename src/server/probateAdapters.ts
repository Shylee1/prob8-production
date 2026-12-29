import crypto from 'node:crypto';
import type { CountyPortalRecord } from './persistenceStore.ts';
import { US_STATES } from '../utils/usStates.ts';
import { canAutomateSource, type CourtSourceId } from './sourceAccessPolicy.ts';

/**
 * Policy invariant (§4.1):
 * Never automatically batch skip-trace every property at ingestion.
 * Skip-tracing executes strictly on-demand when an investor clicks Trace.
 */
export const AUTO_SKIP_TRACE_ON_INGESTION = false as const;

export type ProbateAdapterType =
  | 'oscn'
  | 'wcca'
  | 'mycase_in'
  | 'casenet_mo'
  | 'pa_ujs'
  | 'md_casesearch'
  | 'ny_websurrogate'
  | 'tyler_odyssey'
  | 'pioneer_benchmark'
  | 'catalis_civitek'
  | 'equivant_courtview'
  | 'public_notice_aggregator'
  | 'county_register_tax_roll'
  | 'generic_clerk_scraper';

export interface AdapterAuditProfile {
  adapterType: ProbateAdapterType;
  category: 'statewide_open_portal' | 'commercial_cms' | 'fee_state_workaround' | 'generic_clerk';
  label: string;
  basePortalUrl: string;
  coveredStates: string[];
  portalFeeUsd: 0;
  requiresSessionCookie: boolean;
  sessionTimeoutMs: number;
  baseDelayMs: number;
  jitterMaxMs: number;
  maxRequestsPerMinute: number;
  wafRiskLevel: 'low' | 'medium' | 'high';
  antiBotNotes: string;
  freeWorkaroundStrategy: string;
  searchUrlTemplate: string;
}

export interface ParsedDocketListing {
  caseNumber: string;
  title: string;
  docketUrl: string;
  countyName: string;
  stateCode: string;
  adapterType: ProbateAdapterType;
  rawSnippet: string;
}

export const PROBATE_ADAPTER_REGISTRY: Record<ProbateAdapterType, AdapterAuditProfile> = {
  oscn: {
    adapterType: 'oscn',
    category: 'statewide_open_portal',
    label: 'Oklahoma State Courts Network (OSCN — 77 Counties)',
    basePortalUrl: 'https://www.oscn.net/dockets/Search.aspx',
    coveredStates: ['OK'],
    portalFeeUsd: 0,
    requiresSessionCookie: false,
    sessionTimeoutMs: 12000,
    baseDelayMs: 2200,
    jitterMaxMs: 1800,
    maxRequestsPerMinute: 12,
    wafRiskLevel: 'medium',
    antiBotNotes: 'Sequential ASPX docket pages throttle rapid bursts; enforce ≥2.2s + jitter per request and honor Retry-After.',
    freeWorkaroundStrategy: 'Direct statewide open docket HTML search covering all 77 Oklahoma counties with zero portal fees.',
    searchUrlTemplate: 'https://www.oscn.net/dockets/Results.aspx?db={countySlug}&dcct=PB',
  },
  wcca: {
    adapterType: 'wcca',
    category: 'statewide_open_portal',
    label: 'Wisconsin Circuit Court Access (WCCA)',
    basePortalUrl: 'https://wcca.wicourts.gov/',
    coveredStates: ['WI'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 2500,
    jitterMaxMs: 2000,
    maxRequestsPerMinute: 10,
    wafRiskLevel: 'medium',
    antiBotNotes: 'Public REST/search endpoints apply per-IP burst limits and ephemeral session cookies.',
    freeWorkaroundStrategy: 'Use WCCA public case-type PR/IN filter paired with county register/tax-roll cross-match.',
    searchUrlTemplate: 'https://wcca.wicourts.gov/case.html',
  },
  mycase_in: {
    adapterType: 'mycase_in',
    category: 'statewide_open_portal',
    label: 'Indiana MyCase Statewide Odyssey Portal',
    basePortalUrl: 'https://public.courts.in.gov/mycase/',
    coveredStates: ['IN'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 3000,
    jitterMaxMs: 2400,
    maxRequestsPerMinute: 8,
    wafRiskLevel: 'high',
    antiBotNotes: 'Odyssey-backed session tokens expire rapidly; keep single concurrency per domain and back off cleanly on 429/403.',
    freeWorkaroundStrategy: 'Query probate case prefixes (ES/EU/EM) with jittered pacing + county GIS parcel lookup.',
    searchUrlTemplate: 'https://public.courts.in.gov/mycase/#/vw/Search',
  },
  casenet_mo: {
    adapterType: 'casenet_mo',
    category: 'statewide_open_portal',
    label: 'Missouri Case.net Statewide Judiciary',
    basePortalUrl: 'https://www.courts.mo.gov/cnet/welcome.do',
    coveredStates: ['MO'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 2800,
    jitterMaxMs: 2200,
    maxRequestsPerMinute: 8,
    wafRiskLevel: 'high',
    antiBotNotes: 'Strict JSESSIONID expiration and anti-scraping challenge thresholds on rapid queries.',
    freeWorkaroundStrategy: 'Use judicial-circuit probate case type codes with conservative per-domain pacing.',
    searchUrlTemplate: 'https://www.courts.mo.gov/cnet/caseNoSearch.do',
  },
  pa_ujs: {
    adapterType: 'pa_ujs',
    category: 'statewide_open_portal',
    label: 'Pennsylvania UJS Web Portal',
    basePortalUrl: 'https://ujsportal.pacourts.us/',
    coveredStates: ['PA'],
    portalFeeUsd: 0,
    requiresSessionCookie: false,
    sessionTimeoutMs: 12000,
    baseDelayMs: 2400,
    jitterMaxMs: 1900,
    maxRequestsPerMinute: 12,
    wafRiskLevel: 'medium',
    antiBotNotes: 'Rate-limits concurrent PDF docket sheet fetches; pace downloads and skip unchanged SHA-256 hashes.',
    freeWorkaroundStrategy: 'Combine UJS Orphans’ Court notices with county Register of Wills index & tax roll.',
    searchUrlTemplate: 'https://ujsportal.pacourts.us/CaseSearch',
  },
  md_casesearch: {
    adapterType: 'md_casesearch',
    category: 'statewide_open_portal',
    label: 'Maryland Judiciary Case Search',
    basePortalUrl: 'https://casesearch.courts.state.md.us/',
    coveredStates: ['MD'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 2600,
    jitterMaxMs: 2100,
    maxRequestsPerMinute: 9,
    wafRiskLevel: 'high',
    antiBotNotes: 'Disclaimer acceptance cookie required prior to search; session timeout resets every ~20 minutes.',
    freeWorkaroundStrategy: 'Pair Register of Wills estate notices with Maryland SDAT open real property tax roll.',
    searchUrlTemplate: 'https://casesearch.courts.state.md.us/casesearch/',
  },
  ny_websurrogate: {
    adapterType: 'ny_websurrogate',
    category: 'statewide_open_portal',
    label: 'New York UCS WebSurrogate',
    basePortalUrl: 'https://websurrogates.nycourts.gov/',
    coveredStates: ['NY'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 3200,
    jitterMaxMs: 2500,
    maxRequestsPerMinute: 7,
    wafRiskLevel: 'high',
    antiBotNotes: 'ASP.NET ViewState + CAPTCHA risk on aggressive paging; run small jittered county windows.',
    freeWorkaroundStrategy: 'Filter Surrogate’s Court estate filings by date window and enrich via NYC ACRIS / NY tax rolls.',
    searchUrlTemplate: 'https://websurrogates.nycourts.gov/Home/Welcome',
  },
  tyler_odyssey: {
    adapterType: 'tyler_odyssey',
    category: 'commercial_cms',
    label: 'Tyler Technologies Odyssey Public Access',
    basePortalUrl: 'https://www.tylertech.com/products/odyssey',
    coveredStates: ['TX', 'MN', 'NM', 'GA', 'ID', 'IL', 'NC', 'ND', 'WA'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 18000,
    baseDelayMs: 3500,
    jitterMaxMs: 2800,
    maxRequestsPerMinute: 6,
    wafRiskLevel: 'high',
    antiBotNotes: 'Cloudflare/WAF + rotating search tokens across county portals; stop domain batch immediately on challenge.',
    freeWorkaroundStrategy: 'Use public county Odyssey docket indexes paired with county Appraisal District / GIS rolls.',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+Odyssey+probate+portal',
  },
  pioneer_benchmark: {
    adapterType: 'pioneer_benchmark',
    category: 'commercial_cms',
    label: 'Pioneer Technology Group Benchmark',
    basePortalUrl: 'https://www.pioneertechgroup.com/',
    coveredStates: ['FL', 'OH'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 2600,
    jitterMaxMs: 2000,
    maxRequestsPerMinute: 10,
    wafRiskLevel: 'medium',
    antiBotNotes: 'ASP.NET session cookies required for county clerk search; image PDFs fall back to deterministic layout OCR.',
    freeWorkaroundStrategy: 'Leverage FL/OH open clerk probate dockets + county property appraiser CSV/GIS rolls.',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+Benchmark+probate+clerk',
  },
  catalis_civitek: {
    adapterType: 'catalis_civitek',
    category: 'commercial_cms',
    label: 'Catalis / CiviTek OCRS County Clerk',
    basePortalUrl: 'https://www.civitekflorida.com/',
    coveredStates: ['FL', 'SC', 'TN', 'VA'],
    portalFeeUsd: 0,
    requiresSessionCookie: false,
    sessionTimeoutMs: 14000,
    baseDelayMs: 2500,
    jitterMaxMs: 1900,
    maxRequestsPerMinute: 10,
    wafRiskLevel: 'medium',
    antiBotNotes: 'Standard web-form throttles; cache unchanged docket PDFs by SHA-256 to minimize fetches.',
    freeWorkaroundStrategy: 'Read open OCRS/clerk probate calendars cross-checked against county tax assessor rolls.',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+CiviTek+probate+records',
  },
  equivant_courtview: {
    adapterType: 'equivant_courtview',
    category: 'commercial_cms',
    label: 'Equivant / CourtView County Dockets',
    basePortalUrl: 'https://www.equivant.com/',
    coveredStates: ['OH', 'MI', 'ME', 'MA', 'DE', 'AK'],
    portalFeeUsd: 0,
    requiresSessionCookie: true,
    sessionTimeoutMs: 15000,
    baseDelayMs: 2800,
    jitterMaxMs: 2200,
    maxRequestsPerMinute: 9,
    wafRiskLevel: 'medium',
    antiBotNotes: 'Stateful wicket/JSP sessions expire after inactivity; enforce low concurrency and linear retries.',
    freeWorkaroundStrategy: 'Direct county CourtView estate search linked with County Auditor parcel & deed records.',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+CourtView+probate+docket',
  },
  public_notice_aggregator: {
    adapterType: 'public_notice_aggregator',
    category: 'fee_state_workaround',
    label: 'Statewide Public-Notice Matcher (Fee-State $0 Workaround)',
    basePortalUrl: 'https://www.uspublicnotices.org/',
    coveredStates: ['AL', 'MS', 'NE', 'UT', 'SD', 'WY', 'MT', 'WV'],
    portalFeeUsd: 0,
    requiresSessionCookie: false,
    sessionTimeoutMs: 12000,
    baseDelayMs: 2000,
    jitterMaxMs: 1500,
    maxRequestsPerMinute: 15,
    wafRiskLevel: 'low',
    antiBotNotes: 'Respect robots.txt and rate-limit per newspaper/press-association domain.',
    freeWorkaroundStrategy: 'Match statutory Notices to Creditors & Estate Notices against county tax rolls ($0 court-portal fee).',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+%22notice+to+creditors%22+probate',
  },
  county_register_tax_roll: {
    adapterType: 'county_register_tax_roll',
    category: 'fee_state_workaround',
    label: 'County Register of Deeds & Tax-Roll Cross-Matcher',
    basePortalUrl: 'https://www.census.gov/geographies.html',
    coveredStates: ['CA', 'AZ', 'CO', 'NV', 'OR', 'CT', 'NH', 'VT', 'RI', 'NJ', 'KY', 'LA', 'KS', 'IA', 'AR', 'HI', 'DC'],
    portalFeeUsd: 0,
    requiresSessionCookie: false,
    sessionTimeoutMs: 12000,
    baseDelayMs: 1800,
    jitterMaxMs: 1400,
    maxRequestsPerMinute: 15,
    wafRiskLevel: 'low',
    antiBotNotes: 'Open data/ArcGIS feature services typically cap page sizes at 1000–2000 rows per call.',
    freeWorkaroundStrategy: 'Cross-match free county parcel rolls, deceased-owner flags, and probate court indexes.',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+tax+assessor+GIS+parcel+probate',
  },
  generic_clerk_scraper: {
    adapterType: 'generic_clerk_scraper',
    category: 'generic_clerk',
    label: 'Generic County Probate Clerk HTML Adapter',
    basePortalUrl: 'https://duckduckgo.com/',
    coveredStates: [],
    portalFeeUsd: 0,
    requiresSessionCookie: false,
    sessionTimeoutMs: 12000,
    baseDelayMs: 2400,
    jitterMaxMs: 2000,
    maxRequestsPerMinute: 10,
    wafRiskLevel: 'medium',
    antiBotNotes: 'Unknown clerk CMS; default to conservative 2.4s + jitter delay and immediate 429/403 circuit-break.',
    freeWorkaroundStrategy: 'Fallback deterministic clerk HTML + county assessor lookup when state lacks a unified portal.',
    searchUrlTemplate: 'https://duckduckgo.com/?q={countyName}+{stateCode}+probate+court+clerk+docket',
  },
};

const STATE_PRIMARY_ADAPTER_MAP: Record<string, ProbateAdapterType> = {
  OK: 'oscn',
  WI: 'wcca',
  IN: 'mycase_in',
  MO: 'casenet_mo',
  PA: 'pa_ujs',
  MD: 'md_casesearch',
  NY: 'ny_websurrogate',
  AL: 'public_notice_aggregator',
  MS: 'public_notice_aggregator',
  NE: 'public_notice_aggregator',
  UT: 'public_notice_aggregator',
  SD: 'public_notice_aggregator',
  WY: 'public_notice_aggregator',
  MT: 'public_notice_aggregator',
  WV: 'public_notice_aggregator',
  TX: 'tyler_odyssey',
  MN: 'tyler_odyssey',
  NM: 'tyler_odyssey',
  GA: 'tyler_odyssey',
  ID: 'tyler_odyssey',
  IL: 'tyler_odyssey',
  NC: 'tyler_odyssey',
  ND: 'tyler_odyssey',
  WA: 'tyler_odyssey',
  FL: 'pioneer_benchmark',
  SC: 'catalis_civitek',
  TN: 'catalis_civitek',
  VA: 'catalis_civitek',
  OH: 'equivant_courtview',
  MI: 'equivant_courtview',
  ME: 'equivant_courtview',
  MA: 'equivant_courtview',
  DE: 'equivant_courtview',
  AK: 'equivant_courtview',
  CA: 'county_register_tax_roll',
  AZ: 'county_register_tax_roll',
  CO: 'county_register_tax_roll',
  NV: 'county_register_tax_roll',
  OR: 'county_register_tax_roll',
  CT: 'county_register_tax_roll',
  NH: 'county_register_tax_roll',
  VT: 'county_register_tax_roll',
  RI: 'county_register_tax_roll',
  NJ: 'county_register_tax_roll',
  KY: 'county_register_tax_roll',
  LA: 'county_register_tax_roll',
  KS: 'county_register_tax_roll',
  IA: 'county_register_tax_roll',
  AR: 'county_register_tax_roll',
  HI: 'county_register_tax_roll',
  DC: 'county_register_tax_roll',
};

export function getAdapterForState(stateCode: string): AdapterAuditProfile {
  const upper = (stateCode || 'OH').trim().toUpperCase();
  const type = STATE_PRIMARY_ADAPTER_MAP[upper] || 'generic_clerk_scraper';
  return PROBATE_ADAPTER_REGISTRY[type];
}

export function buildCountySearchUrl(
  adapter: AdapterAuditProfile,
  countyName: string,
  stateCode: string
): string {
  const countySlug = countyName.toLowerCase().replace(/\s+county$/i, '').replace(/[^a-z0-9]+/g, '');
  return adapter.searchUrlTemplate
    .replace('{countySlug}', encodeURIComponent(countySlug))
    .replace('{countyName}', encodeURIComponent(countyName))
    .replace('{stateCode}', encodeURIComponent(stateCode.toUpperCase()));
}

/**
 * Computes human-jittered per-domain pacing delay so courthouse portals never
 * see robotic burst traffic or trigger WAF IP blocks.
 */
export function computeJitteredDelayMs(
  adapter: Pick<AdapterAuditProfile, 'baseDelayMs' | 'jitterMaxMs'>,
  randomValue = crypto.randomInt(0, 1_000_001) / 1_000_000
): number {
  const clamped = Math.max(0, Math.min(1, randomValue));
  return Math.round(adapter.baseDelayMs + adapter.jitterMaxMs * clamped);
}

export function detectWafOrThrottleResponse(status: number, bodySnippet = ''): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  const lower = bodySnippet.toLowerCase();
  return (
    lower.includes('cloudflare') ||
    lower.includes('cf-ray') ||
    lower.includes('captcha') ||
    lower.includes('access denied') ||
    lower.includes('too many requests')
  );
}

export function createDomainPacer() {
  const nextAllowedByHost = new Map<string, number>();

  return async function paceDomain(
    urlString: string,
    adapter: AdapterAuditProfile
  ): Promise<number> {
    let host = 'default';
    try {
      host = new URL(urlString).hostname.toLowerCase();
    } catch {
      host = 'default';
    }
    const now = Date.now();
    const earliest = nextAllowedByHost.get(host) ?? now;
    const waitMs = Math.max(0, earliest - now);
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    const delay = computeJitteredDelayMs(adapter);
    nextAllowedByHost.set(host, Date.now() + delay);
    return delay;
  };
}

/**
 * Safe deterministic HTML docket-link extractor for open county/state probate portals.
 * Uses zero external AI calls and returns normalized case references only.
 */
export function parseProbateDocketListingHtml(
  html: string,
  meta: { stateCode: string; countyName: string; adapterType: ProbateAdapterType; baseUrl: string }
): ParsedDocketListing[] {
  const results: ParsedDocketListing[] = [];
  const seen = new Set<string>();
  const anchorRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const casePattern = /\b(\d{2,4}[-/](?:PR|PB|PRO|ES|EU|EST|P)[-/]\d{2,8}|(?:PR|PB|ES)[- ]\d{2,4}[- ]\d{2,8})\b/i;

  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    const text = match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const caseMatch = text.match(casePattern) || rawHref.match(casePattern);
    if (!caseMatch) continue;
    const caseNumber = caseMatch[1].toUpperCase();
    if (seen.has(caseNumber)) continue;
    seen.add(caseNumber);

    let resolvedUrl = meta.baseUrl;
    try {
      const parsed = new URL(rawHref, meta.baseUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        resolvedUrl = parsed.toString();
      }
    } catch {
      resolvedUrl = meta.baseUrl;
    }

    results.push({
      caseNumber,
      title: text.slice(0, 180) || `Probate Case ${caseNumber}`,
      docketUrl: resolvedUrl,
      countyName: meta.countyName,
      stateCode: meta.stateCode.toUpperCase(),
      adapterType: meta.adapterType,
      rawSnippet: text.slice(0, 240),
    });
  }
  return results;
}

/**
 * Generates the baseline 51-jurisdiction County Portal Adapter Registry matching
 * public.county_portals schema constraints with zero portal fees ($0).
 */
export function buildBaselineCountyPortalRegistry(): CountyPortalRecord[] {
  return US_STATES.map((st) => {
    const adapter = getAdapterForState(st.code);
    const labelCounty = st.code === 'DC' ? 'District of Columbia' : `${st.name} Statewide Hub`;
    return {
      id: `portal-${st.code.toLowerCase()}-statewide`,
      stateCode: st.code,
      countyName: labelCounty,
      timezone: st.timezone,
      adapterType: adapter.adapterType,
      isFeeState: adapter.category === 'fee_state_workaround',
      freeWorkaroundStrategy: adapter.freeWorkaroundStrategy,
      probateSearchUrl: buildCountySearchUrl(adapter, labelCounty, st.code),
      assessorGisUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`${st.name} county tax assessor GIS parcel lookup`)}`,
      publicNoticeUrl: `https://duckduckgo.com/?q=${encodeURIComponent(`${st.name} probate notice to creditors public notice`)}`,
      // Public search availability is not authorization for automated bulk collection.
      // Keep every endpoint disabled until its exact terms, robots.txt, and written
      // authorization (where required) have been verified in sourceAccessPolicy.ts.
      crawlEnabled: canAutomateSource(adapter.adapterType as CourtSourceId, {
        approved: false,
        robotsAllowed: false,
      }).allowed,
      lastStatus: 'authorization_required',
      activeListingsCount: 0,
    };
  });
}

export function getAdapterAuditSummary() {
  const adapters = Object.values(PROBATE_ADAPTER_REGISTRY);
  return {
    totalAdapters: adapters.length,
    totalJurisdictionsCovered: US_STATES.length,
    autoSkipTraceOnIngestion: AUTO_SKIP_TRACE_ON_INGESTION,
    portalFeeUsd: 0,
    byCategory: {
      statewide_open_portal: adapters.filter((a) => a.category === 'statewide_open_portal').length,
      commercial_cms: adapters.filter((a) => a.category === 'commercial_cms').length,
      fee_state_workaround: adapters.filter((a) => a.category === 'fee_state_workaround').length,
      generic_clerk: adapters.filter((a) => a.category === 'generic_clerk').length,
    },
    adapters,
  };
}
