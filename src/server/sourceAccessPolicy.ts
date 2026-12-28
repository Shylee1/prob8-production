/**
 * Source authorization and conservative transport policy for court/assessor sources.
 *
 * This module intentionally fails closed. A public-facing search page is not
 * evidence that bulk commercial extraction is permitted. No proxy/IP rotation,
 * CAPTCHA solving, session impersonation, or challenge bypass is supported.
 */
export type SourceAuthorization =
  | 'approved'
  | 'agreement_required'
  | 'prohibited'
  | 'pending_review';

export interface SourcePolicy {
  authorization: SourceAuthorization;
  evidence: string;
  minimumIntervalMs: number;
  maxRequestsPerRun: number;
  maxConcurrentRequests: 1;
  robotsTxtRequired: true;
  honorRetryAfter: true;
  stopOn403: true;
  stopOn429: true;
  stopOn503: true;
  stopOnChallenge: true;
}

const policy = (
  authorization: SourceAuthorization,
  evidence: string,
  minimumIntervalMs = 10_000,
  maxRequestsPerRun = 250
): SourcePolicy => ({
  authorization,
  evidence,
  minimumIntervalMs,
  maxRequestsPerRun,
  maxConcurrentRequests: 1,
  robotsTxtRequired: true,
  honorRetryAfter: true,
  stopOn403: true,
  stopOn429: true,
  stopOn503: true,
  stopOnChallenge: true,
});

/**
 * Official terms checked 2026-12-28.
 * "pending_review" means no automated ingestion until current terms and written
 * bulk/commercial permission have been verified for the exact endpoint and use.
 */
export const COURT_SOURCE_POLICIES = {
  oscn: policy('pending_review', 'Public search exists; no verified bulk/commercial automation permission or published request quota located.', 10_000, 250),
  wcca: policy('agreement_required', 'Wisconsin CCAP provides a separate bulk REST subscription/agreement; public WCCA pages are protected against scraping.', 10_000, 250),
  mycase_in: policy('prohibited', 'Indiana MyCase Terms of Use expressly prohibit spiders/robots and automated content collection; bulk records use a separate application.', 10_000, 0),
  casenet_mo: policy('prohibited', 'Missouri Supreme Court Operating Rule 2.02(c) expressly prohibits automated repetitive scraping/data collection.', 10_000, 0),
  pa_ujs: policy('pending_review', 'Exact endpoint terms, commercial/bulk authorization, and request quotas not verified.', 10_000, 250),
  md_casesearch: policy('pending_review', 'Exact endpoint terms, commercial/bulk authorization, and request quotas not verified.', 10_000, 250),
  ny_websurrogate: policy('pending_review', 'Exact endpoint terms, commercial/bulk authorization, and request quotas not verified.', 10_000, 250),
  tyler_odyssey: policy('pending_review', 'County-specific deployment and terms vary; written authorization and quotas required per county host.', 15_000, 100),
  pioneer_benchmark: policy('pending_review', 'County-specific deployment and terms vary; written authorization and quotas required per county host.', 15_000, 100),
  catalis_civitek: policy('pending_review', 'County-specific deployment and terms vary; written authorization and quotas required per county host.', 15_000, 100),
  equivant_courtview: policy('pending_review', 'County-specific deployment and terms vary; written authorization and quotas required per county host.', 15_000, 100),
  public_notice_aggregator: policy('pending_review', 'Per-publisher robots.txt, terms, syndication rights, and reuse terms must be verified individually.', 10_000, 250),
  county_register_tax_roll: policy('pending_review', 'County assessor/GIS open-data license and service-specific usage limits must be verified per endpoint.', 10_000, 250),
  generic_clerk_scraper: policy('pending_review', 'No generic automated access is authorized without endpoint-specific review.', 15_000, 50),
} satisfies Record<string, SourcePolicy>;

export type CourtSourceId = keyof typeof COURT_SOURCE_POLICIES;

export interface SourceAuthorizationEvidence {
  approved: boolean;
  robotsAllowed: boolean;
  termsReviewedAt?: string;
  authorizationReference?: string;
  agreementVerified?: boolean;
}

export function canAutomateSource(
  source: CourtSourceId,
  evidence: SourceAuthorizationEvidence
): { allowed: boolean; reason: string } {
  const p = COURT_SOURCE_POLICIES[source];
  if (p.authorization === 'prohibited') return { allowed: false, reason: p.evidence };
  if (p.authorization === 'agreement_required' && !evidence.agreementVerified) return { allowed: false, reason: 'A current signed bulk-data agreement and approved credentials are required.' };
  if (p.authorization === 'pending_review') return { allowed: false, reason: 'Endpoint-specific terms and automation permission remain unreviewed.' };
  if (!evidence.approved) return { allowed: false, reason: 'Endpoint-specific written authorization has not been verified.' };
  if (!evidence.termsReviewedAt || !evidence.authorizationReference) return { allowed: false, reason: 'Authorization evidence and review date are required.' };
  if (!evidence.robotsAllowed) return { allowed: false, reason: 'robots.txt does not permit this automated request.' };
  return { allowed: true, reason: 'Endpoint-specific authorization and robots policy verified.' };
}

export function parseRetryAfter(value: string | null, nowMs = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const dateMs = Date.parse(value);
  return Number.isFinite(dateMs) ? Math.max(0, dateMs - nowMs) : null;
}

export type SourceResponseDisposition = 'continue' | 'backoff' | 'pause_source';

export function classifySourceResponse(status: number, body = ''): SourceResponseDisposition {
  const text = body.toLowerCase();
  if (
    status === 401 || status === 403 || status === 429 || status === 503 ||
    text.includes('captcha') || text.includes('access denied') ||
    text.includes('cloudflare') || text.includes('verify you are human') ||
    text.includes('unusual traffic')
  ) return 'pause_source';
  if (status >= 500 || status === 408) return 'backoff';
  return status >= 200 && status < 300 ? 'continue' : 'backoff';
}

export function computeConservativeDelayMs(
  source: CourtSourceId,
  consecutiveFailures = 0,
  retryAfterMs: number | null = null,
  jitterFraction = 0
): number {
  const p = COURT_SOURCE_POLICIES[source];
  const jitter = Math.max(0, Math.min(1, jitterFraction));
  const exponent = Math.max(0, Math.min(6, Math.floor(consecutiveFailures)));
  const exponential = p.minimumIntervalMs * (2 ** exponent);
  return Math.max(
    p.minimumIntervalMs,
    retryAfterMs ?? 0,
    Math.round(exponential + p.minimumIntervalMs * 0.1 * jitter)
  );
}
