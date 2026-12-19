/**
 * Decoupled Public Website & Pre-Auth Entry Renderer (§2.5).
 *
 * Serves static/SSR HTML for /, /pricing, /docs, /legal, and /login with:
 * - Zero private investor app bundle references
 * - Zero admin console bundle references
 * - Zero proprietary underwriting math, scoring formulas, or internal API schemas
 * - Zero hardcoded founder emails or credentials
 */

export type PublicPageRoute = 'home' | 'pricing' | 'docs' | 'legal' | 'login';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeNextPath(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '/app';
  const trimmed = raw.trim();
  if (
    trimmed.startsWith('/app') ||
    trimmed.startsWith('/affiliate') ||
    trimmed.startsWith('/internal-admin')
  ) {
    return trimmed;
  }
  return '/app';
}

const SHARED_HEAD_STYLE = `
  @font-face { font-family: "DM Sans"; font-style: normal; font-weight: 400; font-display: swap; src: url("/fonts/dm-sans-latin-400-normal.woff2") format("woff2"); }
  @font-face { font-family: "DM Sans"; font-style: normal; font-weight: 500; font-display: swap; src: url("/fonts/dm-sans-latin-500-normal.woff2") format("woff2"); }
  @font-face { font-family: "DM Sans"; font-style: normal; font-weight: 700; font-display: swap; src: url("/fonts/dm-sans-latin-700-normal.woff2") format("woff2"); }
  @font-face { font-family: "Plus Jakarta Sans"; font-style: normal; font-weight: 700; font-display: swap; src: url("/fonts/plus-jakarta-sans-latin-700-normal.woff2") format("woff2"); }
  @font-face { font-family: "Plus Jakarta Sans"; font-style: normal; font-weight: 800; font-display: swap; src: url("/fonts/plus-jakarta-sans-latin-800-normal.woff2") format("woff2"); }
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "DM Sans", ui-sans-serif, system-ui, sans-serif; background: #050911; color: #f8fafc; line-height: 1.55; }
  h1, h2, h3 { font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif; margin: 0; letter-spacing: -0.02em; }
  a { color: inherit; text-decoration: none; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 0 24px; }
  .nav { display: flex; align-items: center; justify-content: space-between; padding: 18px 0; border-bottom: 1px solid #172a46; }
  .brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 800; font-size: 20px; letter-spacing: -0.03em; }
  .brand-mark { display: inline-flex; width: 32px; height: 32px; border-radius: 10px; background: linear-gradient(135deg, #0b6b56, #4ecba8); color: #050911; align-items: center; justify-content: center; font-weight: 800; font-size: 15px; }
  .nav-links { display: flex; align-items: center; gap: 20px; font-size: 14px; color: #cbd5e1; }
  .nav-links a:hover { color: #8df4d6; }
  .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 18px; border-radius: 10px; font-size: 14px; font-weight: 700; cursor: pointer; border: 1px solid transparent; transition: background 150ms, border-color 150ms; }
  .btn-primary { background: #0b6b56; color: #ffffff; }
  .btn-primary:hover { background: #0d8268; }
  .btn-outline { background: #08101c; border-color: #1f3657; color: #e2e8f0; }
  .btn-outline:hover { border-color: #4ecba8; color: #8df4d6; }
  .hero { padding: 72px 0 48px; }
  .eyebrow { color: #4ecba8; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 16px; }
  .hero h1 { font-size: clamp(36px, 5vw, 56px); line-height: 1.06; max-width: 780px; }
  .hero p { font-size: 18px; color: #94a3b8; max-width: 640px; margin: 20px 0 32px; }
  .cta-row { display: flex; flex-wrap: wrap; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; margin: 40px 0; }
  .card { background: #08101c; border: 1px solid #172a46; border-radius: 16px; padding: 24px; }
  .card h3 { font-size: 17px; margin-bottom: 8px; color: #f8fafc; }
  .card p { font-size: 14px; color: #94a3b8; margin: 0; }
  .footer { margin-top: 72px; border-top: 1px solid #172a46; padding: 28px 0; font-size: 13px; color: #64748b; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; }
  .price { font-size: 40px; font-weight: 800; margin: 12px 0 4px; color: #ffffff; }
  .muted { color: #94a3b8; font-size: 14px; }
  .auth-box { max-width: 440px; margin: 48px auto; background: #08101c; border: 1px solid #172a46; border-radius: 20px; padding: 28px; }
  .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 20px; background: #050911; padding: 4px; border-radius: 12px; border: 1px solid #172a46; }
  .tab { padding: 8px; border-radius: 9px; border: 0; background: transparent; color: #94a3b8; font-weight: 700; cursor: pointer; font-size: 13px; }
  .tab.active { background: #0b6b56; color: #ffffff; }
  label { display: block; font-size: 12px; font-weight: 700; color: #cbd5e1; margin: 12px 0 6px; }
  input, select { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid #1f3657; background: #050911; color: #ffffff; font-size: 14px; }
  input:focus, select:focus { outline: none; border-color: #4ecba8; }
  .err { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: rgba(239,68,68,0.12); border: 1px solid rgba(239,68,68,0.35); color: #fca5a5; font-size: 13px; display: none; }
  .ok { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: rgba(78,203,168,0.12); border: 1px solid rgba(78,203,168,0.4); color: #8df4d6; font-size: 13px; display: none; }
  @media (max-width: 720px) { .nav { flex-wrap: wrap; gap: 12px; } .nav-links { flex-wrap: wrap; gap: 12px; } }
`;

function renderShell(title: string, description: string, bodyHtml: string, robots = 'index, follow'): string {
  return `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="${escapeHtml(robots)}" />
    <meta name="theme-color" content="#08101C" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <style>${SHARED_HEAD_STYLE}</style>
  </head>
  <body>
    <div class="wrap">
      <header class="nav">
        <a class="brand" href="/">
          <span class="brand-mark">P8</span>
          <span>Prob8</span>
        </a>
        <nav class="nav-links" aria-label="Primary">
          <a href="/pricing">Pricing</a>
          <a href="/docs">Documentation</a>
          <a href="/legal">Legal</a>
          <a href="/affiliate">Affiliate Portal</a>
          <a class="btn btn-primary" href="/login?next=%2Fapp">Sign In / Launch App</a>
        </nav>
      </header>
      <main>${bodyHtml}</main>
      <footer class="footer">
        <div>&copy; ${new Date().getFullYear()} Prob8. Nationwide Probate Real Estate Intelligence.</div>
        <div style="display:flex;gap:16px;">
          <a href="/pricing">Pricing</a>
          <a href="/docs">Docs</a>
          <a href="/legal">Disclosures &amp; Terms</a>
          <a href="/login">Member Login</a>
        </div>
      </footer>
    </div>
  </body>
</html>`;
}

export function renderPublicSitePage(route: PublicPageRoute, options?: { next?: string; mode?: string }): string {
  if (route === 'pricing') {
    return renderShell(
      'Pricing — Prob8 Nationwide Probate Intelligence',
      'Simple, transparent plans for probate real estate investors: $0 Free Tier and Early Adopter Pro ($199/mo up to 1,000 paid members, then $299/mo).',
      `<section class="hero">
        <div class="eyebrow">Transparent Autonomous Pricing</div>
        <h1>Nationwide probate coverage without per-click credit traps.</h1>
        <p>Start free with 10 dossiers per county or lock the Early Adopter Pro rate while seats remain out of 1,000 paid members. Canceling and returning forfeits a prior grandfathered lock.</p>
      </section>
      <!-- PROB8_AUTONOMOUS_PRICING_HOOK -->
      <section class="grid" id="prob8-pricing-hook" data-pricing-hook="true">
        <div class="card">
          <h3>Free Tier</h3>
          <div class="price">$0</div>
          <p class="muted">Forever free · No card required</p>
          <p style="margin-top:16px;">Up to 10 probate dossiers per county, interactive map search, core CRM pipeline, and localized compliance disclosures.</p>
          <div style="margin-top:24px;"><a class="btn btn-outline" href="/login?mode=signup&amp;next=%2Fapp">Create Free Account</a></div>
        </div>
        <div class="card" style="border-color:#0b6b56;">
          <h3 id="p8-pro-heading">Prob8 Pro (Early Adopter)</h3>
          <div class="price"><span id="p8-pro-price">$199</span><span style="font-size:16px;font-weight:500;color:#94a3b8;">/mo</span></div>
          <p class="muted" id="p8-pro-sub">Locked rate for the first 1,000 paid members · <span id="p8-slots-left">1,000</span> early-adopter slots left</p>
          <p class="muted" id="p8-annual-line" style="margin-top:6px;">Optional annual billing (2 months free): $1,990/yr</p>
          <p style="margin-top:14px;">Unlimited 3,143-county probate filings, 8x daily staggered timezone syncs, server-side underwriting, field routing, and Buy-Box alerts. Zero $20 launch discounts; full transparent pricing.</p>
          <div style="margin-top:24px;"><a class="btn btn-primary" href="/login?mode=signup&amp;next=%2Fapp">Start with Prob8</a></div>
        </div>
      </section>
      <script>
        (function () {
          fetch('/api/public/pricing', { cache: 'no-store' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
              if (!d || !d.ok) return;
              var priceEl = document.getElementById('p8-pro-price');
              var headingEl = document.getElementById('p8-pro-heading');
              var subEl = document.getElementById('p8-pro-sub');
              var annualEl = document.getElementById('p8-annual-line');
              if (priceEl) priceEl.textContent = '$' + Number(d.proMonthlyUsd).toFixed(0);
              if (headingEl) headingEl.textContent = d.earlyAdopterActive ? 'Prob8 Pro (Early Adopter)' : 'Prob8 Pro (Standard)';
              if (subEl) {
                subEl.textContent = d.earlyAdopterActive
                  ? 'Locked rate for the first ' + Number(d.earlyAdopterCap).toLocaleString() + ' paid members · ' + Number(d.earlyAdopterRemaining).toLocaleString() + ' slots left'
                  : 'Standard Pro rate (Early Adopter cap of ' + Number(d.earlyAdopterCap).toLocaleString() + ' reached)';
              }
              if (annualEl) {
                annualEl.textContent = 'Optional annual billing (2 months free): $' + Number(d.proAnnualUsd).toLocaleString() + '/yr (save $' + Number(d.proAnnualSavingsUsd).toLocaleString() + ')';
              }
            })
            .catch(function () {});
        })();
      </script>`
    );
  }

  if (route === 'docs') {
    return renderShell(
      'Documentation — Prob8 Platform Overview',
      'Learn how Prob8 tracks active probate filings across all 3,143 US counties with twice-daily timezone syncs and compliance guardrails.',
      `<section class="hero">
        <div class="eyebrow">Documentation</div>
        <h1>Built for disciplined probate investors across all 50 states &amp; DC.</h1>
        <p>Sign in to access full interactive guides, workflow manuals, and API documentation inside your workspace.</p>
      </section>
      <section class="grid">
        <div class="card">
          <h3>Courthouse Sync Schedule</h3>
          <p>Twice-daily weekday synchronization at 11:00 AM and 4:00 PM across ET, CT, MT, and PT timezones (8 staggered daily updates).</p>
        </div>
        <div class="card">
          <h3>Compliance &amp; Privacy</h3>
          <p>Jurisdiction-aware disclosures covering all 50 states and Washington, D.C., plus self-serve privacy export and opt-out controls.</p>
        </div>
        <div class="card">
          <h3>Server-Protected Engine</h3>
          <p>All proprietary calculations, scoring, and route planning run behind authenticated server endpoints to protect workspace integrity.</p>
        </div>
      </section>`
    );
  }

  if (route === 'legal') {
    return renderShell(
      'Legal & Disclosures — Prob8',
      'Prob8 Terms of Service, As-Is data disclaimer, and 51-jurisdiction compliance overview.',
      `<section class="hero">
        <div class="eyebrow">Legal &amp; Compliance</div>
        <h1>Terms of Service &amp; Public-Record Disclaimer.</h1>
        <p>Prob8 is a software research and workflow tool—not legal, appraisal, brokerage, financial, or tax advice.</p>
      </section>
      <section class="grid">
        <div class="card">
          <h3>As-Is Public Record Tool</h3>
          <p>Prob8 aggregates public courthouse filings and property reference records on an as-is, as-available basis. Users bear 100% responsibility for independent due diligence before making offers or contacting any party.</p>
        </div>
        <div class="card">
          <h3>Outreach Compliance</h3>
          <p>Users are solely responsible for compliance with federal TCPA, state mini-TCPAs, Do-Not-Call registries, bereavement sensitivities, and state wholesaling disclosures.</p>
        </div>
      </section>`
    );
  }

  if (route === 'login') {
    const nextUrl = safeNextPath(options?.next);
    const initialMode = options?.mode === 'signup' ? 'signup' : 'signin';
    return renderShell(
      'Sign In — Prob8',
      'Authenticate to access your private Prob8 investor workspace, affiliate portal, or executive console.',
      `<section class="auth-box" aria-labelledby="auth-heading">
        <h1 id="auth-heading" style="font-size:26px;margin-bottom:6px;">Access Prob8</h1>
        <p class="muted" style="margin:0 0 18px;">True Real-Time &middot; Multiple Daily Courthouse Syncs across 3,143 US counties.</p>
        <div class="tabs" role="tablist">
          <button type="button" class="tab ${initialMode === 'signin' ? 'active' : ''}" id="tab-signin" role="tab">Sign In</button>
          <button type="button" class="tab ${initialMode === 'signup' ? 'active' : ''}" id="tab-signup" role="tab">Create Account</button>
        </div>
        <form id="auth-form" autocomplete="on">
          <div id="signup-fields" style="display:${initialMode === 'signup' ? 'block' : 'none'};">
            <label for="fullName">Full Name</label>
            <input id="fullName" name="fullName" type="text" placeholder="Alex Rivera" />
            <label for="homeState">Primary US Home State</label>
            <select id="homeState" name="homeState">
              <option value="AL">Alabama</option><option value="AK">Alaska</option><option value="AZ">Arizona</option>
              <option value="AR">Arkansas</option><option value="CA">California</option><option value="CO">Colorado</option>
              <option value="CT">Connecticut</option><option value="DE">Delaware</option><option value="DC">District of Columbia</option>
              <option value="FL">Florida</option><option value="GA">Georgia</option><option value="HI">Hawaii</option>
              <option value="ID">Idaho</option><option value="IL">Illinois</option><option value="IN">Indiana</option>
              <option value="IA">Iowa</option><option value="KS">Kansas</option><option value="KY">Kentucky</option>
              <option value="LA">Louisiana</option><option value="ME">Maine</option><option value="MD">Maryland</option>
              <option value="MA">Massachusetts</option><option value="MI">Michigan</option><option value="MN">Minnesota</option>
              <option value="MS">Mississippi</option><option value="MO">Missouri</option><option value="MT">Montana</option>
              <option value="NE">Nebraska</option><option value="NV">Nevada</option><option value="NH">New Hampshire</option>
              <option value="NJ">New Jersey</option><option value="NM">New Mexico</option><option value="NY">New York</option>
              <option value="NC">North Carolina</option><option value="ND">North Dakota</option><option value="OH" selected>Ohio</option>
              <option value="OK">Oklahoma</option><option value="OR">Oregon</option><option value="PA">Pennsylvania</option>
              <option value="RI">Rhode Island</option><option value="SC">South Carolina</option><option value="SD">South Dakota</option>
              <option value="TN">Tennessee</option><option value="TX">Texas</option><option value="UT">Utah</option>
              <option value="VT">Vermont</option><option value="VA">Virginia</option><option value="WA">Washington</option>
              <option value="WV">West Virginia</option><option value="WI">Wisconsin</option><option value="WY">Wyoming</option>
            </select>
          </div>
          <label for="email">Email</label>
          <input id="email" name="email" type="email" required placeholder="you@company.com" />
          <label for="password">Password</label>
          <input id="password" name="password" type="password" required minlength="8" placeholder="Minimum 8 characters" />
          <div id="mfa-wrap" style="display:none;">
            <label for="totpCode">2FA Authenticator / Recovery Code</label>
            <input id="totpCode" name="totpCode" type="text" placeholder="6-digit code" />
          </div>
          <div id="compliance-wrap" style="display:${initialMode === 'signup' ? 'block' : 'none'};margin-top:14px;">
            <label style="display:flex;align-items:flex-start;gap:8px;font-weight:500;margin:0;cursor:pointer;">
              <input id="acceptedCompliance" type="checkbox" style="width:auto;margin-top:3px;" />
              <span>I agree to the <a href="/legal" style="color:#8df4d6;text-decoration:underline;">Terms of Service &amp; state compliance disclosures</a>.</span>
            </label>
          </div>
          <button type="submit" id="submit-btn" class="btn btn-primary" style="width:100%;margin-top:20px;">
            ${initialMode === 'signup' ? 'Create Account & Enter App' : 'Sign In'}
          </button>
          <div id="err-box" class="err" role="alert"></div>
          <div id="ok-box" class="ok" role="status"></div>
        </form>
      </section>
      <script>
        (function () {
          var mode = ${JSON.stringify(initialMode)};
          var nextUrl = ${JSON.stringify(nextUrl)};
          var tabIn = document.getElementById('tab-signin');
          var tabUp = document.getElementById('tab-signup');
          var signupFields = document.getElementById('signup-fields');
          var complianceWrap = document.getElementById('compliance-wrap');
          var mfaWrap = document.getElementById('mfa-wrap');
          var submitBtn = document.getElementById('submit-btn');
          var errBox = document.getElementById('err-box');
          var okBox = document.getElementById('ok-box');
          function setMode(m) {
            mode = m;
            tabIn.classList.toggle('active', m === 'signin');
            tabUp.classList.toggle('active', m === 'signup');
            signupFields.style.display = m === 'signup' ? 'block' : 'none';
            complianceWrap.style.display = m === 'signup' ? 'block' : 'none';
            submitBtn.textContent = m === 'signup' ? 'Create Account & Enter App' : 'Sign In';
            errBox.style.display = 'none';
          }
          tabIn.addEventListener('click', function () { setMode('signin'); });
          tabUp.addEventListener('click', function () { setMode('signup'); });
          document.getElementById('auth-form').addEventListener('submit', async function (e) {
            e.preventDefault();
            errBox.style.display = 'none';
            okBox.style.display = 'none';
            submitBtn.disabled = true;
            try {
              var email = document.getElementById('email').value.trim();
              var password = document.getElementById('password').value;
              var endpoint = mode === 'signup' ? '/api/auth/register' : '/api/auth/login';
              var payload = mode === 'signup'
                ? {
                    email: email,
                    password: password,
                    fullName: document.getElementById('fullName').value.trim(),
                    homeState: document.getElementById('homeState').value,
                    acceptedCompliance: document.getElementById('acceptedCompliance').checked,
                    referredByCode: new URLSearchParams(location.search).get('ref') || undefined
                  }
                : {
                    email: email,
                    password: password,
                    totpCode: document.getElementById('totpCode').value.trim() || undefined
                  };
              var resp = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
              });
              var data = await resp.json().catch(function () { return {}; });
              if (!resp.ok) {
                if (data.mfaRequired) mfaWrap.style.display = 'block';
                errBox.textContent = data.error || 'Authentication failed.';
                errBox.style.display = 'block';
                return;
              }
              okBox.textContent = 'Authenticated. Redirecting...';
              okBox.style.display = 'block';
              var target = nextUrl;
              if (nextUrl === '/internal-admin' && !(data.user && data.user.isAdmin)) {
                target = '/app';
              }
              location.href = target;
            } catch (err) {
              errBox.textContent = 'Network error. Please retry.';
              errBox.style.display = 'block';
            } finally {
              submitBtn.disabled = false;
            }
          });
        })();
      </script>`,
      'noindex, nofollow'
    );
  }

  return renderShell(
    'Prob8 — Nationwide Probate Real Estate Intelligence',
    'Search all 3,143 US counties for active probate estate filings with 8x daily staggered timezone courthouse syncs.',
    `<section class="hero">
      <div class="eyebrow">True Real-Time · Multiple Daily Courthouse Syncs</div>
      <h1>Nationwide probate real estate intelligence across all 3,143 US counties.</h1>
      <p>Track active probate filings, monitor courthouse docket updates across ET, CT, MT, and PT timezones, and manage your investor pipeline inside a protected workspace.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/login?mode=signup&amp;next=%2Fapp">Create Free Account</a>
        <a class="btn btn-outline" href="/login?next=%2Fapp">Sign In to Workspace</a>
        <a class="btn btn-outline" href="/pricing">View Pricing</a>
      </div>
    </section>
    <section class="grid">
      <div class="card">
        <h3>3,143 Counties Covered</h3>
        <p>All 50 US states and Washington, D.C. synchronized twice daily at 11:00 AM and 4:00 PM per local timezone.</p>
      </div>
      <div class="card">
        <h3>Verified Investor Workspace</h3>
        <p>All proprietary deal underwriting, scoring, and routing logic execute strictly behind authenticated server endpoints.</p>
      </div>
      <div class="card">
        <h3>Built-In Legal Guardrails</h3>
        <p>Localized state disclosures, privacy opt-out controls, and clear public-record due-diligence protections.</p>
      </div>
    </section>`
  );
}
