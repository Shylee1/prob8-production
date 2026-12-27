import {
  AFFILIATE_FAQ_ITEMS,
  AFFILIATE_PAIN_POINTS,
  AFFILIATE_PROGRAM_FACTS,
  AFFILIATE_TIER_SPECS,
  COMPETITOR_GAP_MATRIX,
  PUBLIC_COMPETITOR_LIST,
  PUBLIC_DOCS_ARTICLES,
  PUBLIC_FAQ_ITEMS,
  PUBLIC_LAST_UPDATED,
  STATE_STATUTORY_PREVIEW,
  type PublicDocArticle,
} from './publicDocsData.ts';
import { BLUEPRINT_CSS } from './publicSiteStyles.ts';
import {
  BRAND_MARK_SVG,
  renderAffiliatePipelineSvg,
  renderFiveVaultSvg,
  renderHeroIsometricBlueprint,
  renderSyncTimelineSvg,
} from './publicSiteSchematics.ts';

export type PublicPageRoute =
  | 'home'
  | 'features'
  | 'pricing'
  | 'affiliates'
  | 'docs'
  | 'about'
  | 'contact'
  | 'legal'
  | 'privacy'
  | 'terms'
  | 'security'
  | 'not_found'
  | 'workspace_init'
  | 'login';

export interface PublicRenderOptions {
  origin?: string;
  path?: string;
  docSlug?: string;
  next?: string;
  mode?: string;
}

interface BreadcrumbItem {
  name: string;
  path: string;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeNextPath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/app';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/app') || trimmed.startsWith('/affiliate') || trimmed.startsWith('/internal-admin')) {
    return trimmed;
  }
  return '/app';
}

function renderBreadcrumbHtml(items: BreadcrumbItem[]): string {
  if (items.length <= 1) return '';
  return `<div class="breadcrumb-bar">
    <div class="wrap">
      <nav aria-label="Breadcrumb">
        <ol class="breadcrumb">
          ${items
            .map((item, idx) => {
              const isLast = idx === items.length - 1;
              if (isLast) {
                return `<li aria-current="page">${escapeHtml(item.name)}</li>`;
              }
              return `<li><a href="${escapeHtml(item.path)}">${escapeHtml(item.name)}</a></li><li class="crumb-sep" aria-hidden="true">/</li>`;
            })
            .join('')}
        </ol>
      </nav>
    </div>
  </div>`;
}

function buildBreadcrumbJsonLd(origin: string, items: BreadcrumbItem[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

const MOTION_SCRIPT = `<script>
(function() {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rail = document.documentElement;
  var stack = document.getElementById('iso-stack');

  // Scroll progress hairline + 3D isometric plane explosion on scroll
  var ticking = false;
  function updateScroll() {
    ticking = false;
    var doc = document.documentElement;
    var max = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = Math.min(1, Math.max(0, window.scrollY / max));
    rail.style.setProperty('--scroll-p', p.toFixed(4));
    if (stack && !reduced) {
      var heroExplode = Math.min(1, window.scrollY / 420);
      stack.style.setProperty('--explode', (heroExplode * 0.85).toFixed(3));
    }
  }
  window.addEventListener('scroll', function() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateScroll);
    }
  }, { passive: true });
  updateScroll();

  // Subtle pointer tilt on hero isometric blueprint
  var isoWrap = document.getElementById('blueprint-hero-iso');
  if (isoWrap && stack && !reduced) {
    isoWrap.addEventListener('pointermove', function(e) {
      var r = isoWrap.getBoundingClientRect();
      var nx = ((e.clientX - r.left) / Math.max(1, r.width)) - 0.5;
      var ny = ((e.clientY - r.top) / Math.max(1, r.height)) - 0.5;
      stack.style.setProperty('--tilt-x', (nx * 10).toFixed(2) + 'deg');
      stack.style.setProperty('--tilt-y', (-ny * 8).toFixed(2) + 'deg');
    });
    isoWrap.addEventListener('pointerleave', function() {
      stack.style.setProperty('--tilt-x', '0deg');
      stack.style.setProperty('--tilt-y', '0deg');
    });
  }

  // Interactive button spotlight radial sheen
  document.addEventListener('pointermove', function(e) {
    var target = e.target && e.target.closest ? e.target.closest('.btn') : null;
    if (!target) return;
    var r = target.getBoundingClientRect();
    target.style.setProperty('--mx', ((e.clientX - r.left) / Math.max(1, r.width) * 100).toFixed(1) + '%');
    target.style.setProperty('--my', ((e.clientY - r.top) / Math.max(1, r.height) * 100).toFixed(1) + '%');
  }, { passive: true });

  // IntersectionObserver reveals (always immediate if reduced-motion or unsupported)
  var reveals = document.querySelectorAll('[data-reveal]');
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(function(el) { el.classList.add('in'); });
  } else {
    var obs = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          obs.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -48px 0px', threshold: 0.08 });
    reveals.forEach(function(el) { obs.observe(el); });
  }

  // Mobile navigation toggle
  var menuBtn = document.getElementById('mobile-menu-toggle');
  var drawer = document.getElementById('mobile-nav-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', function() {
      var open = drawer.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
})();
</script>`;

function renderPublicShell(params: {
  title: string;
  description: string;
  origin: string;
  canonicalPath: string;
  activeNav: string;
  breadcrumbs?: BreadcrumbItem[];
  extraGraph?: Record<string, unknown>[];
  noIndex?: boolean;
  bodyHtml: string;
}): string {
  const navItems = [
    { key: 'features', label: 'Features', href: '/features' },
    { key: 'pricing', label: 'Pricing', href: '/pricing' },
    { key: 'affiliates', label: 'Affiliates', href: '/affiliates' },
    { key: 'docs', label: 'Docs', href: '/docs' },
    { key: 'contact', label: 'Contact', href: '/contact' },
  ];

  const baseGraph: Record<string, unknown>[] = [
    {
      '@type': 'Organization',
      '@id': `${params.origin}/#organization`,
      name: 'Prob8',
      url: params.origin,
      logo: `${params.origin}/pwa-512x512.png`,
      description:
        'Nationwide probate real estate intelligence covering 3,143 US counties across all 50 states and Washington, D.C.',
    },
    {
      '@type': 'WebSite',
      '@id': `${params.origin}/#website`,
      name: 'Prob8',
      url: params.origin,
      publisher: { '@id': `${params.origin}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${params.origin}/docs?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];

  if (params.breadcrumbs && params.breadcrumbs.length > 0 && !params.noIndex) {
    baseGraph.push(buildBreadcrumbJsonLd(params.origin, params.breadcrumbs));
  }
  if (params.extraGraph && params.extraGraph.length > 0) {
    baseGraph.push(...params.extraGraph);
  }

  const jsonLdScript = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': baseGraph,
  }).replace(/</g, '\\u003c')}</script>`;

  const robotsMeta = params.noIndex
    ? '<meta name="robots" content="noindex, nofollow" />'
    : '<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />';

  const headerHtml = `<header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">${BRAND_MARK_SVG}<span>Prob8</span></a>
      <nav class="site-nav" aria-label="Primary navigation">
        ${navItems
          .map(
            (n) =>
              `<a href="${n.href}"${params.activeNav === n.key ? ' aria-current="page"' : ''}>${n.label}</a>`
          )
          .join('')}
      </nav>
      <div class="header-cta">
        <a class="btn btn-primary btn-sm" href="/workspace/init">Create Account</a>
      </div>
      <button type="button" class="mobile-menu-btn" id="mobile-menu-toggle" aria-expanded="false" aria-controls="mobile-nav-drawer" aria-label="Toggle navigation menu">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
      </button>
    </div>
    <nav id="mobile-nav-drawer" class="mobile-nav-drawer" aria-label="Mobile navigation">
      ${navItems.map((n) => `<a href="${n.href}">${n.label}</a>`).join('')}
      <a href="/workspace/init" style="color:var(--accent);font-weight:700;">Create Account</a>
    </nav>
  </header>`;

  const footerHtml = `<footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div>
          <a class="brand" href="/">${BRAND_MARK_SVG}<span>Prob8</span></a>
          <p class="muted" style="font-size:13.5px;margin-top:12px;max-width:34ch;line-height:1.6;">
            Probate real estate intelligence covering 3,143 US counties with weekday 11:00 AM and 4:00 PM ET, CT, MT, and PT courthouse syncs.
          </p>
        </div>
        <div>
          <div class="footer-heading">Platform</div>
          <ul class="footer-links">
            <li><a href="/">Overview</a></li>
            <li><a href="/features">Features &amp; Comparison</a></li>
            <li><a href="/pricing">Pricing</a></li>
            <li><a href="/affiliates">Affiliate Program</a></li>
          </ul>
        </div>
        <div>
          <div class="footer-heading">Resources</div>
          <ul class="footer-links">
            <li><a href="/docs">Documentation Hub</a></li>
            <li><a href="/docs/courthouse-sync">Courthouse Sync Schedule</a></li>
            <li><a href="/docs/underwriting-math">Underwriting Formulas</a></li>
            <li><a href="/docs/state-compliance">51-State Compliance</a></li>
            <li><a href="/llms.txt">llms.txt</a></li>
            <li><a href="/sitemap.xml">sitemap.xml</a></li>
          </ul>
        </div>
        <div>
          <div class="footer-heading">Company &amp; Legal</div>
          <ul class="footer-links">
            <li><a href="/about">About &amp; Mission</a></li>
            <li><a href="/contact">Contact &amp; Support</a></li>
            <li><a href="/legal">Legal Hub</a></li>
            <li><a href="/legal/privacy">Privacy Policy</a></li>
            <li><a href="/legal/terms">Terms of Service</a></li>
            <li><a href="/legal/security">Security &amp; Compliance</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; ${new Date().getUTCFullYear()} Prob8. Software research and workflow tool—not legal, appraisal, brokerage, or tax advice.</span>
        <span class="mono">Updated ${PUBLIC_LAST_UPDATED}</span>
      </div>
    </div>
  </footer>`;

  const breadcrumbHtml = params.breadcrumbs && !params.noIndex ? renderBreadcrumbHtml(params.breadcrumbs) : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(params.title)}</title>
    <meta name="description" content="${escapeHtml(params.description)}" />
    ${robotsMeta}
    <link rel="canonical" href="${escapeHtml(params.origin)}${escapeHtml(params.canonicalPath)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Prob8" />
    <meta property="og:title" content="${escapeHtml(params.title)}" />
    <meta property="og:description" content="${escapeHtml(params.description)}" />
    <meta property="og:url" content="${escapeHtml(params.origin)}${escapeHtml(params.canonicalPath)}" />
    <meta property="og:image" content="${escapeHtml(params.origin)}/pwa-512x512.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(params.title)}" />
    <meta name="twitter:description" content="${escapeHtml(params.description)}" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <style>${BLUEPRINT_CSS}</style>
    ${jsonLdScript}
  </head>
  <body>
    <a href="#main-content" class="skip-link">Skip to main content</a>
    <div class="scroll-rail" aria-hidden="true"><div class="scroll-rail-fill"></div></div>
    <div class="ruler-edge left" aria-hidden="true"></div>
    <div class="ruler-edge right" aria-hidden="true"></div>
    ${headerHtml}
    ${breadcrumbHtml}
    <main id="main-content">${params.bodyHtml}</main>
    ${footerHtml}
    ${MOTION_SCRIPT}
  </body>
</html>`;
}

function renderFaqSection(items: Array<{ question: string; answer: string }>, heading: string, kicker: string): string {
  return `<section class="section" data-reveal>
    <div class="wrap split-asymmetric">
      <div>
        <p class="kicker">${escapeHtml(kicker)}</p>
        <h2 style="font-size:clamp(1.75rem,3vw,2.5rem);margin-bottom:24px;">${escapeHtml(heading)}</h2>
        <div class="faq-list">
          ${items
            .map(
              (item) => `<details class="faq-item">
                <summary>${escapeHtml(item.question)}<span class="faq-toggle" aria-hidden="true">+</span></summary>
                <div class="faq-body">${escapeHtml(item.answer)}</div>
              </details>`
            )
            .join('')}
        </div>
      </div>
      <div class="sheet" style="align-self:start;">
        <p class="kicker">Machine-Readable Index</p>
        <h3 style="font-size:19px;margin-bottom:10px;">Built for search &amp; AI citation</h3>
        <p class="muted" style="font-size:14.5px;line-height:1.6;">
          Every public route serves server-rendered semantic HTML5, hierarchical BreadcrumbList schema, and accurate Schema.org graphs aligned with Google Search Central documentation.
        </p>
        <ul class="check-list" style="margin-top:16px;font-size:13.5px;">
          <li><a href="/sitemap.xml" class="accent-text">sitemap.xml</a> — canonical public pages</li>
          <li><a href="/llms.txt" class="accent-text">llms.txt</a> — concise AI assistant index</li>
          <li><a href="/llms-full.txt" class="accent-text">llms-full.txt</a> — complete Markdown docs</li>
          <li><a href="/api/openapi.json" class="accent-text">OpenAPI 3.1</a> — live API specification</li>
        </ul>
      </div>
    </div>
  </section>`;
}

export function renderPublicSitePage(route: PublicPageRoute, options?: PublicRenderOptions): string {
  const origin = (options?.origin || 'https://prob8.app').replace(/\/$/, '');

  // =========================================================================
  // HOME / OVERVIEW
  // =========================================================================
  if (route === 'home') {
    const homeGraph: Record<string, unknown>[] = [
      {
        '@type': 'SoftwareApplication',
        name: 'Prob8',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web, iOS, Android, macOS, Windows',
        url: origin,
        description:
          'Nationwide 3,143-county probate real estate intelligence with weekday 11:00 AM and 4:00 PM courthouse syncs, server-verified underwriting, and 51-jurisdiction compliance.',
        offers: {
          '@type': 'AggregateOffer',
          lowPrice: '0',
          highPrice: '299',
          priceCurrency: 'USD',
          offerCount: '2',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: PUBLIC_FAQ_ITEMS.map((q) => ({
          '@type': 'Question',
          name: q.question,
          acceptedAnswer: { '@type': 'Answer', text: q.answer },
        })),
      },
    ];

    return renderPublicShell({
      title: 'Prob8 — Nationwide Probate Real Estate Intelligence Blueprint',
      description:
        '3,143 US counties synced Monday–Friday at 11:00 AM and 4:00 PM ET/CT/MT/PT. Server-verified underwriting, 51-state compliance guardrails, and zero credit traps.',
      origin,
      canonicalPath: '/',
      activeNav: 'home',
      extraGraph: homeGraph,
      bodyHtml: `
      <section class="section" style="padding-top:clamp(44px,6vw,76px);padding-bottom:clamp(44px,6vw,76px);">
        <div class="wrap hero-grid">
          <div>
            <p class="kicker">50 States + Washington, D.C. &middot; 3,143 Counties</p>
            <h1 style="font-size:clamp(2.35rem,4.4vw,3.75rem);margin-bottom:20px;">
              Probate real estate intelligence drawn straight from the docket.
            </h1>
            <p class="hero-lead">
              Prob8 replaces stale monthly CSV lists and metered credit traps with twice-daily weekday courthouse synchronization, condition-stratified underwriting, and built-in 51-jurisdiction compliance guardrails.
            </p>
            <div class="cta-row">
              <a class="btn btn-primary" href="/workspace/init">Create Account</a>
              <a class="btn btn-ghost" href="/features">Compare vs. Top 10</a>
            </div>
            <p class="meta-line" style="margin-top:20px;">
              <span>$0 Free Tier (10 dossiers/county)</span>
              <span aria-hidden="true">&middot;</span>
              <span>$199/mo Early Adopter Lock (&lt;1,000 paid)</span>
              <span aria-hidden="true">&middot;</span>
              <span>1-click cancel or pause</span>
            </p>
          </div>
          ${renderHeroIsometricBlueprint()}
        </div>
      </section>

      <section aria-label="Platform specifications" style="border-bottom:1px solid var(--line);">
        <div class="wrap" style="padding:0;">
          <div class="metric-strip">
            <div class="metric-cell">
              <div class="metric-val">3,143</div>
              <div class="metric-label">US counties &amp; parishes indexed across 51 jurisdictions</div>
            </div>
            <div class="metric-cell">
              <div class="metric-val">8x / Day</div>
              <div class="metric-label">M–F 11:00 AM &amp; 4:00 PM syncs (ET, CT, MT, PT)</div>
            </div>
            <div class="metric-cell">
              <div class="metric-val">$0</div>
              <div class="metric-label">Per-click skip-trace &amp; CSV export credit fees</div>
            </div>
            <div class="metric-cell">
              <div class="metric-val">5 Vaults</div>
              <div class="metric-label">Programmatic Second Brain with SHA-256 delta tracking</div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          <p class="kicker">Live Underwriting Blueprint</p>
          <div class="split-2" style="align-items:start;">
            <div>
              <h2 style="font-size:clamp(1.85rem,3vw,2.6rem);margin-bottom:16px;">
                Test the exact server-side MAO formula before buying a parcel.
              </h2>
              <p class="muted" style="font-size:15.5px;max-width:54ch;line-height:1.65;margin-bottom:24px;">
                Adjust ARV, itemized rehab total, and closing/assignment buffer below. Prob8 computes the exact 70% rule ceiling (<span class="mono">arv &times; 0.70 - rehab - buffer</span>) executed by <span class="mono">/api/engine/underwriting</span>.
              </p>
              <div class="sheet">
                <div class="form-field">
                  <label class="form-label" for="uw-arv">
                    <span>After-Repair Value (ARV)</span>
                    <span class="mono accent-text" id="uw-arv-val">$340,000</span>
                  </label>
                  <input id="uw-arv" class="draft-slider" type="range" min="100000" max="1200000" step="5000" value="340000" />
                </div>
                <div class="form-field">
                  <label class="form-label" for="uw-rehab">
                    <span>Total Itemized Rehab (6 buckets)</span>
                    <span class="mono accent-text" id="uw-rehab-val">$52,000</span>
                  </label>
                  <input id="uw-rehab" class="draft-slider" type="range" min="0" max="250000" step="2000" value="52000" />
                </div>
                <div class="form-field" style="margin-bottom:6px;">
                  <label class="form-label" for="uw-buffer">
                    <span>Wholesale Fee / Closing Buffer</span>
                    <span class="mono accent-text" id="uw-buffer-val">$15,000</span>
                  </label>
                  <input id="uw-buffer" class="draft-slider" type="range" min="0" max="75000" step="1000" value="15000" />
                </div>
              </div>
            </div>

            <div class="sheet">
              <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:14px;">
                <span style="font-weight:700;font-size:15px;">Drafting Output</span>
                <span class="mono muted" style="font-size:12px;">70% Rule Baseline</span>
              </div>
              <div class="readout-grid">
                <div class="readout-cell">
                  <div class="readout-label">Maximum Allowable Offer (MAO)</div>
                  <div class="readout-num accent" id="uw-mao">$171,000</div>
                  <div class="readout-sub">ARV &times; 70% &minus; Rehab &minus; Buffer</div>
                </div>
                <div class="readout-cell">
                  <div class="readout-label">Spread to ARV</div>
                  <div class="readout-num" id="uw-spread">$117,000</div>
                  <div class="readout-sub">Gross spread incl. buffer</div>
                </div>
                <div class="readout-cell">
                  <div class="readout-label">Offer as % of ARV</div>
                  <div class="readout-num" id="uw-pct">50.3%</div>
                  <div class="readout-sub">Purchase vs. retail ceiling</div>
                </div>
                <div class="readout-cell">
                  <div class="readout-label">Rehab Share of ARV</div>
                  <div class="readout-num" id="uw-rehab-pct">15.3%</div>
                  <div class="readout-sub">Itemized 6-category sum</div>
                </div>
              </div>
              <div class="ruler-bar-wrap">
                <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted);">
                  <span>All-in basis vs. ARV</span>
                  <span class="mono" id="uw-basis-label">$223,000 / $340,000</span>
                </div>
                <div class="ruler-bar-track">
                  <div class="ruler-bar-fill" id="uw-bar" style="transform:scaleX(0.656);"></div>
                </div>
              </div>
              <div class="cta-row" style="margin-top:20px;">
                <a class="btn btn-primary btn-sm" href="/docs/underwriting-math">Read Formula Docs</a>
                <a class="btn btn-ghost btn-sm" href="/workspace/init">Run Inside Workspace</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:20px;margin-bottom:28px;">
            <div>
              <p class="kicker">Weekday Synchronization Cadence</p>
              <h2 style="font-size:clamp(1.75rem,3vw,2.5rem);">Eight staggered courthouse sync passes every weekday.</h2>
            </div>
            <a class="btn btn-ghost btn-sm" href="/docs/courthouse-sync">Inspect Sync Architecture</a>
          </div>
          <div class="sheet" style="padding:26px;">
            ${renderSyncTimelineSvg()}
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:14px;border-top:1px solid var(--line);padding-top:16px;margin-top:10px;font-size:13.5px;color:var(--muted);">
              <span>SHA-256 delta-only refresh skips unchanged records and alerts on new clerk minutes, PDFs, and executor substitutions.</span>
              <span class="mono">Mon–Fri &middot; Dormant guard active at 0 paid subs</span>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          <p class="kicker">Built Around Real Investor Complaints</p>
          <h2 style="font-size:clamp(1.75rem,3vw,2.5rem);max-width:760px;margin-bottom:32px;">
            Six architectural fixes missing from legacy real estate platforms.
          </h2>
          <div class="chapter-grid">
            <div class="chapter-item">
              <span class="chapter-num">01</span>
              <h3>Zero per-click credit traps</h3>
              <p>Shared Vault caching preserves resolved property intelligence so repeat lookups and exports never drain metered monthly credits.</p>
              <div class="chapter-proof">Replaces $0.12–$0.35 per-hit overages common across legacy stacks.</div>
            </div>
            <div class="chapter-item">
              <span class="chapter-num">02</span>
              <h3>Condition-stratified ARV comps</h3>
              <p>Separates turnkey renovated sales from distressed as-is estate transfers so rehab deals are not mispriced by blended averages.</p>
              <div class="chapter-proof">Calculates itemized 6-bucket rehab, closing costs, and net spread.</div>
            </div>
            <div class="chapter-item">
              <span class="chapter-num">03</span>
              <h3>51-jurisdiction compliance engine</h3>
              <p>Evaluates the strictest intersection of your Home State and the property’s state for curfews, call caps, Sunday bans, and wholesale notices.</p>
              <div class="chapter-proof">Includes TCPA litigator scrub, global suppression, and DSAR endpoints.</div>
            </div>
            <div class="chapter-item">
              <span class="chapter-num">04</span>
              <h3>Five-vault programmatic Second Brain</h3>
              <p>Separates properties, CRM, affiliates, audit/compliance, and self-hosted map tiles into linked structured vaults verified by vault_lint.</p>
              <div class="chapter-proof">Deterministic PDF Stage 1/2 parsing plus Stage 3 manual triage.</div>
            </div>
            <div class="chapter-item">
              <span class="chapter-num">05</span>
              <h3>Spatial AR HUD &amp; JV share links</h3>
              <p>Inspect nearby parcels hands-free via WebXR or desktop Three.js 3D radar, and send read-only single-deal links to capital partners.</p>
              <div class="chapter-proof">GPS distance, compass bearing, voice/text notes, and 1-tap pipeline save.</div>
            </div>
            <div class="chapter-item">
              <span class="chapter-num">06</span>
              <h3>1-click cancel, downgrade, or pause</h3>
              <p>No retention phone calls or surprise renewals. Pause Pro for 14–90 days while keeping your locked rate, or switch to $0 Free instantly.</p>
              <div class="chapter-proof">Zero card custody via hosted PayPal Complete Payments (PPCP).</div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap split-2" style="align-items:start;">
          <div>
            <p class="kicker">51-Jurisdiction Statutory Preview</p>
            <h2 style="font-size:clamp(1.75rem,3vw,2.45rem);margin-bottom:14px;">Select a state to inspect live guardrails.</h2>
            <p class="muted" style="font-size:15px;max-width:48ch;margin-bottom:22px;">
              Prob8 applies localized probate timelines, calling curfews, and state privacy acts across all 50 US states plus Washington, D.C.
            </p>
            <div class="seg-tabs" id="state-picker" role="tablist" aria-label="Select US state statutory preview">
              ${STATE_STATUTORY_PREVIEW.map(
                (s, i) =>
                  `<button type="button" class="seg-btn${i === 0 ? ' active' : ''}" data-state-idx="${i}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}">${escapeHtml(s.code)}</button>`
              ).join('')}
            </div>
          </div>
          <div class="sheet" id="state-readout-panel">
            <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:12px;">
              <h3 id="st-name" style="font-size:22px;">${escapeHtml(STATE_STATUTORY_PREVIEW[0].name)} (${escapeHtml(STATE_STATUTORY_PREVIEW[0].code)})</h3>
              <span class="mono accent-text" id="st-tz">${escapeHtml(STATE_STATUTORY_PREVIEW[0].tz)}</span>
            </div>
            <div class="readout-grid" style="margin-top:16px;">
              <div class="readout-cell">
                <div class="readout-label">Administration</div>
                <div style="font-weight:600;color:var(--ink);font-size:14.5px;" id="st-type">${escapeHtml(STATE_STATUTORY_PREVIEW[0].probateType)}</div>
              </div>
              <div class="readout-cell">
                <div class="readout-label">Creditor Window</div>
                <div class="mono" style="font-weight:600;color:var(--accent);font-size:16px;" id="st-window">${escapeHtml(STATE_STATUTORY_PREVIEW[0].creditorWindow)}</div>
              </div>
              <div class="readout-cell" style="grid-column:span 2;">
                <div class="readout-label">Calling Curfew &amp; Key Statute</div>
                <div style="font-size:14px;color:var(--body);" id="st-detail">${escapeHtml(STATE_STATUTORY_PREVIEW[0].curfew)} &middot; ${escapeHtml(STATE_STATUTORY_PREVIEW[0].highlight)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap split-asymmetric" style="align-items:center;">
          <div>
            <p class="kicker">Five-Vault Architecture</p>
            <h2 style="font-size:clamp(1.75rem,3vw,2.45rem);margin-bottom:14px;">Cleanly separated domains with automated integrity checks.</h2>
            <p class="muted" style="font-size:15.5px;max-width:56ch;line-height:1.65;">
              Probate records, investor CRM workspaces, affiliate partner attribution, compliance audit trails, and self-hosted geospatial tiles live in isolated vaults guarded by automated <span class="mono">vault_lint</span> verification.
            </p>
            <div class="cta-row">
              <a class="btn btn-ghost btn-sm" href="/docs/five-vault-second-brain">Explore Vault Architecture</a>
              <a class="btn btn-ghost btn-sm" href="/affiliates">Affiliate Partner Program</a>
            </div>
          </div>
          <div class="sheet" style="padding:22px;">
            ${renderFiveVaultSvg()}
          </div>
        </div>
      </section>

      ${renderFaqSection(PUBLIC_FAQ_ITEMS, 'Frequently asked questions', 'Direct Answers')}

      <section class="section section-last" data-reveal>
        <div class="wrap" style="text-align:center;max-width:740px;">
          <p class="kicker">Start Without a Credit Card</p>
          <h2 style="font-size:clamp(2rem,3.6vw,3rem);margin-bottom:16px;">Inspect your county docket with precision.</h2>
          <p class="muted" style="font-size:16.5px;margin-bottom:28px;">
            Begin on the $0 Free tier with 10 dossiers per county nationwide, or lock $199/mo Early Adopter Pro while active paid memberships remain below 1,000.
          </p>
          <div class="cta-row" style="justify-content:center;margin-top:0;">
            <a class="btn btn-primary" href="/workspace/init">Create Account</a>
            <a class="btn btn-ghost" href="/pricing">View Pricing Details</a>
          </div>
        </div>
      </section>

      <script>
      (function() {
        // Isometric layer selector
        var layerDescs = [
          'Offline US Census ZCTA gazetteer, APN coordinates, and 3,143-county spatial indexing with zero external map APIs.',
          'Weekday 11:00 AM and 4:00 PM ET/CT/MT/PT courthouse syncs using SHA-256 delta refresh and 2-stage PDF extraction.',
          'Authenticated BFF underwriting engine calculating MAO 70% rule, 6 itemized rehab buckets, BRRRR, DSCR, and MHP cash flow.',
          'Strictest Home vs. Property state TCPA curfews, 5 isolated knowledge vaults, and immutable audit trails.'
        ];
        var planes = document.querySelectorAll('.iso-plane');
        var btns = document.querySelectorAll('[data-layer-btn]');
        var readout = document.getElementById('iso-readout');
        function setLayer(idx) {
          planes.forEach(function(p) {
            var pi = Number(p.getAttribute('data-idx'));
            p.classList.toggle('active', pi === idx);
            p.classList.toggle('dimmed', pi !== idx);
          });
          btns.forEach(function(b) {
            var bi = Number(b.getAttribute('data-layer-btn'));
            b.classList.toggle('active', bi === idx);
            b.setAttribute('aria-selected', bi === idx ? 'true' : 'false');
          });
          if (readout && layerDescs[idx]) readout.textContent = layerDescs[idx];
        }
        btns.forEach(function(b) {
          b.addEventListener('click', function() { setLayer(Number(b.getAttribute('data-layer-btn'))); });
        });
        planes.forEach(function(p) {
          p.addEventListener('click', function() { setLayer(Number(p.getAttribute('data-idx'))); });
          p.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLayer(Number(p.getAttribute('data-idx'))); }
          });
        });

        // Interactive Underwriting Blueprint Demo
        function fmtUsd(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
        var arvEl = document.getElementById('uw-arv');
        var rehabEl = document.getElementById('uw-rehab');
        var bufEl = document.getElementById('uw-buffer');
        function updateUw() {
          var arv = Number(arvEl.value || 0);
          var rehab = Number(rehabEl.value || 0);
          var buf = Number(bufEl.value || 0);
          var mao = Math.max(0, Math.round(arv * 0.7 - rehab - buf));
          var spread = Math.max(0, Math.round(arv - mao - rehab));
          var offerPct = arv > 0 ? ((mao / arv) * 100).toFixed(1) : '0.0';
          var rehabPct = arv > 0 ? ((rehab / arv) * 100).toFixed(1) : '0.0';
          var basis = mao + rehab;
          document.getElementById('uw-arv-val').textContent = fmtUsd(arv);
          document.getElementById('uw-rehab-val').textContent = fmtUsd(rehab);
          document.getElementById('uw-buffer-val').textContent = fmtUsd(buf);
          document.getElementById('uw-mao').textContent = fmtUsd(mao);
          document.getElementById('uw-spread').textContent = fmtUsd(spread);
          document.getElementById('uw-pct').textContent = offerPct + '%';
          document.getElementById('uw-rehab-pct').textContent = rehabPct + '%';
          document.getElementById('uw-basis-label').textContent = fmtUsd(basis) + ' / ' + fmtUsd(arv);
          var scale = arv > 0 ? Math.min(1, basis / arv) : 0;
          document.getElementById('uw-bar').style.transform = 'scaleX(' + scale.toFixed(3) + ')';
        }
        [arvEl, rehabEl, bufEl].forEach(function(el) { if (el) el.addEventListener('input', updateUw); });
        updateUw();

        // State statutory preview
        var states = ${JSON.stringify(STATE_STATUTORY_PREVIEW)};
        var stBtns = document.querySelectorAll('[data-state-idx]');
        stBtns.forEach(function(btn) {
          btn.addEventListener('click', function() {
            var idx = Number(btn.getAttribute('data-state-idx'));
            var s = states[idx];
            if (!s) return;
            stBtns.forEach(function(b) {
              b.classList.toggle('active', b === btn);
              b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
            });
            document.getElementById('st-name').textContent = s.name + ' (' + s.code + ')';
            document.getElementById('st-tz').textContent = s.tz;
            document.getElementById('st-type').textContent = s.probateType;
            document.getElementById('st-window').textContent = s.creditorWindow;
            document.getElementById('st-detail').textContent = s.curfew + ' · ' + s.highlight;
          });
        });
      })();
      </script>`,
    });
  }

  // =========================================================================
  // AFFILIATE PROGRAM LANDING PAGE (/affiliates)
  // =========================================================================
  if (route === 'affiliates') {
    const breadcrumbs: BreadcrumbItem[] = [
      { name: 'Home', path: '/' },
      { name: 'Affiliates', path: '/affiliates' },
    ];
    const affGraph: Record<string, unknown>[] = [
      {
        '@type': 'HowTo',
        name: 'How to Join the Prob8 Affiliate Partner Program',
        description:
          'Four-step onboarding process for real estate educators, creators, and newsletter operators joining Prob8’s isolated affiliate partner program.',
        step: [
          { '@type': 'HowToStep', position: 1, name: 'Apply in the isolated partner portal', text: 'Create dedicated partner credentials at /affiliate separate from any investor workspace account.' },
          { '@type': 'HowToStep', position: 2, name: 'Complete state agreement & W-9 / W-8BEN', text: 'Select your state of residence, electronically sign the localized partner agreement, FTC 16 CFR Part 255 attestation, and tax form.' },
          { '@type': 'HowToStep', position: 3, name: 'Generate referral links & offline SVG QR kit', text: 'Copy your unique ?ref=CODE link and downloadable SVG QR code backed by a 60-day cookie and permanent account-bound DB tracking.' },
          { '@type': 'HowToStep', position: 4, name: 'Earn NET-30 recurring payouts', text: 'Track commissions across pending, approved, paid, and reversed states with $50 minimum payouts via PayPal, Hyperwallet, or ACH.' },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: AFFILIATE_FAQ_ITEMS.map((q) => ({
          '@type': 'Question',
          name: q.question,
          acceptedAnswer: { '@type': 'Answer', text: q.answer },
        })),
      },
    ];

    return renderPublicShell({
      title: 'Affiliate Partner Program — Prob8 (25%–40% Recurring)',
      description:
        'Earn 25%–40% recurring commissions (Months 1–12), repeatable $5,000 milestones, 60-day cookie + permanent account-bound tracking, and transparent NET-30 payouts.',
      origin,
      canonicalPath: '/affiliates',
      activeNav: 'affiliates',
      breadcrumbs,
      extraGraph: affGraph,
      bodyHtml: `
      <section class="section" style="padding-top:clamp(44px,6vw,72px);">
        <div class="wrap split-2" style="align-items:center;">
          <div>
            <p class="kicker">Prob8 Partner Architecture</p>
            <h1 style="font-size:clamp(2.2rem,4.1vw,3.45rem);margin-bottom:18px;">
              Built so partners never lose credit for a sale they drove.
            </h1>
            <p class="hero-lead">
              Most SaaS affiliate programs break on cleared cookies, processor switches, or opaque spreadsheets. Prob8 ties every referral directly to the subscriber’s database profile, deduplicates every webhook, and pays 25%–40% recurring commissions for Months 1–12.
            </p>
            <div class="cta-row">
              <a class="btn btn-primary" href="/affiliate">Apply to Partner Program</a>
              <a class="btn btn-ghost" href="#commission-estimator">Estimate Earnings</a>
            </div>
            <p class="meta-line" style="margin-top:18px;">
              <span>${AFFILIATE_PROGRAM_FACTS.cookieDays}-day cookie + account-bound ID</span>
              <span aria-hidden="true">&middot;</span>
              <span>$${AFFILIATE_PROGRAM_FACTS.minPayoutUsd} min payout</span>
              <span aria-hidden="true">&middot;</span>
              <span>NET-30 matured</span>
            </p>
          </div>
          <div class="sheet">
            <div style="border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:baseline;">
              <span style="font-weight:700;font-size:15px;">Live Program Parameters</span>
              <span class="mono accent-text" style="font-size:12px;">Verified in Code</span>
            </div>
            <div class="readout-grid" style="margin-top:0;">
              <div class="readout-cell">
                <div class="readout-label">Recurring Rate</div>
                <div class="readout-num accent">25%–40%</div>
                <div class="readout-sub">Months 1–12 (0% at M13+)</div>
              </div>
              <div class="readout-cell">
                <div class="readout-label">Milestone Bonus</div>
                <div class="readout-num">$5,000</div>
                <div class="readout-sub">Per 250 net-retained (3+ mo)</div>
              </div>
              <div class="readout-cell">
                <div class="readout-label">Attribution</div>
                <div class="readout-num">${AFFILIATE_PROGRAM_FACTS.cookieDays} Days</div>
                <div class="readout-sub">+ permanent DB profile bind</div>
              </div>
              <div class="readout-cell">
                <div class="readout-label">Min Payout</div>
                <div class="readout-num">$${AFFILIATE_PROGRAM_FACTS.minPayoutUsd}</div>
                <div class="readout-sub">PayPal, Hyperwallet, or ACH</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          ${renderAffiliatePipelineSvg()}
        </div>
      </section>

      <section class="section" id="commission-estimator" data-reveal>
        <div class="wrap">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:20px;margin-bottom:28px;">
            <div>
              <p class="kicker">Interactive Commission Estimator</p>
              <h2 style="font-size:clamp(1.8rem,3vw,2.55rem);">Model your exact recurring tier and bonus earnings.</h2>
            </div>
            <div class="seg-tabs" role="tablist" aria-label="Plan price baseline">
              <button type="button" class="seg-btn active" id="aff-price-199" role="tab" aria-selected="true">$199 Early Adopter</button>
              <button type="button" class="seg-btn" id="aff-price-299" role="tab" aria-selected="false">$299 Standard</button>
            </div>
          </div>

          <div class="split-2">
            <div class="sheet">
              <div class="form-field">
                <label class="form-label" for="aff-subs">
                  <span>Active Paid Pro Referrals (within M1–M12)</span>
                  <span class="mono accent-text" id="aff-subs-val">35 subscribers</span>
                </label>
                <input id="aff-subs" class="draft-slider" type="range" min="1" max="350" step="1" value="35" />
              </div>
              <div class="form-field">
                <label class="form-label" for="aff-retained">
                  <span>Net-Retained Accounts (&ge; 3 Paid Cycles)</span>
                  <span class="mono accent-text" id="aff-retained-val">28 accounts</span>
                </label>
                <input id="aff-retained" class="draft-slider" type="range" min="0" max="600" step="5" value="28" />
                <p class="muted" style="font-size:12.5px;margin-top:6px;">
                  Repeatable $5,000 bonuses unlock every 250 net-retained paid accounts clearing &ge;3 billing cycles and NET-30 review.
                </p>
              </div>
              <div class="ruler-bar-wrap">
                <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted);">
                  <span>Progress to Platinum (200 active paid)</span>
                  <span class="mono" id="aff-tier-progress-label">35 / 200</span>
                </div>
                <div class="ruler-bar-track">
                  <div class="ruler-bar-fill" id="aff-tier-bar" style="transform:scaleX(0.175);"></div>
                </div>
              </div>
            </div>

            <div class="sheet">
              <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:12px;">
                <span style="font-weight:700;font-size:15px;">Estimated Payout Projection</span>
                <span class="mono accent-text" id="aff-tier-name">Silver · 30%</span>
              </div>
              <div class="readout-grid">
                <div class="readout-cell">
                  <div class="readout-label">Monthly Recurring (M1–M12)</div>
                  <div class="readout-num accent" id="aff-monthly">$2,089.50</div>
                  <div class="readout-sub" id="aff-per-sub">$59.70 / active subscriber</div>
                </div>
                <div class="readout-cell">
                  <div class="readout-label">12-Month Cohort Cap</div>
                  <div class="readout-num" id="aff-12mo">$25,074</div>
                  <div class="readout-sub">Month 13+ decays to 0%</div>
                </div>
                <div class="readout-cell">
                  <div class="readout-label">Tier Unlock Bonus</div>
                  <div class="readout-num" id="aff-tier-bonus">$250</div>
                  <div class="readout-sub">One-time upon tier threshold</div>
                </div>
                <div class="readout-cell">
                  <div class="readout-label">250-Account Milestone Bonus</div>
                  <div class="readout-num" id="aff-250-bonus">$0</div>
                  <div class="readout-sub" id="aff-250-sub">222 more to first $5,000 bonus</div>
                </div>
              </div>
              <p class="muted" style="font-size:12.5px;margin-top:16px;line-height:1.5;">
                Estimates assume all active subscribers remain in billing cycles 1–12 and clear NET-30 maturation without refunds. Taxes, chargebacks, and admin-comp VIP Lifetime accounts ($0 commission) are excluded.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          <p class="kicker">Why Partners Switch</p>
          <h2 style="font-size:clamp(1.8rem,3vw,2.55rem);margin-bottom:28px;">
            Six affiliate pain points solved directly in code.
          </h2>
          <div class="chapter-grid">
            ${AFFILIATE_PAIN_POINTS.map(
              (p) => `<div class="chapter-item">
                <span class="chapter-num">${p.num}</span>
                <h3>${escapeHtml(p.solution)}</h3>
                <p style="color:var(--muted);font-size:13.5px;margin-bottom:8px;">Fixes: ${escapeHtml(p.pain)}</p>
                <p>${escapeHtml(p.technicalProof)}</p>
              </div>`
            ).join('')}
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          <p class="kicker">Commission Tier Schedule</p>
          <h2 style="font-size:clamp(1.75rem,3vw,2.4rem);margin-bottom:22px;">Transparent tier rates and bonus milestones.</h2>
          <div class="table-scroll">
            <table class="bp-table">
              <thead>
                <tr>
                  <th>Tier</th>
                  <th>Active Paid Referrals</th>
                  <th>Recurring Rate (M1–M12)</th>
                  <th>Tier Unlock Bonus</th>
                  <th>Lifecycle Notes</th>
                </tr>
              </thead>
              <tbody>
                ${AFFILIATE_TIER_SPECS.map(
                  (t) => `<tr>
                    <td><strong>${t.tier}</strong></td>
                    <td class="mono">${escapeHtml(t.activePaidRange)}</td>
                    <td class="mono accent-text">${t.ratePct}%</td>
                    <td class="mono">${t.milestoneBonusUsd > 0 ? '$' + t.milestoneBonusUsd.toLocaleString('en-US') : '$0'}</td>
                    <td>${escapeHtml(t.lifecycleNote)}</td>
                  </tr>`
                ).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="section" data-reveal>
        <div class="wrap">
          <p class="kicker">Partner Onboarding</p>
          <h2 style="font-size:clamp(1.75rem,3vw,2.45rem);margin-bottom:24px;">Four steps from application to first payout.</h2>
          <div class="steps-grid">
            <div class="step-card">
              <span class="step-num">01</span>
              <h3>Open the isolated portal</h3>
              <p>Register dedicated partner credentials at /affiliate without conflicting with an existing investor account.</p>
            </div>
            <div class="step-card">
              <span class="step-num">02</span>
              <h3>Sign state &amp; tax forms</h3>
              <p>Choose your state of residence, electronically sign the partner agreement, FTC 16 CFR Part 255 attestation, and W-9 or W-8BEN.</p>
            </div>
            <div class="step-card">
              <span class="step-num">03</span>
              <h3>Deploy links &amp; SVG QR kit</h3>
              <p>Share your unique ?ref=CODE URL and offline-generated SVG QR code across video, newsletters, or workshops.</p>
            </div>
            <div class="step-card">
              <span class="step-num">04</span>
              <h3>Collect NET-30 payouts</h3>
              <p>Monitor commission states and receive payouts via PayPal Payouts, Hyperwallet, or ACH once balance reaches $50.</p>
            </div>
          </div>
          <div class="cta-row" style="margin-top:28px;">
            <a class="btn btn-primary" href="/affiliate">Apply to Partner Program</a>
            <a class="btn btn-ghost" href="/docs/partner-program">Read Full Program Terms</a>
          </div>
        </div>
      </section>

      ${renderFaqSection(AFFILIATE_FAQ_ITEMS, 'Affiliate program questions', 'Partner FAQ')}

      <script>
      (function() {
        var price = 199;
        var b199 = document.getElementById('aff-price-199');
        var b299 = document.getElementById('aff-price-299');
        var subsEl = document.getElementById('aff-subs');
        var retEl = document.getElementById('aff-retained');

        function fmt(n, dec) {
          return '$' + n.toLocaleString('en-US', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
        }

        function calc() {
          var subs = Number(subsEl.value || 1);
          var retained = Number(retEl.value || 0);
          var tier = subs >= 200 ? 'Platinum' : subs >= 75 ? 'Gold' : subs >= 25 ? 'Silver' : 'Bronze';
          var rate = tier === 'Platinum' ? 40 : tier === 'Gold' ? 35 : tier === 'Silver' ? 30 : 25;
          var tierBonus = tier === 'Platinum' ? 1000 : tier === 'Gold' ? 500 : tier === 'Silver' ? 250 : 0;
          var perSub = (price * rate) / 100;
          var monthly = perSub * subs;
          var twelveMo = monthly * 12;
          var milestones = Math.floor(retained / 250);
          var bonus250 = milestones * 5000;
          var nextStep = (milestones + 1) * 250 - retained;

          document.getElementById('aff-subs-val').textContent = subs + ' subscriber' + (subs === 1 ? '' : 's');
          document.getElementById('aff-retained-val').textContent = retained + ' accounts';
          document.getElementById('aff-tier-name').textContent = tier + ' · ' + rate + '%';
          document.getElementById('aff-monthly').textContent = fmt(monthly, true);
          document.getElementById('aff-per-sub').textContent = fmt(perSub, true) + ' / active subscriber';
          document.getElementById('aff-12mo').textContent = fmt(twelveMo, false);
          document.getElementById('aff-tier-bonus').textContent = fmt(tierBonus, false);
          document.getElementById('aff-250-bonus').textContent = fmt(bonus250, false);
          document.getElementById('aff-250-sub').textContent = nextStep + ' more to next $5,000 bonus';
          document.getElementById('aff-tier-progress-label').textContent = subs + ' / 200';
          document.getElementById('aff-tier-bar').style.transform = 'scaleX(' + Math.min(1, subs / 200).toFixed(3) + ')';
        }

        b199.addEventListener('click', function() {
          price = 199;
          b199.classList.add('active'); b199.setAttribute('aria-selected', 'true');
          b299.classList.remove('active'); b299.setAttribute('aria-selected', 'false');
          calc();
        });
        b299.addEventListener('click', function() {
          price = 299;
          b299.classList.add('active'); b299.setAttribute('aria-selected', 'true');
          b199.classList.remove('active'); b199.setAttribute('aria-selected', 'false');
          calc();
        });
        subsEl.addEventListener('input', calc);
        retEl.addEventListener('input', calc);
        calc();
      })();
      </script>`,
    });
  }

  // =========================================================================
  // FEATURES & COMPETITIVE COMPARISON (/features)
  // =========================================================================
  if (route === 'features') {
    const breadcrumbs: BreadcrumbItem[] = [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
    ];
    return renderPublicShell({
      title: 'Features & Top 10 Competitive Comparison — Prob8',
      description:
        'Compare Prob8 against PropStream, BatchLeads, All The Leads, DealMachine, ForeclosureRadar, REIPro, FreedomSoft, Podio, Privy, and Mashvisor.',
      origin,
      canonicalPath: '/features',
      activeNav: 'features',
      breadcrumbs,
      extraGraph: [
        {
          '@type': 'SoftwareApplication',
          name: 'Prob8',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web, iOS, Android, macOS, Windows',
          url: `${origin}/features`,
        },
      ],
      bodyHtml: `<section class="section">
        <div class="wrap">
          <p class="kicker">Capabilities &amp; Review Gap Audit</p>
          <h1 style="font-size:clamp(2.2rem,4vw,3.3rem);max-width:860px;margin-bottom:16px;">
            Core investor workflows, plus the fixes legacy platforms left out.
          </h1>
          <p class="hero-lead">
            Benchmarked against ${PUBLIC_COMPETITOR_LIST.join(', ')}. Every capability below reflects live code inside Prob8.
          </p>
        </div>
      </section>
      <section class="section" data-reveal>
        <div class="wrap">
          <div class="table-scroll">
            <table class="bp-table">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Type</th>
                  <th>Prob8</th>
                  <th>Legacy Top 10</th>
                  <th>Why It Matters</th>
                </tr>
              </thead>
              <tbody>
                ${COMPETITOR_GAP_MATRIX.map(
                  (r) => `<tr>
                    <td><strong>${escapeHtml(r.capability)}</strong></td>
                    <td class="muted" style="white-space:nowrap;">${escapeHtml(r.category)}</td>
                    <td style="color:var(--accent);">${escapeHtml(r.prob8)}</td>
                    <td class="muted">${escapeHtml(r.legacyTop10)}</td>
                    <td>${escapeHtml(r.whyItMatters)}</td>
                  </tr>`
                ).join('')}
              </tbody>
            </table>
          </div>
          <div class="cta-row">
            <a class="btn btn-primary" href="/workspace/init">Create Account</a>
            <a class="btn btn-ghost" href="/docs">Read Technical Docs</a>
          </div>
        </div>
      </section>`,
    });
  }

  // =========================================================================
  // PRICING (/pricing) — Autonomous live pricing hook
  // =========================================================================
  if (route === 'pricing') {
    const breadcrumbs: BreadcrumbItem[] = [
      { name: 'Home', path: '/' },
      { name: 'Pricing', path: '/pricing' },
    ];
    return renderPublicShell({
      title: 'Pricing — Prob8 ($0 Free Tier & $199/$299 Pro)',
      description:
        'Start free with 10 dossiers per county nationwide. Lock $199/mo Early Adopter Pro for the first 1,000 paid subscribers before standard $299/mo pricing.',
      origin,
      canonicalPath: '/pricing',
      activeNav: 'pricing',
      breadcrumbs,
      extraGraph: [
        {
          '@type': 'SoftwareApplication',
          name: 'Prob8',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web, iOS, Android',
          offers: [
            { '@type': 'Offer', name: 'Free Tier', price: '0', priceCurrency: 'USD' },
            { '@type': 'Offer', name: 'Prob8 Pro (Early Adopter)', price: '199', priceCurrency: 'USD' },
            { '@type': 'Offer', name: 'Prob8 Pro (Standard)', price: '299', priceCurrency: 'USD' },
          ],
        },
      ],
      bodyHtml: `<section class="section">
        <div class="wrap">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:20px;margin-bottom:28px;">
            <div>
              <p class="kicker">Autonomous Pricing Engine</p>
              <h1 style="font-size:clamp(2.2rem,4vw,3.3rem);">Simple, transparent pricing with zero credit traps.</h1>
            </div>
            <div class="seg-tabs" role="tablist" aria-label="Billing interval">
              <button type="button" class="seg-btn active" id="bill-mo" role="tab" aria-selected="true">Monthly</button>
              <button type="button" class="seg-btn" id="bill-yr" role="tab" aria-selected="false">Annual (2 Mo Free)</button>
            </div>
          </div>

          <div class="pricing-grid">
            <div class="sheet">
              <p class="kicker">No Expiring Trial Timer</p>
              <h2 style="font-size:26px;margin-bottom:14px;">Free Tier</h2>
              <div class="price-num">$0<span style="font-size:16px;color:var(--muted);font-family:var(--font-body);"> / month</span></div>
              <ul class="check-list">
                <li>Up to 10 unlocked probate dossiers per county nationwide</li>
                <li>Home-state localized compliance notices &amp; disclosures</li>
                <li>Core underwriting preview and pipeline workspace</li>
                <li>No credit card required to explore</li>
              </ul>
              <div class="cta-row">
                <a class="btn btn-ghost" href="/workspace/init">Create Free Account</a>
              </div>
            </div>

            <div class="sheet" style="border-color:var(--accent-line);">
              <p class="kicker" id="pro-tier-label">Early Adopter Lock (First 1,000 Paid Subscribers)</p>
              <h2 style="font-size:26px;margin-bottom:14px;">Prob8 Pro</h2>
              <div class="price-num"><span id="pro-price">$199</span><span id="pro-interval" style="font-size:16px;color:var(--muted);font-family:var(--font-body);"> / month</span></div>
              <p class="muted" style="font-size:13.5px;margin-top:10px;" id="pro-subnote">
                <!-- PROB8_AUTONOMOUS_PRICING_HOOK -->
                Grandfathered while subscription remains active. Automatically switches to $299/mo at 1,000 paid subscribers.
              </p>
              <ul class="check-list">
                <li>Unlimited nationwide 3,143-county access &amp; zero per-click credits</li>
                <li>Twice-daily M–F staggered syncs (11:00 AM &amp; 4:00 PM ET/CT/MT/PT)</li>
                <li>Server-side multi-strategy underwriting (Flip, BRRRR, Wholesale, Hold, MHP)</li>
                <li>51-jurisdiction TCPA guardrails, Spatial AR HUD &amp; JV share links</li>
                <li>Refer 3 paid referrals = 1 banked Free Month credit</li>
                <li>1-click self-serve cancel, downgrade, or 14–90 day pause</li>
              </ul>
              <div class="cta-row">
                <a class="btn btn-primary" href="/workspace/init">Create Account</a>
                <a class="btn btn-ghost" href="/docs/billing-and-pricing-engine">Billing Rules</a>
              </div>
            </div>
          </div>

          <div class="sheet" style="margin-top:24px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:14px;font-size:13.5px;">
              <span>Early adopter slots remaining (out of 1,000)</span>
              <span class="mono accent-text" id="early-slots">Loading live availability…</span>
            </div>
            <div class="ruler-bar-track" style="margin-top:10px;">
              <div class="ruler-bar-fill" id="early-bar" style="transform:scaleX(0.02);"></div>
            </div>
          </div>
        </div>
      </section>
      <script>
      (function() {
        var mode = 'monthly';
        var snap = { proMonthlyUsd: 199, proAnnualUsd: 1990, earlyAdopterCap: 1000, earlyAdopterRemaining: 1000, earlyAdopterActive: true, activePaidSubscribers: 0 };
        function render() {
          var priceEl = document.getElementById('pro-price');
          var intEl = document.getElementById('pro-interval');
          var labelEl = document.getElementById('pro-tier-label');
          var slotsEl = document.getElementById('early-slots');
          var barEl = document.getElementById('early-bar');
          if (mode === 'annual') {
            priceEl.textContent = '$' + Number(snap.proAnnualUsd).toLocaleString('en-US');
            intEl.textContent = ' / year (10 months charged)';
          } else {
            priceEl.textContent = '$' + Number(snap.proMonthlyUsd).toLocaleString('en-US');
            intEl.textContent = ' / month';
          }
          labelEl.textContent = snap.earlyAdopterActive
            ? 'Early Adopter Lock (First 1,000 Paid Subscribers)'
            : 'Standard Pro Tier';
          slotsEl.textContent = Number(snap.earlyAdopterRemaining).toLocaleString('en-US') + ' / ' + Number(snap.earlyAdopterCap).toLocaleString('en-US');
          barEl.style.transform = 'scaleX(' + Math.max(0.01, Math.min(1, snap.activePaidSubscribers / Math.max(1, snap.earlyAdopterCap))).toFixed(3) + ')';
        }
        document.getElementById('bill-mo').addEventListener('click', function() {
          mode = 'monthly';
          this.classList.add('active'); this.setAttribute('aria-selected', 'true');
          document.getElementById('bill-yr').classList.remove('active');
          document.getElementById('bill-yr').setAttribute('aria-selected', 'false');
          render();
        });
        document.getElementById('bill-yr').addEventListener('click', function() {
          mode = 'annual';
          this.classList.add('active'); this.setAttribute('aria-selected', 'true');
          document.getElementById('bill-mo').classList.remove('active');
          document.getElementById('bill-mo').setAttribute('aria-selected', 'false');
          render();
        });
        fetch('/api/public/pricing', { cache: 'no-store' })
          .then(function(r) { return r.ok ? r.json() : null; })
          .then(function(d) {
            if (d && typeof d.proMonthlyUsd === 'number') { snap = d; render(); }
          })
          .catch(function() { render(); });
        render();
      })();
      </script>`,
    });
  }

  // =========================================================================
  // DOCUMENTATION HUB (/docs & /docs/:slug)
  // =========================================================================
  if (route === 'docs') {
    const slug = options?.docSlug?.trim();
    const article = slug ? PUBLIC_DOCS_ARTICLES.find((a) => a.slug === slug) : undefined;

    // Single Article View (/docs/:slug)
    if (article) {
      const idx = PUBLIC_DOCS_ARTICLES.indexOf(article);
      const prevArt = idx > 0 ? PUBLIC_DOCS_ARTICLES[idx - 1] : null;
      const nextArt = idx < PUBLIC_DOCS_ARTICLES.length - 1 ? PUBLIC_DOCS_ARTICLES[idx + 1] : null;
      const related = article.relatedSlugs
        .map((s) => PUBLIC_DOCS_ARTICLES.find((a) => a.slug === s))
        .filter((a): a is PublicDocArticle => Boolean(a));

      const breadcrumbs: BreadcrumbItem[] = [
        { name: 'Home', path: '/' },
        { name: 'Documentation', path: '/docs' },
        { name: article.shortTitle, path: `/docs/${article.slug}` },
      ];

      return renderPublicShell({
        title: `${article.title} — Prob8 Docs`,
        description: article.summary,
        origin,
        canonicalPath: `/docs/${article.slug}`,
        activeNav: 'docs',
        breadcrumbs,
        extraGraph: [
          {
            '@type': 'TechArticle',
            headline: article.title,
            description: article.summary,
            dateModified: article.updatedDate,
            author: { '@id': `${origin}/#organization` },
            publisher: { '@id': `${origin}/#organization` },
            mainEntityOfPage: `${origin}/docs/${article.slug}`,
          },
        ],
        bodyHtml: `<section class="section">
          <div class="wrap docs-article-layout">
            <article class="doc-prose">
              <p class="meta-line" style="margin-bottom:12px;">
                <span>${escapeHtml(article.category)}</span>
                <span aria-hidden="true">&middot;</span>
                <span>${article.readMinutes} min read</span>
                <span aria-hidden="true">&middot;</span>
                <span>Updated ${escapeHtml(article.updatedDate)}</span>
              </p>
              <h1 style="font-size:clamp(2rem,3.6vw,2.9rem);margin-bottom:14px;">${escapeHtml(article.title)}</h1>
              <p style="font-size:17px;color:var(--body);max-width:68ch;margin-bottom:24px;">${escapeHtml(article.summary)}</p>

              ${article.sections
                .map(
                  (s) => `<section id="${escapeHtml(s.id)}">
                    <h2>
                      <span>${escapeHtml(s.heading)}</span>
                      <a class="anchor-link" href="#${escapeHtml(s.id)}" aria-label="Link to ${escapeHtml(s.heading)}">#</a>
                    </h2>
                    <p>${escapeHtml(s.body)}</p>
                    ${s.bullets ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
                    ${s.codeExample ? `<pre class="doc-code"><code>${escapeHtml(s.codeExample)}</code></pre>` : ''}
                  </section>`
                )
                .join('')}

              ${
                related.length > 0
                  ? `<div style="margin-top:36px;padding-top:24px;border-top:1px solid var(--line-strong);">
                      <p class="kicker">Related Documentation</p>
                      <div class="doc-card-list" style="margin-top:14px;">
                        ${related
                          .map(
                            (r) => `<a class="doc-card" href="/docs/${escapeHtml(r.slug)}">
                              <div>
                                <div class="muted" style="font-size:12px;margin-bottom:6px;">${escapeHtml(r.category)} &middot; ${r.readMinutes} min</div>
                                <h3 style="font-size:16px;">${escapeHtml(r.shortTitle)}</h3>
                                <p style="font-size:13.5px;margin-top:6px;">${escapeHtml(r.summary)}</p>
                              </div>
                            </a>`
                          )
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }

              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:14px;margin-top:32px;padding-top:20px;border-top:1px solid var(--line);">
                ${prevArt ? `<a class="btn btn-ghost btn-sm" href="/docs/${escapeHtml(prevArt.slug)}">&larr; ${escapeHtml(prevArt.shortTitle)}</a>` : '<span></span>'}
                ${nextArt ? `<a class="btn btn-ghost btn-sm" href="/docs/${escapeHtml(nextArt.slug)}">${escapeHtml(nextArt.shortTitle)} &rarr;</a>` : '<span></span>'}
              </div>
            </article>

            <aside class="docs-aside">
              <div class="docs-nav-group">
                <div class="docs-nav-heading">On This Page</div>
                <ul class="docs-nav-list">
                  ${article.sections.map((s) => `<li><a href="#${escapeHtml(s.id)}">${escapeHtml(s.heading)}</a></li>`).join('')}
                </ul>
              </div>
              <div class="docs-nav-group">
                <div class="docs-nav-heading">All Documentation</div>
                <ul class="docs-nav-list">
                  ${PUBLIC_DOCS_ARTICLES.map(
                    (a) =>
                      `<li><a href="/docs/${escapeHtml(a.slug)}"${a.slug === article.slug ? ' aria-current="page"' : ''}>${escapeHtml(a.shortTitle)}</a></li>`
                  ).join('')}
                </ul>
              </div>
            </aside>
          </div>
        </section>`,
      });
    }

    // Documentation Hub Index (/docs)
    const categories = Array.from(new Set(PUBLIC_DOCS_ARTICLES.map((a) => a.category)));
    const breadcrumbs: BreadcrumbItem[] = [
      { name: 'Home', path: '/' },
      { name: 'Documentation', path: '/docs' },
    ];
    return renderPublicShell({
      title: 'Documentation Hub — Prob8 Technical Guides & Reference',
      description:
        'Comprehensive searchable technical documentation for Prob8: onboarding, 3,143-county sync schedule, underwriting formulas, 5-Vault Brain, compliance, affiliates, and MCP/OpenAPI.',
      origin,
      canonicalPath: '/docs',
      activeNav: 'docs',
      breadcrumbs,
      bodyHtml: `<section class="section">
        <div class="wrap">
          <p class="kicker">Public Technical Reference &middot; ${PUBLIC_DOCS_ARTICLES.length} Guides</p>
          <h1 style="font-size:clamp(2.2rem,4vw,3.3rem);margin-bottom:14px;">Prob8 Documentation Hub</h1>
          <p class="hero-lead" style="margin-bottom:28px;">
            Every architecture detail, underwriting formula, compliance rule, and affiliate specification grounded directly in Prob8’s codebase.
          </p>

          <div class="docs-layout">
            <aside class="docs-aside" style="top:88px;">
              <div class="form-field">
                <label class="form-label" for="doc-search"><span>Search documentation</span></label>
                <input id="doc-search" class="form-input" type="search" placeholder="Filter by topic or keyword…" />
              </div>
              <div class="docs-nav-group">
                <div class="docs-nav-heading">Filter by Category</div>
                <div style="display:grid;gap:4px;">
                  <button type="button" class="seg-btn active" data-doc-cat="all" style="text-align:left;">All Guides (${PUBLIC_DOCS_ARTICLES.length})</button>
                  ${categories
                    .map(
                      (cat) =>
                        `<button type="button" class="seg-btn" data-doc-cat="${escapeHtml(cat)}" style="text-align:left;">${escapeHtml(cat)}</button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="docs-nav-group" style="border-top:1px solid var(--line);padding-top:14px;">
                <div class="docs-nav-heading">Machine-Readable</div>
                <ul class="docs-nav-list">
                  <li><a href="/llms.txt">llms.txt (Concise Index)</a></li>
                  <li><a href="/llms-full.txt">llms-full.txt (Full Markdown)</a></li>
                  <li><a href="/api/openapi.json">OpenAPI 3.1 JSON</a></li>
                  <li><a href="/sitemap.xml">XML Sitemap</a></li>
                </ul>
              </div>
            </aside>

            <div>
              <div class="doc-card-list" id="doc-results">
                ${PUBLIC_DOCS_ARTICLES.map(
                  (a) => `<a class="doc-card" href="/docs/${escapeHtml(a.slug)}" data-cat="${escapeHtml(a.category)}" data-search="${escapeHtml((a.title + ' ' + a.summary + ' ' + a.category + ' ' + a.sections.map((s) => s.heading + ' ' + s.body).join(' ')).toLowerCase())}">
                    <div>
                      <div class="muted" style="font-size:12.5px;margin-bottom:8px;">${escapeHtml(a.category)} &middot; ${a.readMinutes} min read</div>
                      <h3>${escapeHtml(a.title)}</h3>
                      <p style="margin-top:8px;">${escapeHtml(a.summary)}</p>
                    </div>
                    <div class="accent-text" style="font-size:13.5px;font-weight:600;">Read guide &rarr;</div>
                  </a>`
                ).join('')}
              </div>
              <p id="doc-empty" class="muted" style="display:none;padding:32px 0;font-size:15px;">No documentation guides match that search query.</p>
            </div>
          </div>
        </div>
      </section>
      <script>
      (function() {
        var search = document.getElementById('doc-search');
        var cards = Array.prototype.slice.call(document.querySelectorAll('.doc-card[data-cat]'));
        var catBtns = Array.prototype.slice.call(document.querySelectorAll('[data-doc-cat]'));
        var empty = document.getElementById('doc-empty');
        var activeCat = 'all';

        // Support ?q= SearchAction query param from Google Sitelinks Searchbox
        var params = new URLSearchParams(window.location.search);
        if (params.get('q')) search.value = params.get('q');

        function apply() {
          var q = (search.value || '').trim().toLowerCase();
          var shown = 0;
          cards.forEach(function(c) {
            var matchCat = activeCat === 'all' || c.getAttribute('data-cat') === activeCat;
            var matchQ = !q || (c.getAttribute('data-search') || '').indexOf(q) !== -1;
            var ok = matchCat && matchQ;
            c.style.display = ok ? 'flex' : 'none';
            if (ok) shown++;
          });
          empty.style.display = shown === 0 ? 'block' : 'none';
        }
        search.addEventListener('input', apply);
        catBtns.forEach(function(btn) {
          btn.addEventListener('click', function() {
            activeCat = btn.getAttribute('data-doc-cat');
            catBtns.forEach(function(b) { b.classList.toggle('active', b === btn); });
            apply();
          });
        });
        apply();
      })();
      </script>`,
    });
  }

  // =========================================================================
  // ABOUT (/about)
  // =========================================================================
  if (route === 'about') {
    const breadcrumbs: BreadcrumbItem[] = [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ];
    return renderPublicShell({
      title: 'About & Mission — Prob8',
      description:
        'Why Prob8 builds self-hosted, transparent nationwide probate real estate infrastructure without credit traps or black-box SaaS bloat.',
      origin,
      canonicalPath: '/about',
      activeNav: 'about',
      breadcrumbs,
      bodyHtml: `<section class="section">
        <div class="wrap split-2">
          <div>
            <p class="kicker">Our Mission</p>
            <h1 style="font-size:clamp(2.2rem,3.8vw,3.2rem);">Built for disciplined investors who read the docket before making the offer.</h1>
          </div>
          <div style="display:grid;gap:18px;font-size:16px;line-height:1.7;">
            <p>Legacy real estate investor platforms grew by stacking metered skip-trace fees, recycling month-old CSV lists, and hiding basic cancellation behind retention phone calls.</p>
            <p>Prob8 was engineered from first principles as a self-hosted operational system: nationwide 3,143-county coverage, twice-daily staggered courthouse syncs, condition-stratified underwriting math, and transparent 51-jurisdiction compliance rules built into every workflow.</p>
            <div class="cta-row" style="margin-top:10px;">
              <a class="btn btn-primary" href="/workspace/init">Create Account</a>
              <a class="btn btn-ghost" href="/features">Compare vs. Top 10</a>
            </div>
          </div>
        </div>
      </section>
      <section class="section section-last" data-reveal>
        <div class="wrap chapter-grid">
          <div class="chapter-item">
            <span class="chapter-num">01</span>
            <h3>Public-record precision</h3>
            <p>Every record distinguishes decedent, executor, probate case number, filing date, and sync timestamp—never pretending software replaces independent due diligence.</p>
          </div>
          <div class="chapter-item">
            <span class="chapter-num">02</span>
            <h3>Aligned billing incentives</h3>
            <p>Zero per-click credit traps, zero launch promo confusion, and instant self-serve pause or cancellation directly in your account settings.</p>
          </div>
        </div>
      </section>`,
    });
  }

  // =========================================================================
  // CONTACT (/contact)
  // =========================================================================
  if (route === 'contact') {
    const breadcrumbs: BreadcrumbItem[] = [
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ];
    return renderPublicShell({
      title: 'Contact & Support — Prob8',
      description:
        'Reach the Prob8 team regarding county coverage, billing transparency, state compliance notices, affiliate partnerships, or data suppression requests.',
      origin,
      canonicalPath: '/contact',
      activeNav: 'contact',
      breadcrumbs,
      bodyHtml: `<section class="section section-last">
        <div class="wrap split-2">
          <div>
            <p class="kicker">Contact &amp; Support</p>
            <h1 style="font-size:clamp(2.1rem,3.6vw,3.1rem);margin-bottom:16px;">Talk directly with the team operating Prob8.</h1>
            <p class="muted" style="font-size:16px;max-width:48ch;line-height:1.65;">
              Questions about county coverage, billing, state compliance notices, affiliate payouts, or data suppression requests route straight into our tracked support desk.
            </p>
          </div>
          <div class="sheet">
            <form id="contact-form" novalidate>
              <div class="form-field">
                <label class="form-label" for="c-name"><span>Full Name</span></label>
                <input id="c-name" name="name" class="form-input" type="text" required placeholder="Alex Rivera" />
              </div>
              <div class="form-field">
                <label class="form-label" for="c-email"><span>Email Address</span></label>
                <input id="c-email" name="email" class="form-input" type="email" required placeholder="you@company.com" />
              </div>
              <div class="form-field">
                <label class="form-label" for="c-subject"><span>Topic</span></label>
                <select id="c-subject" name="category" class="form-select">
                  <option value="general">General Question</option>
                  <option value="billing_support">Billing &amp; Pricing</option>
                  <option value="feature_suggestion">Feature Request</option>
                  <option value="bug_report">Technical Issue</option>
                </select>
              </div>
              <div class="form-field">
                <label class="form-label" for="c-msg"><span>Message</span></label>
                <textarea id="c-msg" name="message" class="form-textarea" required placeholder="How can we help?"></textarea>
              </div>
              <button type="submit" class="btn btn-primary" id="c-submit">Send Inquiry</button>
              <div id="c-err" class="alert-box err" role="alert"></div>
              <div id="c-ok" class="alert-box ok" role="status"></div>
            </form>
          </div>
        </div>
      </section>
      <script>
      (function(){
        var form = document.getElementById('contact-form');
        var err = document.getElementById('c-err');
        var ok = document.getElementById('c-ok');
        var btn = document.getElementById('c-submit');
        form.addEventListener('submit', async function(e){
          e.preventDefault();
          err.style.display='none'; ok.style.display='none';
          var name = document.getElementById('c-name').value.trim();
          var email = document.getElementById('c-email').value.trim();
          var category = document.getElementById('c-subject').value;
          var message = document.getElementById('c-msg').value.trim();
          if (!name || !email || email.indexOf('@') === -1 || message.length < 10) {
            err.textContent = 'Provide your name, a valid email address, and a message (10+ characters).';
            err.style.display = 'block';
            return;
          }
          btn.disabled = true;
          try {
            var res = await fetch('/api/public/contact', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: name, email: email, category: category, message: message })
            });
            var data = await res.json();
            if (!res.ok || !data.ok) {
              err.textContent = data.error || 'Could not submit inquiry.';
              err.style.display = 'block';
            } else {
              ok.textContent = 'Inquiry logged (Ticket ' + data.ticketId + '). Our team will respond via email.';
              ok.style.display = 'block';
              form.reset();
            }
          } catch (ex) {
            err.textContent = 'Network error submitting inquiry. Please try again.';
            err.style.display = 'block';
          } finally {
            btn.disabled = false;
          }
        });
      })();
      </script>`,
    });
  }

  // =========================================================================
  // LEGAL SUITE (/legal, /legal/privacy, /legal/terms, /legal/security)
  // =========================================================================
  if (route === 'legal' || route === 'privacy' || route === 'terms' || route === 'security') {
    const subMeta: Record<'legal' | 'privacy' | 'terms' | 'security', { title: string; heading: string; crumb: string; path: string; body: string }> = {
      legal: {
        title: 'Legal & Disclosures Hub — Prob8',
        heading: 'Legal, Privacy & Security Architecture',
        crumb: 'Legal',
        path: '/legal',
        body: `<p style="font-size:16px;max-width:72ch;">Prob8 is a real estate research and workflow software platform provided on an as-is, as-available basis. Nothing published by Prob8 constitutes legal, appraisal, brokerage, investment, or tax advice.</p>
        <div class="doc-card-list" style="margin-top:28px;">
          <a class="doc-card" href="/legal/privacy"><div><h3>Privacy Policy</h3><p style="margin-top:6px;">Data handling, state privacy statutes, and self-serve DSAR export/deletion.</p></div></a>
          <a class="doc-card" href="/legal/terms"><div><h3>Terms of Service</h3><p style="margin-top:6px;">AS-IS disclaimers, independent due diligence covenant, and TCPA responsibility.</p></div></a>
          <a class="doc-card" href="/legal/security"><div><h3>Security &amp; Compliance</h3><p style="margin-top:6px;">scrypt password hashing, TOTP 2FA, zero card custody, and BFF isolation.</p></div></a>
          <a class="doc-card" href="/docs/state-compliance"><div><h3>51-State Compliance Guide</h3><p style="margin-top:6px;">State-by-state curfews, bereavement buffers, and wholesaling notices.</p></div></a>
        </div>`,
      },
      privacy: {
        title: 'Privacy Policy — Prob8',
        heading: 'Privacy Policy & State Data Rights',
        crumb: 'Privacy Policy',
        path: '/legal/privacy',
        body: `<div class="doc-prose">
          <section><h2>Scope &amp; Public Records</h2><p>Prob8 indexes public-record probate filings alongside user-submitted workspace data. Personal information collected for account administration is never sold to data brokers.</p></section>
          <section><h2>51-Jurisdiction Privacy Frameworks</h2><p>Prob8 supports self-serve export, account deletion, Do-Not-Sell/Share opt-out, and suppression requests aligned with CCPA/CPRA, TDPSA, CPA, CTDPA, VCDPA, UCPA, OCPA, MTCDPA, FDBR, NJDPA, NY SHIELD, and state biometric statutes.</p></section>
          <section><h2>Contact for Privacy Requests</h2><p>Submit suppression or DSAR inquiries inside account Settings or via the <a href="/contact" class="accent-text">public contact form</a>.</p></section>
        </div>`,
      },
      terms: {
        title: 'Terms of Service — Prob8',
        heading: 'Terms of Service & Independent Due Diligence',
        crumb: 'Terms of Service',
        path: '/legal/terms',
        body: `<div class="doc-prose">
          <section><h2>AS-IS Software Warranty Disclaimer</h2><p>Prob8 provides software tools on an AS-IS, AS-AVAILABLE basis with no guarantee of docket completeness, valuation accuracy, phone accuracy, or uninterrupted availability. Users carry sole responsibility for independent verification and title review.</p></section>
          <section><h2>Outreach &amp; TCPA Compliance</h2><p>Users warrant full compliance with federal TCPA, National/State DNC lists, CAN-SPAM, Fair Housing laws, and state-specific wholesaling/equitable-interest disclosure statutes before initiating outreach.</p></section>
          <section><h2>Billing &amp; Cancellation</h2><p>Pro subscriptions renew according to the locked plan rate recorded on your profile while active. Cancelling releases prior early-adopter rate locks; returning later bills at the prevailing public rate. Self-serve cancellation and pause controls operate without phone-call barriers.</p></section>
        </div>`,
      },
      security: {
        title: 'Security & Compliance — Prob8',
        heading: 'Security Architecture & Data Protection',
        crumb: 'Security & Compliance',
        path: '/legal/security',
        body: `<div class="doc-prose">
          <section><h2>Authentication &amp; Session Security</h2><p>Passwords are stored with salted scrypt hashes. Active sessions use signed HttpOnly cookies with rotating refresh tokens, optional TOTP 2FA, single-use recovery codes, and rate-limited endpoints.</p></section>
          <section><h2>Zero Card Custody &amp; Audit Logging</h2><p>Prob8 rejects payloads containing raw card numbers, CVVs, or bank account numbers. Hosted payment adapters isolate financial credentials, while sensitive actions append to an immutable audit log.</p></section>
          <section><h2>Dual-Surface Isolation</h2><p>Public marketing HTML and documentation contain zero private application bundles, server underwriting math, or admin consoles. Private app routes enforce Cache-Control: no-store, private and X-Robots-Tag: noindex, nofollow.</p></section>
        </div>`,
      },
    };
    const m = subMeta[route];
    const breadcrumbs: BreadcrumbItem[] =
      route === 'legal'
        ? [{ name: 'Home', path: '/' }, { name: 'Legal', path: '/legal' }]
        : [
            { name: 'Home', path: '/' },
            { name: 'Legal', path: '/legal' },
            { name: m.crumb, path: m.path },
          ];
    return renderPublicShell({
      title: m.title,
      description: `${m.heading} for Prob8 nationwide probate real estate software.`,
      origin,
      canonicalPath: m.path,
      activeNav: '',
      breadcrumbs,
      bodyHtml: `<section class="section section-last">
        <div class="wrap">
          <p class="kicker">Legal Suite &middot; Updated ${PUBLIC_LAST_UPDATED}</p>
          <h1 style="font-size:clamp(2.1rem,3.6vw,3rem);margin-bottom:24px;">${escapeHtml(m.heading)}</h1>
          ${m.body}
        </div>
      </section>`,
    });
  }

  // =========================================================================
  // UNLISTED WORKSPACE ONBOARDING (/workspace/init) & PROTECTED /login ALIAS
  // =========================================================================
  if (route === 'workspace_init' || route === 'login') {
    const nextUrl = safeNextPath(options?.next);
    const initialMode = options?.mode === 'signup' || route === 'workspace_init' ? 'signup' : 'signin';
    return renderPublicShell({
      title: route === 'workspace_init' ? 'Initialize Workspace — Prob8' : 'Sign In — Prob8',
      description: 'Private workspace onboarding and authentication portal.',
      origin,
      canonicalPath: route === 'workspace_init' ? '/workspace/init' : '/login',
      activeNav: '',
      noIndex: true,
      bodyHtml: `<section class="section section-last">
        <div class="wrap split-2" style="align-items:start;">
          <div>
            <p class="kicker">Workspace Initialization</p>
            <h1 style="font-size:clamp(2rem,3.4vw,2.9rem);margin-bottom:16px;">Create your account or sign in to Prob8.</h1>
            <p class="muted" style="font-size:15.5px;max-width:48ch;margin-bottom:24px;">
              This onboarding route is unlisted and excluded from public search indexing. Declare your primary US Home State during signup so map framing and statutory compliance load localized automatically.
            </p>
            <div class="chapter-grid" style="grid-template-columns:1fr;">
              <div class="chapter-item" style="padding:18px 22px;">
                <span class="chapter-num">01</span>
                <h3 style="font-size:16px;margin-bottom:4px;">Create credentials</h3>
                <p style="font-size:13.5px;">Start free with 10 unlocked dossiers per county nationwide.</p>
              </div>
              <div class="chapter-item" style="padding:18px 22px;">
                <span class="chapter-num">02</span>
                <h3 style="font-size:16px;margin-bottom:4px;">Install desktop or mobile PWA</h3>
                <p style="font-size:13.5px;">Use in any modern browser or install via Add to Home Screen for offline pipeline access.</p>
              </div>
            </div>
          </div>

          <div class="sheet">
            <div class="seg-tabs" style="margin-bottom:20px;" role="tablist">
              <button type="button" class="seg-btn${initialMode === 'signup' ? ' active' : ''}" id="tab-signup" role="tab">Create Account</button>
              <button type="button" class="seg-btn${initialMode === 'signin' ? ' active' : ''}" id="tab-signin" role="tab">Sign In</button>
            </div>
            <form id="auth-form" novalidate>
              <div class="form-field" id="field-name" style="${initialMode === 'signup' ? '' : 'display:none;'}">
                <label class="form-label" for="a-name"><span>Full Name</span></label>
                <input id="a-name" class="form-input" type="text" placeholder="Jordan Taylor" />
              </div>
              <div class="form-field" id="field-state" style="${initialMode === 'signup' ? '' : 'display:none;'}">
                <label class="form-label" for="a-state"><span>Home Operating State (2-letter code)</span></label>
                <input id="a-state" class="form-input" type="text" maxlength="2" value="OH" placeholder="OH" />
              </div>
              <div class="form-field">
                <label class="form-label" for="a-email"><span>Email Address</span></label>
                <input id="a-email" class="form-input" type="email" required placeholder="investor@company.com" />
              </div>
              <div class="form-field">
                <label class="form-label" for="a-pass"><span>Password</span></label>
                <input id="a-pass" class="form-input" type="password" required placeholder="12+ characters, mixed case & symbol" />
              </div>
              <button type="submit" class="btn btn-primary" id="a-submit" style="width:100%;">
                ${initialMode === 'signup' ? 'Create Workspace' : 'Sign In to Workspace'}
              </button>
              <div id="a-err" class="alert-box err" role="alert"></div>
            </form>
          </div>
        </div>
      </section>
      <script>
      (function(){
        var mode = ${JSON.stringify(initialMode)};
        var nextUrl = ${JSON.stringify(nextUrl)};
        var tabUp = document.getElementById('tab-signup');
        var tabIn = document.getElementById('tab-signin');
        var fName = document.getElementById('field-name');
        var fState = document.getElementById('field-state');
        var btn = document.getElementById('a-submit');
        var err = document.getElementById('a-err');

        function setMode(m) {
          mode = m;
          tabUp.classList.toggle('active', m === 'signup');
          tabIn.classList.toggle('active', m === 'signin');
          fName.style.display = m === 'signup' ? '' : 'none';
          fState.style.display = m === 'signup' ? '' : 'none';
          btn.textContent = m === 'signup' ? 'Create Workspace' : 'Sign In to Workspace';
          err.style.display = 'none';
        }
        tabUp.addEventListener('click', function() { setMode('signup'); });
        tabIn.addEventListener('click', function() { setMode('signin'); });

        document.getElementById('auth-form').addEventListener('submit', async function(e) {
          e.preventDefault();
          err.style.display = 'none';
          btn.disabled = true;
          try {
            var email = document.getElementById('a-email').value.trim();
            var password = document.getElementById('a-pass').value;
            var payload = mode === 'signup'
              ? {
                  fullName: document.getElementById('a-name').value.trim(),
                  email: email,
                  password: password,
                  homeState: (document.getElementById('a-state').value || 'OH').trim().toUpperCase(),
                  acceptedStateTerms: true
                }
              : { email: email, password: password };
            var res = await fetch(mode === 'signup' ? '/api/auth/register' : '/api/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            var data = await res.json();
            if (!res.ok || !data.ok) {
              err.textContent = data.error || 'Authentication failed. Check your details.';
              err.style.display = 'block';
              return;
            }
            window.location.href = nextUrl || '/app';
          } catch (ex) {
            err.textContent = 'Network error. Please retry.';
            err.style.display = 'block';
          } finally {
            btn.disabled = false;
          }
        });
      })();
      </script>`,
    });
  }

  // =========================================================================
  // CUSTOM BLUEPRINT 404
  // =========================================================================
  return renderPublicShell({
    title: 'Page Not Found (404) — Prob8',
    description: 'The requested page could not be found on Prob8.',
    origin,
    canonicalPath: options?.path || '/404',
    activeNav: '',
    noIndex: true,
    bodyHtml: `<section class="section section-last">
      <div class="wrap" style="text-align:center;max-width:620px;padding:48px 0;">
        <p class="mono accent-text" style="font-size:15px;margin-bottom:12px;">HTTP 404</p>
        <h1 style="font-size:clamp(2.2rem,4vw,3.1rem);margin-bottom:16px;">Coordinates not found on this blueprint.</h1>
        <p class="muted" style="font-size:16px;margin-bottom:28px;">
          The requested path does not match an active public page. Return to the overview or browse the documentation hub.
        </p>
        <div class="cta-row" style="justify-content:center;margin-top:0;">
          <a class="btn btn-primary" href="/">Return Home</a>
          <a class="btn btn-ghost" href="/docs">Open Documentation</a>
        </div>
      </div>
    </section>`,
  });
}
