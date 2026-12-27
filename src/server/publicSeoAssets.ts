import {
  AFFILIATE_FAQ_ITEMS,
  AFFILIATE_PROGRAM_FACTS,
  AFFILIATE_TIER_SPECS,
  COMPETITOR_GAP_MATRIX,
  PUBLIC_COMPETITOR_LIST,
  PUBLIC_DOCS_ARTICLES,
  PUBLIC_FAQ_ITEMS,
  PUBLIC_LAST_UPDATED,
} from './publicDocsData.ts';

export function buildRobotsTxt(origin: string): string {
  const base = origin.replace(/\/$/, '');
  return `# Prob8 Crawler Policy — Public Pages & AI Search Welcome; Private App Excluded
User-agent: *
Allow: /
Allow: /features
Allow: /pricing
Allow: /affiliates
Allow: /docs
Allow: /about
Allow: /contact
Allow: /legal
Allow: /llms.txt
Allow: /llms-full.txt
Allow: /sitemap.xml
Disallow: /workspace/
Disallow: /app/
Disallow: /login
Disallow: /affiliate/
Disallow: /partners/
Disallow: /internal-admin/
Disallow: /shared/
Disallow: /api/

User-agent: Googlebot
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

User-agent: Bingbot
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

User-agent: OAI-SearchBot
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

User-agent: ChatGPT-User
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

User-agent: ClaudeBot
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

User-agent: PerplexityBot
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

User-agent: Google-Extended
Allow: /
Disallow: /workspace/
Disallow: /app/
Disallow: /internal-admin/
Disallow: /api/

Sitemap: ${base}/sitemap.xml
`;
}

export function buildSitemapXml(origin: string): string {
  const base = origin.replace(/\/$/, '');
  const lastmod = PUBLIC_LAST_UPDATED;
  // Strictly public marketing, affiliate landing, & docs pages.
  // NEVER include /workspace/init, /app, /login, /affiliate, /partners, /internal-admin, /shared
  const routes = [
    { path: '/', priority: '1.0', changefreq: 'weekly', mod: lastmod },
    { path: '/features', priority: '0.9', changefreq: 'weekly', mod: lastmod },
    { path: '/pricing', priority: '0.9', changefreq: 'daily', mod: lastmod },
    { path: '/affiliates', priority: '0.9', changefreq: 'weekly', mod: lastmod },
    { path: '/docs', priority: '0.9', changefreq: 'weekly', mod: lastmod },
    ...PUBLIC_DOCS_ARTICLES.map((a) => ({
      path: `/docs/${a.slug}`,
      priority: '0.8',
      changefreq: 'monthly',
      mod: a.updatedDate,
    })),
    { path: '/about', priority: '0.6', changefreq: 'monthly', mod: lastmod },
    { path: '/contact', priority: '0.6', changefreq: 'monthly', mod: lastmod },
    { path: '/legal', priority: '0.5', changefreq: 'monthly', mod: lastmod },
    { path: '/legal/privacy', priority: '0.5', changefreq: 'monthly', mod: lastmod },
    { path: '/legal/terms', priority: '0.5', changefreq: 'monthly', mod: lastmod },
    { path: '/legal/security', priority: '0.5', changefreq: 'monthly', mod: lastmod },
  ];

  const items = routes
    .map(
      (r) => `  <url>
    <loc>${base}${r.path}</loc>
    <lastmod>${r.mod}</lastmod>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>
`;
}

export function buildLlmsTxt(origin: string): string {
  const base = origin.replace(/\/$/, '');
  return `# Prob8

> Nationwide 3,143-county probate real estate intelligence, twice-daily weekday courthouse docket syncs (11:00 AM & 4:00 PM ET/CT/MT/PT), server-verified multi-strategy underwriting, and 51-jurisdiction compliance CRM.

## Key Public Pages
- [Home / Overview](${base}/): Living architectural blueprint overview, interactive underwriting preview, courthouse sync schematic, 12-state statutory lookup, and FAQ.
- [Features & Competitive Comparison](${base}/features): Capability breakdown vs. ${PUBLIC_COMPETITOR_LIST.join(', ')}.
- [Pricing](${base}/pricing): $0 Free Tier (10 dossiers/county) and Pro ($199/mo Early Adopter up to 1,000 paid subscribers, then $299/mo; annual 10 months charged = 2 months free).
- [Affiliate Partner Program](${base}/affiliates): 25%–40% tiered recurring commissions (Months 1–12, 0% at Month 13+), repeatable $5,000 bonus every 250 net-retained paid accounts, ${AFFILIATE_PROGRAM_FACTS.cookieDays}-day cookie + permanent account-bound attribution, $${AFFILIATE_PROGRAM_FACTS.minPayoutUsd} minimum payout.
- [Documentation Hub](${base}/docs): ${PUBLIC_DOCS_ARTICLES.length} technical guides covering onboarding, courthouse sync, underwriting math, 5-Vault Second Brain, PDF extraction, 51-state compliance, Spatial AR, billing, affiliate program, security, and OpenAPI/MCP.
- [About](${base}/about): Platform mission and zero-credit-trap design principles.
- [Contact](${base}/contact): Public support and inquiry form.
- [Legal Suite](${base}/legal): Privacy Policy, Terms of Service, and Security & Compliance.

## Documentation Index
${PUBLIC_DOCS_ARTICLES.map((a) => `- [${a.title}](${base}/docs/${a.slug}): ${a.summary}`).join('\n')}

## Machine-Readable Endpoints
- [Full Markdown Reference](${base}/llms-full.txt)
- [XML Sitemap](${base}/sitemap.xml)
- [OpenAPI 3.1 Spec](${base}/api/openapi.json)
- [Live Pricing JSON](${base}/api/public/pricing)
`;
}

export function buildLlmsFullTxt(origin: string): string {
  const base = origin.replace(/\/$/, '');
  const docsMd = PUBLIC_DOCS_ARTICLES.map(
    (a) =>
      `## ${a.title}\nURL: ${base}/docs/${a.slug}\nCategory: ${a.category}\nUpdated: ${a.updatedDate}\n\n${a.summary}\n\n` +
      a.sections
        .map(
          (s) =>
            `### ${s.heading}\n${s.body}` +
            (s.bullets ? `\n${s.bullets.map((b) => `- ${b}`).join('\n')}` : '') +
            (s.codeExample ? `\n\`\`\`\n${s.codeExample}\n\`\`\`` : '')
        )
        .join('\n\n')
  ).join('\n\n---\n\n');

  const compareMd = COMPETITOR_GAP_MATRIX.map(
    (r) => `| ${r.capability} | ${r.category} | ${r.prob8} | ${r.legacyTop10} | ${r.whyItMatters} |`
  ).join('\n');

  const tiersMd = AFFILIATE_TIER_SPECS.map(
    (t) => `| ${t.tier} | ${t.activePaidRange} | ${t.ratePct}% | $${t.milestoneBonusUsd} | ${t.lifecycleNote} |`
  ).join('\n');

  const faqMd = PUBLIC_FAQ_ITEMS.map((q) => `### ${q.question}\n${q.answer}`).join('\n\n');
  const affFaqMd = AFFILIATE_FAQ_ITEMS.map((q) => `### ${q.question}\n${q.answer}`).join('\n\n');

  return `# Prob8 — Full Public Documentation & Knowledge Base

Source: ${base}
Updated: ${PUBLIC_LAST_UPDATED}
Coverage: 3,143 US counties across all 50 US states and Washington, D.C.
Sync Schedule: Monday–Friday, 11:00 AM and 4:00 PM across ET, CT, MT, and PT timezones (8 staggered daily updates).
Pricing: Free Tier ($0/mo, 10 unlocked dossiers per county). Prob8 Pro ($199/mo Early Adopter for first 1,000 active paid subscribers, switching automatically to $299/mo at 1,000 paid subscribers). Annual billing charges 10 months (2 months free).

---

# Competitive Gap Matrix vs. Top 10 Legacy Platforms (${PUBLIC_COMPETITOR_LIST.join(', ')})

| Capability | Category | Prob8 | Legacy Top 10 | Why It Matters |
| :--- | :--- | :--- | :--- | :--- |
${compareMd}

---

# Affiliate Partner Program (${base}/affiliates)

- Attribution: ${AFFILIATE_PROGRAM_FACTS.cookieDays}-day first/last-touch referral cookie via \`?ref=CODE\` + permanent account-bound \`referredByAffiliateId\` stored on subscriber profile.
- Commission Cap: Months 1–12 active paid billing cycles; decays cleanly to 0% at Month 13+.
- Minimum Payout: $${AFFILIATE_PROGRAM_FACTS.minPayoutUsd}.00 on NET-30 maturation via ${AFFILIATE_PROGRAM_FACTS.payoutRails.join(', ')}.
- Repeatable Bonus: $${AFFILIATE_PROGRAM_FACTS.repeatableBonusAmountUsd} every ${AFFILIATE_PROGRAM_FACTS.repeatableBonusAccountStep} net-retained paid accounts clearing >= ${AFFILIATE_PROGRAM_FACTS.repeatableBonusMinCycles} paid cycles and NET-30 review.
- Tax Compliance: IRS W-9 / W-8BEN e-signature with live $${AFFILIATE_PROGRAM_FACTS.irs1099ThresholdUsd} 1099-NEC threshold tracking.
- Isolated Session: Separate \`prob8_affiliate_session\` cookie never collides with investor login.

| Tier | Active Paid Referrals | Recurring Rate (M1–M12) | Tier Milestone Bonus | Lifecycle |
| :--- | :--- | :--- | :--- | :--- |
${tiersMd}

---

# Documentation Articles

${docsMd}

---

# Platform Frequently Asked Questions

${faqMd}

---

# Affiliate Program Frequently Asked Questions

${affFaqMd}
`;
}
