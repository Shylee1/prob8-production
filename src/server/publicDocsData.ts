/**
 * Shared zero-fabrication public documentation, competitive comparison, affiliate
 * specification, FAQ, and AI/search knowledge corpus powering /, /features,
 * /pricing, /affiliates, /docs, /docs/:slug, /llms.txt, /llms-full.txt, and
 * Schema.org JSON-LD graphs.
 *
 * Every numeric claim matches live codebase constants:
 * - src/utils/courthouseSync.ts (TOTAL_US_COUNTIES = 3143, 11 AM & 4 PM ET/CT/MT/PT)
 * - src/utils/billingLedgerEngine.ts ($0 Free / 10 dossiers, $199 <= 1000 -> $299, 10 mo annual)
 * - src/utils/paymentAdapter.ts (25%-40% M1-12 -> 0% M13+, $5,000/250 bonus, 60-day cookie, $50 min payout)
 * - src/server/affiliateAuth.ts ($600 IRS 1099-NEC threshold, W-9 / W-8BEN)
 */

export type PublicDocCategory =
  | 'Getting Started'
  | 'Data & Sync'
  | 'Underwriting & Strategy'
  | 'Architecture & Storage'
  | 'Compliance & Legal'
  | 'Field & Spatial AR'
  | 'Billing & Governance'
  | 'Partner Program'
  | 'Security & Architecture'
  | 'AI & Search Reference';

export interface PublicDocSection {
  id: string;
  heading: string;
  body: string;
  bullets?: string[];
  codeExample?: string;
}

export interface PublicDocArticle {
  slug: string;
  category: PublicDocCategory;
  title: string;
  shortTitle: string;
  summary: string;
  readMinutes: number;
  updatedDate: string;
  relatedSlugs: string[];
  sections: PublicDocSection[];
}

export interface CompetitorGapRow {
  capability: string;
  category: 'Core Coverage' | 'Subscriber-Requested Gap';
  prob8: string;
  legacyTop10: string;
  whyItMatters: string;
}

export interface PublicFaqItem {
  question: string;
  answer: string;
}

export interface AffiliateTierSpec {
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  activePaidRange: string;
  minActive: number;
  maxActive: number | null;
  ratePct: number;
  milestoneBonusUsd: number;
  lifecycleNote: string;
}

export const PUBLIC_LAST_UPDATED = '2026-12-26';

export const AFFILIATE_PROGRAM_FACTS = {
  cookieDays: 60,
  minPayoutUsd: 50,
  recurringCapMonths: 12,
  irs1099ThresholdUsd: 600,
  repeatableBonusAmountUsd: 5000,
  repeatableBonusAccountStep: 250,
  repeatableBonusMinCycles: 3,
  earlyAdopterProUsd: 199,
  standardProUsd: 299,
  earlyAdopterCap: 1000,
  payoutRails: ['PayPal Payouts', 'Hyperwallet', 'ACH Bank Transfer'] as const,
} as const;

export const AFFILIATE_TIER_SPECS: AffiliateTierSpec[] = [
  {
    tier: 'Bronze',
    activePaidRange: '0–24 active paid',
    minActive: 0,
    maxActive: 24,
    ratePct: 25,
    milestoneBonusUsd: 0,
    lifecycleNote: 'Months 1–12 active billing cycles',
  },
  {
    tier: 'Silver',
    activePaidRange: '25–74 active paid',
    minActive: 25,
    maxActive: 74,
    ratePct: 30,
    milestoneBonusUsd: 250,
    lifecycleNote: 'Unlocks $250 one-time tier bonus at 25 active',
  },
  {
    tier: 'Gold',
    activePaidRange: '75–199 active paid',
    minActive: 75,
    maxActive: 199,
    ratePct: 35,
    milestoneBonusUsd: 500,
    lifecycleNote: 'Unlocks $500 one-time tier bonus at 75 active',
  },
  {
    tier: 'Platinum',
    activePaidRange: '200+ active paid',
    minActive: 200,
    maxActive: null,
    ratePct: 40,
    milestoneBonusUsd: 1000,
    lifecycleNote: 'Unlocks $1,000 one-time tier bonus at 200 active',
  },
];

export const AFFILIATE_PAIN_POINTS: Array<{
  num: string;
  pain: string;
  solution: string;
  technicalProof: string;
}> = [
  {
    num: '01',
    pain: 'Lost sales when browsers clear cookies or buyers switch devices',
    solution: 'Permanent account-bound attribution paired with a 60-day referral cookie',
    technicalProof:
      'When a prospect arrives via ?ref=CODE and registers, their referral code and internal affiliate ID are written permanently to their subscriber profile record in the database—not left solely in browser storage.',
  },
  {
    num: '02',
    pain: 'Dropped credit when processors rotate or subscribers upgrade later',
    solution: 'Processor-agnostic commission ledger decoupled from any single gateway',
    technicalProof:
      'Prob8 stores billing commissions inside its own ledger keyed by internal affiliate ID across PayPal Complete Payments (PPCP), Braintree, Stripe Legacy, and PayPal Legacy webhooks.',
  },
  {
    num: '03',
    pain: 'Duplicate counts, silent clawbacks, or opaque payout math',
    solution: 'Idempotent webhook locks and an explicit four-state commission machine',
    technicalProof:
      'Every payment webhook is deduplicated by UNIQUE (payment_provider, transaction_id) before crediting commissions. Entries follow a strict auditable lifecycle: pending → approved → paid → reversed.',
  },
  {
    num: '04',
    pain: 'Portal collisions for affiliates who also use the investor product',
    solution: 'Fully isolated affiliate session cookie and standalone workspace',
    technicalProof:
      'The partner dashboard authenticates exclusively via prob8_affiliate_session. Signing into an investor account never hijacks your affiliate portal, reporting, or referral link management.',
  },
  {
    num: '05',
    pain: 'Sudden payout freezes caused by missing tax forms',
    solution: 'Upfront W-9 / W-8BEN e-signature with live $600 1099-NEC tracking',
    technicalProof:
      'Partners track annual paid plus pending earnings against the $600 IRS 1099-NEC threshold in real time, with clear hold alerts before any payout batch stalls.',
  },
  {
    num: '06',
    pain: 'Unsustainable programs that cut rates abruptly mid-year',
    solution: 'Margin-safe 12-month recurring cap (0% at Month 13+)',
    technicalProof:
      'Capping individual subscription payouts at 12 active billing cycles protects long-term software margins so active partner commissions (25%–40%) and repeatable $5,000 milestones remain funded.',
  },
];

export const AFFILIATE_FAQ_ITEMS: PublicFaqItem[] = [
  {
    question: 'How much can a Prob8 affiliate earn per referred Pro subscriber?',
    answer:
      'Active paid Pro referrals earn tiered recurring commissions for billing cycles 1 through 12, then decay cleanly to 0% at Month 13+. Rates are Bronze (0–24 active) 25%, Silver (25–74) 30% plus a $250 milestone, Gold (75–199) 35% plus $500, and Platinum (200+) 40% plus $1,000. On the $199/mo Early Adopter rate, that is $49.75 to $79.60 per subscriber per month for up to 12 months ($597 to $955.20 per retained year). On the $299/mo Standard rate, that is $74.75 to $119.60 per month.',
  },
  {
    question: 'How does the repeatable $5,000 milestone bonus work?',
    answer:
      'Every time an affiliate reaches another 250 net-retained paid conversions (250, 500, 750, 1,000, and so on) where each referred account has cleared at least 3 paid billing cycles and NET-30 maturation verification, Prob8 awards a repeatable $5,000 bonus.',
  },
  {
    question: 'How long does referral attribution last and how is credit protected?',
    answer:
      'Referral links use the format https://prob8.app/?ref=CODE with a 60-day first/last-touch referral cookie. Once a visitor creates a Prob8 account, their referral code and internal affiliate ID are bound to their user profile in the database so later Pro upgrades, renewals, and processor migrations remain tied to you.',
  },
  {
    question: 'What is the minimum payout, payout schedule, and payment method?',
    answer:
      'Commissions mature on a NET-30 verification schedule before entering payout batches. Once your payable balance reaches the $50.00 minimum, payouts release via PayPal Payouts, Hyperwallet, or ACH Bank Transfer. Refunded, self-referred, or fraudulent transactions are excluded or reversed.',
  },
  {
    question: 'Do affiliates earn commissions on VIP Lifetime accounts or Free Tier signups?',
    answer:
      'No. Free Tier accounts ($0/mo) and admin-granted VIP Lifetime comps ($0 comp; zero public Lifetime sales or promo codes exist) generate $0 commission. Commissions apply strictly to verified paid Pro subscriptions during Months 1–12.',
  },
];

export const PUBLIC_COMPETITOR_LIST = [
  'PropStream',
  'BatchLeads',
  'All The Leads',
  'DealMachine',
  'ForeclosureRadar',
  'REIPro',
  'FreedomSoft',
  'Podio',
  'Privy',
  'Mashvisor',
] as const;

export const COMPETITOR_GAP_MATRIX: CompetitorGapRow[] = [
  {
    capability: 'Nationwide 3,143-county probate filings (50 states + DC)',
    category: 'Core Coverage',
    prob8: 'Included across all 51 jurisdictions',
    legacyTop10: 'Fragmented county add-ons or single-state focus',
    whyItMatters: 'Eliminates stacking separate regional probate lists and manual county scraping.',
  },
  {
    capability: 'Multi-strategy underwriting (Flip, BRRRR, Wholesale, Hold, MHP)',
    category: 'Core Coverage',
    prob8: 'Server-verified authenticated underwriting service',
    legacyTop10: 'Basic ARV only or separate spreadsheet tools',
    whyItMatters: 'Compare MAO 70% rule, net spread, DSCR, cap rate, and rehab buckets on one screen.',
  },
  {
    capability: 'Pipeline CRM, Buy-Boxes, People links & Field Route planning',
    category: 'Core Coverage',
    prob8: 'Unified relational workspace with offline caching',
    legacyTop10: 'Requires Zapier glue between 3 to 4 SaaS tools',
    whyItMatters: 'Every executor, court minute, property change, and follow-up stays linked.',
  },
  {
    capability: 'Zero per-click skip-trace & export credit traps',
    category: 'Subscriber-Requested Gap',
    prob8: 'Unlimited Pro access backed by shared Vault caching',
    legacyTop10: 'Metered credits ($0.12–$0.35/hit) & monthly export caps',
    whyItMatters: 'Repeatedly requested in investor reviews frustrated by surprise overage bills.',
  },
  {
    capability: 'Twice-daily M–F staggered courthouse syncs (11 AM & 4 PM ET/CT/MT/PT)',
    category: 'Subscriber-Requested Gap',
    prob8: '8 timezone-aligned weekday sync windows with SHA-256 delta',
    legacyTop10: 'Monthly CSV dumps often 14–45 days stale',
    whyItMatters: 'Reach personal representatives before saturated monthly mailing lists arrive.',
  },
  {
    capability: 'Condition-stratified ARV comps (Renovated vs. As-Is)',
    category: 'Subscriber-Requested Gap',
    prob8: 'Separates turnkey remodels vs. distressed cash sales',
    legacyTop10: 'Blends distressed cash sales with retail remodels',
    whyItMatters: 'Prevents mispricing rehab deals when estate properties trade below market.',
  },
  {
    capability: 'Executor & attorney substitution alert + Days-to-Letters metric',
    category: 'Subscriber-Requested Gap',
    prob8: 'Automated docket delta detection and push alert',
    legacyTop10: 'Not tracked after initial petition import',
    whyItMatters: 'Highlights stalled estates changing representation—high-intent acquisition windows.',
  },
  {
    capability: '1-click self-serve cancel, downgrade, or pause (14–90 days)',
    category: 'Subscriber-Requested Gap',
    prob8: 'Instant in-app billing lifecycle control',
    legacyTop10: 'Retention phone calls and locked annual contracts',
    whyItMatters: 'Directly resolves the #1 billing complaint across real estate SaaS reviews.',
  },
  {
    capability: '51-jurisdiction TCPA, mini-TCPA, litigator scrub & wholesale clauses',
    category: 'Subscriber-Requested Gap',
    prob8: 'Strictest caller/recipient state intersection',
    legacyTop10: 'Generic disclaimers with no state-level curfews',
    whyItMatters: 'Automatically applies FL/OK caps, PA Sunday bans, and rescission clauses.',
  },
  {
    capability: 'Read-only JV partner share links & Spatial AR field HUD',
    category: 'Subscriber-Requested Gap',
    prob8: 'Single-deal link (/shared/deal/:token) + WebXR/3D radar',
    legacyTop10: 'Screenshots, PDFs, or separate field apps',
    whyItMatters: 'Present clean underwriting to capital partners and inspect parcels hands-free.',
  },
];

export const PUBLIC_DOCS_ARTICLES: PublicDocArticle[] = [
  {
    slug: 'getting-started',
    category: 'Getting Started',
    title: 'Quick Start: Workspace Onboarding & Home State Setup',
    shortTitle: 'Getting Started',
    summary:
      'Step-by-step instructions to create a Prob8 workspace, declare your US Home State, start with 10 free dossiers per county, and install the PWA client.',
    readMinutes: 4,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['courthouse-sync', 'billing-and-pricing-engine', 'state-compliance'],
    sections: [
      {
        id: 'create-account',
        heading: 'Creating your account and declaring your Home State',
        body: 'Select Create Account from the header or any primary CTA to open the unlisted onboarding screen. Enter your name, email address, a strong password, and your primary 2-letter US Home State. Prob8 immediately localizes map framing, Buy-Box defaults, and statutory compliance notices to that jurisdiction.',
      },
      {
        id: 'free-vs-pro',
        heading: 'Free tier vs. Pro Early Adopter',
        body: 'Every workspace starts on the $0 Free tier with up to 10 unlocked probate dossiers per county nationwide and zero expiring trial countdown. Upgrade to Pro ($199/mo Early Adopter while active paid subscribers remain below 1,000, flipping automatically to $299/mo at 1,000 paid subscribers) when you need unlimited county access and full CRM workflows.',
      },
      {
        id: 'install-client',
        heading: 'Browser and installable PWA access',
        body: 'Prob8 runs directly in modern desktop and mobile browsers and ships as an installable Progressive Web App (PWA) for macOS, Windows, iOS, and Android. Capacitor Android packaging (com.prob8.app) is configured alongside /.well-known/assetlinks.json for verified app links.',
      },
    ],
  },
  {
    slug: 'courthouse-sync',
    category: 'Data & Sync',
    title: 'Courthouse Sync Schedule & SHA-256 Delta Detection',
    shortTitle: 'Courthouse Sync',
    summary:
      'How Prob8 synchronizes 3,143 US counties Monday through Friday at 11:00 AM and 4:00 PM across ET, CT, MT, and PT using hash-based delta refresh.',
    readMinutes: 5,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['five-vault-second-brain', 'document-extraction-triage', 'underwriting-math'],
    sections: [
      {
        id: 'weekday-slots',
        heading: 'Eight staggered weekday sync slots',
        body: 'Instead of serving month-old CSV lists, Prob8 operates a weekday-only schedule aligned to local courthouse hours across four US timezone bands.',
        bullets: [
          '11:00 AM ET / 4:00 PM ET — Eastern jurisdictions',
          '11:00 AM CT / 4:00 PM CT — Central corridor states',
          '11:00 AM MT / 4:00 PM MT — Mountain region counties',
          '11:00 AM PT / 4:00 PM PT — Pacific & Western jurisdictions',
        ],
      },
      {
        id: 'sha256-delta',
        heading: 'SHA-256 fingerprinting and lifecycle tracking',
        body: 'Every property filing, court minute stream, and docket PDF list is hashed with SHA-256 before ingestion. Completely unchanged records are skipped. Only changed records trigger updates: new filings, added court minutes, newly uploaded PDFs, valuation changes, executor or attorney substitutions, closed/sold properties (marked NO LONGER AVAILABLE and purged from Discover while preserved in Pipeline), and reopened estates.',
      },
      {
        id: 'dormant-auto-wake',
        heading: 'Dormant compute guard',
        body: 'The courthouse synchronization engine keeps compute dormant when zero paid subscriptions are active and automatically wakes the scheduled sync loop once active paid subscriber count reaches 1 or higher.',
      },
    ],
  },
  {
    slug: 'underwriting-math',
    category: 'Underwriting & Strategy',
    title: 'Multi-Strategy Underwriting Formulas (BFF Engine)',
    shortTitle: 'Underwriting Math',
    summary:
      'Exact server-side formulas powering Prob8’s Fix & Flip, Wholesale, BRRRR, Rental Hold, and Mobile Home Park analyzer in Prob8’s authenticated underwriting service.',
    readMinutes: 6,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['security-architecture', 'courthouse-sync', 'spatial-ar-guide'],
    sections: [
      {
        id: 'mao-formulas',
        heading: 'Fix & Flip and Wholesale MAO rules',
        body: 'All underwriting math executes strictly inside the authenticated backend route (authenticated backend service). Rehab costs sum six itemized buckets: roof and exterior, kitchen and baths, flooring and paint, HVAC/plumbing/electrical, foundation and permits, and contingency.',
        codeExample:
          'mao70Rule    = max(0, round(arv * 0.70 - totalRehab - wholesaleOrClosingBuffer))\nwholesaleMao = max(0, round(arv * 0.70 - totalRehab - assignmentFeeTarget))\nspreadToArv  = max(0, round(arv - effectivePurchasePrice - totalRehab))',
      },
      {
        id: 'brrrr-and-rental',
        heading: 'BRRRR, DSCR, Cap Rate & Cash-on-Cash',
        body: 'Annual Net Operating Income (NOI) equals annualized gross income minus vacancy, management, taxes, insurance, and capex/maintenance reserves. Debt Service Coverage Ratio (DSCR) divides annual NOI by annual principal-and-interest mortgage payments. Cap Rate divides NOI by total all-in cost, and BRRRR refinance proceeds multiply ARV by target refinance LTV.',
      },
      {
        id: 'trailer-park-support',
        heading: 'Mobile Home Park (MHP) inputs',
        body: 'When evaluating trailer park assets, the underwriting calculator accepts padCount, lotRentPerPad, parkOwnedHomesCount, parkOwnedHomeRent, and utilityExpenseRatioPct to model blended lot and home rental cash flow.',
      },
    ],
  },
  {
    slug: 'five-vault-second-brain',
    category: 'Architecture & Storage',
    title: 'Five-Vault Programmatic Second Brain Architecture',
    shortTitle: 'Five-Vault Brain',
    summary:
      'How Prob8 organizes properties, investor CRM records, affiliate partner graphs, audit/compliance logs, and geospatial tiles into five isolated vaults.',
    readMinutes: 5,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['document-extraction-triage', 'courthouse-sync', 'security-architecture'],
    sections: [
      {
        id: 'vault-separation',
        heading: 'Domain-isolated knowledge vaults',
        body: 'Rather than flattening unrelated entities into one noisy table, Prob8 separates data into five cleanly scoped vaults accessible through internal search and graph tooling.',
        bullets: [
          'Vault 1 — Probate Properties (root node per parcel + 7 structured child branches)',
          'Vault 2 — Investor Users & CRM (accounts, pipeline relationships, outreach history)',
          'Vault 3 — Affiliate Partners (attribution graph, referral links, verification signals)',
          'Vault 4 — Admin, Audit & Compliance (immutable audit trails, statutory rules, incidents)',
          'Vault 5 — Maps & Geospatial Tiles (self-hosted vector tiles and spatial gazetteer nodes)',
        ],
      },
      {
        id: 'vault-lint',
        heading: 'Autonomous vault_lint integrity checking',
        body: 'An automated programmatic custodian converts raw HTML fragments into clean Markdown, maintains cross-reference links, and runs vault_lint checks to detect missing fields or broken links without paid AI inference costs.',
      },
    ],
  },
  {
    slug: 'document-extraction-triage',
    category: 'Data & Sync',
    title: 'Two-Stage Deterministic PDF Parsing & Manual Triage',
    shortTitle: 'PDF Extraction',
    summary:
      'How Prob8 extracts addresses, APNs, case numbers, decedents, and executors from court PDFs deterministically before queuing edge cases for review.',
    readMinutes: 4,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['courthouse-sync', 'five-vault-second-brain', 'security-architecture'],
    sections: [
      {
        id: 'stage-pipeline',
        heading: 'Deterministic Stage 1 and Stage 2 extraction',
        body: 'Digital court filings pass through Stage 1 regex, table, and anchor extraction to capture street addresses, assessor parcel numbers (APNs), decedent names, executors, attorneys, valuations, and clerk minutes. If a filing is scanned or irregularly formatted, Stage 2 applies OCR noise recovery paired with assessor GIS hints.',
      },
      {
        id: 'stage-three-triage',
        heading: 'Stage 3 manual triage queue',
        body: 'Documents that cannot be reliably parsed by either automated stage are never silently guessed. They route into the admin manual triage queue keyed by SHA-256 fingerprint for side-by-side inspection and resolution.',
      },
    ],
  },
  {
    slug: 'state-compliance',
    category: 'Compliance & Legal',
    title: '51-Jurisdiction Compliance & Outreach Guardrails',
    shortTitle: '51-State Compliance',
    summary:
      'All 50 US states plus Washington, D.C. privacy statutes, calling curfews, TCPA litigator scrubbing, bereavement buffers, and wholesaling disclosures.',
    readMinutes: 7,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['getting-started', 'security-architecture', 'partner-program'],
    sections: [
      {
        id: 'strictest-intersection',
        heading: 'Strictest caller vs. recipient state intersection',
        body: 'Outreach compliance checks evaluate both the investor’s declared Home State and the property’s state, enforcing whichever statutory curfew (8:00 AM–8:00 PM or 8:00 AM–9:00 PM local time), daily call cap (such as FL CS/HB 761), Sunday calling restriction (such as PA), or wholesaling disclosure requirement is stricter.',
      },
      {
        id: 'litigator-and-bereavement',
        heading: 'TCPA litigator scrub, suppression & bereavement buffer',
        body: 'Prob8 includes known TCPA litigator number checks, global opt-out/STOP suppression, a 14-day bereavement cooling-off guideline following estate filing, and state-specific closing reminders (such as attorney review windows or probate court confirmation requirements).',
      },
      {
        id: 'dsar-rights',
        heading: 'Privacy statutes and self-serve DSAR endpoints',
        body: 'Covered state frameworks include CCPA/CPRA (CA), TDPSA (TX), CPA (CO), CTDPA (CT), VCDPA (VA), UCPA (UT), OCPA (OR), MTCDPA (MT), FDBR (FL), NJDPA (NJ), NY SHIELD, and biometric laws (IL BIPA, TX CUBI, WA H.B. 1493). Users can trigger data exports (/api/compliance/dsar/export) and privacy requests (/api/compliance/dsar) directly.',
      },
    ],
  },
  {
    slug: 'spatial-ar-guide',
    category: 'Field & Spatial AR',
    title: 'Spatial AR HUD & WebXR Field Setup Guide',
    shortTitle: 'Spatial AR HUD',
    summary:
      'How to launch WebXR immersive-ar on supported headsets/phones or use the Three.js 3D Spatial Radar fallback during field route inspections.',
    readMinutes: 4,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['getting-started', 'underwriting-math', 'state-compliance'],
    sections: [
      {
        id: 'webxr-permissions',
        heading: 'WebXR device support and sensor permissions',
        body: 'Prob8 declares explicit Permissions-Policy headers covering camera, microphone, geolocation, gyroscope, magnetometer, accelerometer, and xr-spatial-tracking for compatible WebXR headsets and ARCore/ARKit mobile browsers.',
      },
      {
        id: 'threejs-radar',
        heading: 'Three.js 3D Spatial Radar fallback',
        body: 'On standard desktop browsers without a headset, Field Route launches an interactive Three.js 3D radar that calculates Haversine distance and compass bearing to nearby indexed probate parcels. Each selected parcel shows AVM, equity, probate case ID, localized TCPA/privacy notices, voice/text note capture, and one-tap Save to Pipeline.',
      },
    ],
  },
  {
    slug: 'billing-and-pricing-engine',
    category: 'Billing & Governance',
    title: 'Autonomous Pricing, Zero-Custody Billing & Dunning Lifecycle',
    shortTitle: 'Billing & Pricing',
    summary:
      'Exact rules governing Free Tier, $199 Early Adopter grandfathering, the 1,000-subscriber shift to $299, annual discounts, Refer 3 credits, and zero card custody.',
    readMinutes: 5,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['partner-program', 'getting-started', 'security-architecture'],
    sections: [
      {
        id: 'autonomous-cap',
        heading: 'Autonomous 1,000-subscriber price transition',
        body: 'Public pricing is served live by GET /api/public/pricing. The Free tier stays $0/mo (10 dossiers/county). Pro bills $199/mo for the first 1,000 active paid subscribers and flips automatically to $299/mo once active paid count reaches 1,000. Active subscribers retain their locked_plan_price while subscribed; cancelling and returning later bills at the prevailing public rate. Annual billing charges 10 months (2 months free).',
      },
      {
        id: 'zero-custody-gateways',
        heading: 'Zero card custody & multi-processor adapters',
        body: 'Prob8 explicitly rejects payloads containing raw card numbers, CVVs, or bank account/routing numbers (hasRawCardOrBankData). Primary billing uses hosted PayPal Complete Payments (PPCP: 2.89% + $0.29 advanced card, 3.49% + $0.49 wallet), alongside pluggable legacy webhook adapters (braintree, stripe_legacy, paypal_legacy) for isolated acquisition cohorts.',
      },
      {
        id: 'refer-3-and-dunning',
        heading: 'Refer 3 free month credits, pause & 14-day dunning',
        body: 'Every 3 paid referrals grant 1 banked Free Month credit redeemed manually inside billing settings for the next monthly cycle. Active Pro subscribers can self-cancel, downgrade, or pause for 14–90 days (preserving locked pricing while paused). Declined renewals follow an automated retry schedule on days 1, 3, 7, and 14 before transitioning cleanly to the Free tier.',
      },
    ],
  },
  {
    slug: 'partner-program',
    category: 'Partner Program',
    title: 'Affiliate Partner Program Terms, Attribution & Payouts',
    shortTitle: 'Affiliate Program',
    summary:
      'Complete verified specification for Prob8’s isolated affiliate portal: 25%–40% tiered recurring commissions (Months 1–12), 60-day cookie, $50 min payout, and $600 1099-NEC rules.',
    readMinutes: 5,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['billing-and-pricing-engine', 'state-compliance', 'security-architecture'],
    sections: [
      {
        id: 'commission-tiers',
        heading: 'Tiered recurring commissions (Months 1–12, then 0%)',
        body: 'Active paid Pro referrals earn recurring monthly commissions for billing cycles 1 through 12, then decay cleanly to 0% at Month 13+:',
        bullets: [
          'Bronze (0–24 active paid): 25% recurring',
          'Silver (25–74 active paid): 30% recurring + $250 tier milestone',
          'Gold (75–199 active paid): 35% recurring + $500 tier milestone',
          'Platinum (200+ active paid): 40% recurring + $1,000 tier milestone',
          'Repeatable 250-Account Bonus: $5,000 every 250 net-retained paid accounts clearing >= 3 billing cycles and NET-30 review',
        ],
      },
      {
        id: 'attribution-mechanics',
        heading: '60-day cookie + permanent account-bound attribution',
        body: 'Links use https://prob8.app/?ref=CODE with a 60-day first/last-touch referral cookie. Once a visitor registers, their referral code and internal affiliate ID are written permanently to their subscriber profile. Commissions deduplicate via UNIQUE (payment_provider, transaction_id) and transition strictly through pending → approved → paid → reversed.',
      },
      {
        id: 'payouts-and-taxes',
        heading: 'Payout thresholds, isolated auth & tax forms',
        body: 'Minimum payable balance is $50.00 released on NET-30 maturation schedules via PayPal Payouts, Hyperwallet, or ACH Bank Transfer. Partner login uses an isolated prob8_affiliate_session cookie separate from investor accounts. Domestic partners submit an electronic W-9 with automatic $600 IRS 1099-NEC threshold tracking; international partners submit W-8BEN. FTC 16 CFR Part 255 disclosure attestation is mandatory.',
      },
    ],
  },
  {
    slug: 'security-architecture',
    category: 'Security & Architecture',
    title: 'Security Model, Self-Hosted Core & BFF Source Protection',
    shortTitle: 'Security Model',
    summary:
      'Dual-surface isolation separating public HTML from private app bundles, scrypt password hashing, TOTP 2FA, offline assets, and immutable audit logs.',
    readMinutes: 5,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['underwriting-math', 'five-vault-second-brain', 'mcp-openapi-reference'],
    sections: [
      {
        id: 'dual-surface',
        heading: 'Decoupled public website vs. private workspace delivery',
        body: 'Public marketing and documentation routes serve pure server-rendered HTML containing zero private application bundles, underwriting source code, or admin UI code. Private workspace, partner portal, and internal operations bundles enforce session verification, Cache-Control: no-store, private, and X-Robots-Tag: noindex, nofollow.',
      },
      {
        id: 'auth-and-crypto',
        heading: 'Session rotation, scrypt hashing & TOTP 2FA',
        body: 'User and affiliate passwords use per-user salted scrypt hashes. Sessions rely on signed HttpOnly cookies with rotating refresh tokens, optional TOTP 2FA with single-use hashed recovery codes, tiered rate limiters, deep input sanitization, and strict Content-Security-Policy headers.',
      },
      {
        id: 'self-hosted-core',
        heading: 'Zero-external-API self-hosted primitives',
        body: 'Prob8 self-hosts Plus Jakarta Sans, DM Sans, and JetBrains Mono .woff2 webfonts, an offline US Census ZCTA and 3,143-county spatial gazetteer (/api/geocode, /api/geo/zip/:zip), internal SVG map tiles (/api/maps/tile/:mode/:z/:x/:y), pdf-lib USPS mail-merge PDFs, SHA-256 e-sign records, and offline SVG QR codes.',
      },
    ],
  },
  {
    slug: 'mcp-openapi-reference',
    category: 'AI & Search Reference',
    title: 'Search Indexing, Google AI Features, OpenAPI 3.1 & MCP Bridge',
    shortTitle: 'AI, Search & MCP',
    summary:
      'Authoritative technical reference covering Google Search Central standards, BreadcrumbList & Schema.org markup, /llms.txt, OpenAPI 3.1, and /api/mcp.',
    readMinutes: 6,
    updatedDate: PUBLIC_LAST_UPDATED,
    relatedSlugs: ['security-architecture', 'underwriting-math', 'getting-started'],
    sections: [
      {
        id: 'google-search-central',
        heading: 'Google Search Central & Generative AI Search alignment',
        body: 'Per official Google Search Central documentation, generative AI features such as AI Overviews and AI Mode rely on core Search crawling, quality systems, and factual page clarity—there is no special AI-only Schema.org tag required. Prob8 uses clean semantic HTML5 landmarks, server-rendered prose, explicit entity definitions, hierarchical BreadcrumbList navigation, Organization, SoftwareApplication, FAQPage, HowTo, and TechArticle JSON-LD graphs, and dynamic sitemap.xml / robots.txt rules.',
      },
      {
        id: 'llms-txt-role',
        heading: 'Role of /llms.txt and /llms-full.txt',
        body: 'Google Search documentation notes that Google Search does not use llms.txt for ranking or AI Overviews. Prob8 publishes /llms.txt and /llms-full.txt strictly as a clean Markdown convenience index for AI coding assistants, MCP clients, and third-party answer engines—keeping private app and onboarding routes strictly excluded.',
      },
      {
        id: 'mcp-and-openapi',
        heading: 'OpenAPI 3.1 and authenticated MCP tool execution',
        body: 'Public API schema discovery is served at /api/openapi.json. Authenticated integrations and scoped admin workflows can discover tools at /.well-known/mcp.json and invoke JSON-RPC tool calls at /api/mcp (get_public_pricing, list_counties_summary, search_probate_properties, underwrite_deal, and RBAC-gated get_admin_status). Every MCP execution writes to the immutable audit log.',
        codeExample:
          'GET  /api/openapi.json          # Public OpenAPI 3.1 specification\nGET  /api/public/pricing        # Live Free/Pro & Early Adopter counter\nGET  /.well-known/mcp.json      # MCP manifest (no-store, noindex)\nPOST /api/mcp                   # Authenticated scoped tool invocation',
      },
    ],
  },
];

export const PUBLIC_FAQ_ITEMS: PublicFaqItem[] = [
  {
    question: 'How many US counties does Prob8 cover?',
    answer:
      'Prob8 covers all 3,143 US counties and jurisdictions across all 50 states and Washington, D.C., with weekday courthouse synchronization at 11:00 AM and 4:00 PM across ET, CT, MT, and PT timezones (8 staggered updates daily).',
  },
  {
    question: 'How does Prob8 pricing work before and after 1,000 paid subscribers?',
    answer:
      'Every workspace starts on the $0 Free tier with up to 10 unlocked probate dossiers per county nationwide and zero expiring trial timer. The first 1,000 active paid Pro subscribers lock $199/mo while subscribed; once active paid subscribers reach 1,000, the public rate switches automatically to $299/mo. Annual billing charges 10 months (2 months free).',
  },
  {
    question: 'Does Prob8 charge per-click credits for skip tracing or exports?',
    answer:
      'No. Pro eliminates per-click credit traps and uses shared Vault caching so repeated property lookups do not drain monthly credits.',
  },
  {
    question: 'How does Prob8 differ from PropStream, BatchLeads, or All The Leads?',
    answer:
      'Prob8 combines 8x daily staggered courthouse syncs with SHA-256 delta detection, condition-stratified Renovated vs. As-Is ARV, executor/attorney substitution alerts, 51-state TCPA and wholesaling guardrails, read-only JV partner share links, a Spatial AR HUD, and 1-click self-serve cancel/pause inside one workspace.',
  },
  {
    question: 'Is Prob8 legal advice or a guaranteed property appraisal?',
    answer:
      'No. Prob8 is a real estate research and workflow software tool provided as-is. Investors remain 100% responsible for independent due diligence, title review, condition inspection, and statutory outreach compliance.',
  },
];

export const STATE_STATUTORY_PREVIEW: Array<{
  code: string;
  name: string;
  tz: string;
  probateType: string;
  creditorWindow: string;
  curfew: string;
  highlight: string;
}> = [
  { code: 'CA', name: 'California', tz: 'PT', probateType: 'IAEA / Court Confirmation', creditorWindow: '4 months', curfew: '8:00 AM–9:00 PM', highlight: 'CCPA/CPRA privacy opt-out & IAEA overbid checks' },
  { code: 'TX', name: 'Texas', tz: 'CT', probateType: 'Independent Administration', creditorWindow: '4 months', curfew: '8:00 AM–9:00 PM', highlight: 'TDPSA compliance & fast executor authority' },
  { code: 'FL', name: 'Florida', tz: 'ET', probateType: 'Summary / Formal Admin', creditorWindow: '3 months', curfew: '8:00 AM–8:00 PM', highlight: 'FTSA CS/HB 761 24-hour contact cap & FDBR' },
  { code: 'OH', name: 'Ohio', tz: 'ET', probateType: 'Full / Release from Admin', creditorWindow: '6 months', curfew: '8:00 AM–9:00 PM', highlight: 'High-volume county probate court dockets' },
  { code: 'NY', name: 'New York', tz: 'ET', probateType: 'Surrogate Court Supervised', creditorWindow: '7 months', curfew: '8:00 AM–9:00 PM', highlight: 'NY SHIELD data standards & WebSurrogate cadence' },
  { code: 'PA', name: 'Pennsylvania', tz: 'ET', probateType: 'Register of Wills / Orphans', creditorWindow: '12 months', curfew: '8:00 AM–9:00 PM', highlight: 'Sunday telemarketing ban enforced automatically' },
  { code: 'IL', name: 'Illinois', tz: 'CT', probateType: 'Independent / Supervised', creditorWindow: '6 months', curfew: '8:00 AM–9:00 PM', highlight: 'IDFPR wholesale limits & IL BIPA awareness' },
  { code: 'OK', name: 'Oklahoma', tz: 'CT', probateType: 'District Court Probate', creditorWindow: '2 months', curfew: '8:00 AM–8:00 PM', highlight: 'OTSA mini-TCPA cap & SB 1075 wholesale notice' },
  { code: 'GA', name: 'Georgia', tz: 'ET', probateType: 'Letters Testamentary', creditorWindow: '3 months', curfew: '8:00 AM–9:00 PM', highlight: 'Rapid non-judicial foreclosure overlap tracking' },
  { code: 'NC', name: 'North Carolina', tz: 'ET', probateType: 'Clerk of Superior Court', creditorWindow: '3 months', curfew: '8:00 AM–9:00 PM', highlight: 'NC § 93A-2 equitable-interest disclosure prompt' },
  { code: 'AZ', name: 'Arizona', tz: 'MT', probateType: 'Informal / Formal Probate', creditorWindow: '4 months', curfew: '8:00 AM–9:00 PM', highlight: 'Equitable-interest marketing notice included' },
  { code: 'NJ', name: 'New Jersey', tz: 'ET', probateType: 'Surrogate / Superior Court', creditorWindow: '9 months', curfew: '8:00 AM–9:00 PM', highlight: '3-day attorney review & NJDPA compliance' },
];
