# Prob8 Exhaustive Full-Stack Audit & Verification Checklist (Temporary Master Reference)

**Audit Scope:** Full static code audit, dependency/build/typecheck verification, live Express/Vite server & security probing (`PORT=3108`), `tsx --test` automated test execution, and headless Chromium Playwright inspection across User UI (Desktop 1440×900 + Mobile 390×844) and Affiliate UI (`?portal=affiliate`, Desktop + Mobile).

---

## 0. Empirical Test, Build & Runtime Verification Results (Verified Failures & Gaps)

1. **NPM Dependency Resolution Conflict (`prob8/package.json`):**
   - Running `npm --prefix prob8 install` fails with `ERESOLVE`: `vite@8.4.4` requires `peerOptional esbuild@"^0.27.0 || ^0.28.0"` while `package.json` pins `"esbuild": "^0.25.0"`. Required `--legacy-peer-deps` to install `node_modules`.
   - **Required Fix:** Align `esbuild` version in `prob8/package.json` to `^0.28.0` (or remove redundant direct `esbuild` pin if handled by `vite`) so clean `npm install` succeeds with zero flags.
2. **TypeScript Compilation Fails (`tsc -p prob8/tsconfig.json --noEmit` -> 8 Errors):**
   - `src/components/AuthGateModal.tsx` lines `126, 150, 191, 527`: `acceptedStateTermsAt` does not exist on `RegisteredUserRecord` in `src/types.ts`.
   - `src/server/securityEngine.ts` line `329`: `ipAddress` does not exist on `SystemAuditLogRecord` in `src/types.ts`.
   - `src/server/securityEngine.ts` line `383`: `metadata` does not exist on `SystemErrorTelemetryRecord` in `src/types.ts`.
   - `vite.config.ts` line `33`: `esbuild.drop: string[]` fails `UserConfigExport` typing (`Drop[]`) in Vite 8.
3. **Production Build Completely Broken (`npm --prefix prob8 run build` -> Exit Code 1):**
   - Vite `8.4.4` / Rolldown rejects object form `build.rollupOptions.output.manualChunks`: `Invalid value for "output.manualChunks": the object form is not supported. Use "output.codeSplitting.groups" instead.`
   - Warns: `Both esbuild and oxc options were set. oxc options will be used and esbuild options will be ignored` and `__dirname` unsupported in `configLoader: 'native'` (use `import.meta.dirname`).
4. **Unit Tests (`tsx --test prob8/src/server/*.test.ts prob8/src/utils/*.test.ts`):**
   - `47 / 47` existing tests pass, **HOWEVER** coverage gaps are massive: zero unit/integration tests for `securityEngine.ts` (TOTP, HMAC sessions, rate limits), auth routes, RBAC/ABAC guards, 51-jurisdiction compliance engine, checkout/affiliate server attribution, `server.ts` API endpoints, or React flows.
5. **Live Browser & API Runtime Errors (`PORT=3108` + Headless Chromium):**
   - `POST /api/auth/session/issue` returns **`404 Not Found`** (logged as browser console error during Sign In & Account Creation in `AuthGateModal.tsx`).
   - `POST /api/telemetry/errors` returns **`404 Not Found`** (`ErrorBoundary.tsx` posts crashes to a nonexistent route).
   - `GET /api/auth/google/url`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt`, `/.well-known/mcp.json`, `/api/openapi.json` all return **`200 text/html`** (Vite SPA fallback HTML) instead of real JSON/XML/text manifests.
   - `GET /api/users` returns **`200 OK`** unauthenticated, leaking `founder-admin-001` (`busapower07@gmail.com`) and registered user records to anonymous callers.
   - `GET /api/affiliates` returns **`200 OK`** unauthenticated.
   - `POST /api/county-sync` accepts a spoofed `x-prob8-admin-email: busapower07@gmail.com` header (`HTTP 200`) with zero cryptographic session token.
   - `GET /api/workspace/bootstrap` and `POST /api/probate/search` execute automatically **before user login** on initial page load.
   - `Continue with Google OAuth` fails with configuration message and falls back to mock logic (`google.investor@prob8.app`) instead of working built-in authentication.
   - `StateOnboardingModal.tsx` exists on disk but is **never imported or rendered** in `App.tsx`.
   - `Indexed Records: 0` on fresh boot: Discover screen shows `"No Properties Found In This View"` (`Visible Pins: 0`) because properties live only in RAM unless an external Supabase DB or manual CSV upload runs.
   - `Field Route` navigation route is absent (`NOT_FOUND` in navigation drawer audit).
   - Starting `server.ts` outside `prob8/` fails Vite root resolution because `createViteServer` omits `root: __dirname`.

---

## 1. Two Completely Separate User Interfaces (User App UI vs. Affiliate Partner UI)

Currently `AffiliatePortalView.tsx` lives inside the same React bundle/shell (`App.tsx`), appears as `"Become an Affiliate"` inside `AuthGateModal.tsx` and the User Navigation Drawer (`TopBar.tsx`), breaks `?portal=affiliate` whenever an investor session is active in browser storage (`?portal=affiliate` renders the Investor Discover Map instead of the Affiliate Portal!), has zero authentication/password protection for affiliates, and uses `"Back"` to bounce to the Investor Login screen.

**Required Enterprise Architecture:**
1. **Strict Route, Entrypoint, Session & Brand Separation:**
   - **Investor / Operator Application (`/app` or dedicated authenticated workspace entrypoint):** Focused solely on Nationwide Probate Discovery, Pipeline CRM, Underwriting, People CRM, Owned Portfolio, Field Routes/AR, Settings, Legal, and Docs. Zero affiliate onboarding forms or "Become an Affiliate" clutter inside investor drawers or investor auth gates (only an external link to the separate Affiliate Partner Portal if referenced in footer/marketing).
   - **Standalone Affiliate Partner Portal (`/affiliate` / `/partners` / `?portal=affiliate` forced isolated mount):** Completely independent React root/shell, independent top navigation bar, independent header/theme state, and independent authentication/session cookie (`prob8_affiliate_session`) that **never collides** with `prob8_investor_session`. Visiting `/affiliate` or `?portal=affiliate` **must always** mount the Affiliate Partner UI even if the browser holds an active investor login.
2. **Complete Affiliate Partner UI Features & Flows:**
   - Dedicated Affiliate Sign-In / Sign-Up / Forgot Password / MFA & Session Rotation (`/api/affiliate/auth/*`), requiring Partner Email, Password, Legal/Business Name, **Home State / Jurisdiction of Residence**, Referral Code uniqueness validation, Payout Method (Built-in ACH / Check / Internal Ledger Settlement—no external required APIs), IRS Form W-9 / W-8BEN digital tax classification + timestamped electronic signature.
   - **Live State-Localized Affiliate Agreement:** Full statutory independent-contractor, FTC 16 CFR Part 255 endorsement, CAN-SPAM, and home-state commercial/tax nexus clauses dynamically rendered from the 51-jurisdiction compliance engine (not generic boilerplate).
   - **Partner Dashboard Workspace:**
     - Real-time **Funnel Attribution Timeline** (`Click -> Signup -> 7-Day Trial -> Active Pro / Lifetime Paid -> Refund/Chargeback Reversal`) fed strictly by verified server attribution (`?ref=` cookie + checkout attribution).
     - **IRS $600 1099-NEC Annual Threshold Tracker** with progress bar, tax-hold lock if $600+ accrued without verified W-9/W-8BEN, and downloadable annual statement.
     - **UTM Sub-ID & Campaign Builder** (`?ref=CODE&sub1=...&campaign=...`) + per-campaign conversion breakdown table.
     - **Promotional Asset Kit:** Ready-to-copy email swipes, compliance-approved ad copy (with auto-inserted FTC disclosures), banner SVG/PNG generators, and an **offline SVG/Canvas Scannable QR Code Generator** (zero external QR APIs).
     - **Payout Ledger & Dispute / Support Desk:** Monthly payout statement downloads (CSV/PDF), bank/payout detail updates behind re-auth/2FA, and direct payout ticket escalation routed strictly to Admin Affiliate Operations.
     - **Responsive Mobile Layout (`390x844`):** Dedicated mobile tab bar / drawer with `>=44px` touch targets and collapsible contract viewer.

---

## 2. User Onboarding, Account Creation, Auth, MFA & Security Hardening (SOC 2 / ISO 27001)

1. **Multi-Step Deterministic User Onboarding Flow:**
   - **Step 1 — Account Creation / Authentication:** Real server-backed registration (`POST /api/auth/register`), login (`POST /api/auth/login`), session issuance (`POST /api/auth/session/issue`), token refresh/rotation (`POST /api/auth/session/refresh`), and logout revocation (`POST /api/auth/logout`) using `scrypt` / `Argon2id` per-user salted password hashing (purge all plaintext `'123'` / `'TestUser123!'` passwords and remove public Test User shortcut in production mode, gating any demo seed behind explicit `ENABLE_DEMO_SEED` flag).
   - **Step 2 — Mandatory Home State & Jurisdiction Acceptance:** Enforce explicit **Home State** selection (all 50 states + DC) + optional browser geolocation suggestion (100% client/in-house US zip/bounding-box coordinate mapper—zero external geocoding API) + explicit state-specific Privacy, TCPA/Mini-TCPA, and Wholesale/Real-Estate disclosure checkbox persisted as `homeState`, `acceptedStateTermsAt`, and `complianceAcceptedVersion` on the server profile.
   - **Step 3 — Optional Buy-Box & Underwriting Defaults Quick-Start:** Center Discover automatically on the user's `homeState`, pre-seed their default state Buy-Box (or allow custom criteria), and present the 3-step Interactive Investor Onboarding Checklist (Dismissible + tracked in DB).
   - Wire `StateOnboardingModal.tsx` (or upgraded multi-step onboarding wizard) directly into `App.tsx` so any existing/migrated user missing `homeState` or `acceptedStateTermsAt` cannot bypass compliance acceptance.
2. **Enterprise Auth & Security Controls:**
   - Wire `src/server/securityEngine.ts` cleanly into `server.ts`:
     - Cryptographically signed, short-lived `HttpOnly; Secure; SameSite=Lax` session cookies + rotating refresh tokens stored hashed on the server (`user_sessions` table).
     - Real TOTP 2FA (`otpauth://` QR SVG rendered locally + backup recovery codes hashed on server), optional mandatory MFA policy for Admin accounts, and `ForcePasswordModal` enforcing password complexity & breach checks.
     - Kill header-spoofing (`x-prob8-admin-email` fallback must be completely removed; Admin role verified strictly from signed server session + database RBAC `role === 'founder_admin' | 'ops_admin'`).
     - Lock **every** unauthenticated data/mutation route: `GET /api/users`, `GET /api/affiliates`, `POST /api/county-sync`, `DELETE /api/probate/import`, `POST /api/probate/import`, `POST /api/admin/*`, `POST /api/workspace/snapshot`, `GET /api/workspace/bootstrap`, `POST /api/promos`, `POST /api/checkout/process` (authenticated user or validated checkout intent).
     - Wire `POST /api/telemetry/errors` (rate-limited, scrubbed of PII/tokens) + `system_audit_logs` recording every login, failed auth, role change, compliance toggle, export, deletion, promo edit, refund, payout, and admin mutation.
     - Apply strict helmet-style security headers (`Content-Security-Policy` with `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) and `sanitizeObjectDeep` + parameterized PostgreSQL queries everywhere.

---

## 3. Autonomous All-50-State + DC + Federal Legal & Regulatory Compliance Engine

Currently `countyResources.ts` covers only 11 states in detail and uses boilerplate for 40 jurisdictions; `LegalDisclosuresView.tsx` is static; `SettingsView.tsx` has zero compliance self-serve controls; and LOI/contracts lack dynamic statutory clauses per state.

1. **Unified 51-Jurisdiction Compliance Matrix (`src/shared/stateComplianceEngine.ts` / DB-backed `compliance_state_rules`):**
   - Authoritative structured rule records for **all 50 US States + Washington, D.C.** covering:
     - **State Consumer Data Privacy Laws (20+ Active Statutes):** CA (`CCPA/CPRA`), VA (`VCDPA`), CO (`CPA`), CT (`CTDPA`), UT (`UCPA`), TX (`TDPSA`), OR (`OCPA`), MT (`MTCDPA`), FL (`FDBR`), IA (`ICDPA`), TN (`TIPA`), IN (`INCDPA`), DE (`DPDPA`), NH (`NHPA`), NJ (`NJDPA`), NE (`NDPA`), MN (`MCDPA`), MD (`MODPA`), KY (`KCDPA`), RI (`RIDTPPA`), plus biometric privacy (`IL BIPA`, `TX CUBI`, `WA H.B. 1493`, `NY SHIELD`) and general consumer protection statutes for remaining states.
     - **Autonomous Per-User Adaptation:** Switching or registering `homeState` dynamically updates:
       1. Account Creation & Onboarding legal consent text + effective statutory citations.
       2. `LegalDisclosuresView.tsx` (automatically highlights the user's active Home State ruleset at the top, shows exact state privacy deadlines—e.g. 45-day DSAR window, GPC signal honoring, age/sensitive data rules—plus federal TCPA, CAN-SPAM, Fair Housing, FinCEN BOI/Residential Cash LLC rules, and FTC 16 CFR Part 255).
       3. Discover & Dossier Outreach Guardrails: auto-enforces **recipient property-state** AND **caller home-state** strictest rule intersection (`Mini-TCPA` curfews e.g. 8 AM–8 PM / 8 AM–9 PM in recipient local timezone, FL `CS/HB 761` & OK `OTSA` daily call/text caps, PA Sunday telemarketing ban, WA/MD/FL prior-express-written-consent gates, `<14d` Bereavement Cooling-Off soft/hard buffer, DNC scrub gate, and instant SMS `STOP` / verbal opt-out global suppression).
       4. **LOI & Purchase Contract Generator (`PropertyDossierModal.tsx`):** Auto-injects state-mandated disclosures (e.g., OK/IL/SC/NC/OH/AZ/CA/TX **Wholesale / Equitable Interest Marketing Disclosures** like OK SB 1075, IL IDFPR brokerage limits, SC HB 4754, NC § 93A-2, state statutory attorney-review windows like NJ 3-day attorney review, right-of-rescission, probate court confirmation/overbid contingencies e.g. CA Independent Administration of Estates Act vs. Court Confirmation, and FinCEN cash/LLC transferee data prompts).
       5. **Self-Serve State Privacy Rights Portal (`SettingsView.tsx`):** Working buttons for **Export My Data (JSON/CSV)**, **Do-Not-Sell / Share Opt-Out Toggle**, **Owner/Heir Public Record Suppression Request**, and **Right-to-Delete Account & Scrub PII**—all logged in `privacy_opt_out_requests` and executed transactionally on the backend with Admin Compliance Desk SLA tracking.

---

## 4. Zero External APIs Architecture (100% Built Within — Complete Elimination Plan)

User requirement: **"everything needs to be built within as I want no external Apis."** Below is **every single external URL/API/SDK** discovered in the codebase and its required self-contained internal replacement:

| Current External API / URL | Files Where Used | 100% Built-In Internal Replacement |
|---|---|---|
| `https://nominatim.openstreetmap.org/search` & `/reverse` | `server.ts` (278, 279, 534) | **Built-In US Gazetteer & Spatial Index:** Bundle compressed offline US Census TIGER/ZCTA + 3,143 county centroids + major street/city gazetteer inside `src/server/geoIndex/` + PostgreSQL `spatial_gazetteer` with fast prefix/trigram/haversine lookup (`0ms–5ms`, zero network calls). |
| `https://api.zippopotam.us/us/{zip}` | `server.ts` (576) | Remove fallback completely; expand `src/utils/zipLookup.ts` with complete 41,000+ ZCTA offline compressed lookup table (`city, state, county, lat, lng, timezone`). |
| `https://tile.openstreetmap.org` & `https://server.arcgisonline.com/...` | `OpenMap.tsx` (164, 167, 189, 193), `mediaGallery.test.ts` | **Self-Hosted Internal Vector / Canvas Tile & Map Renderer:** Serve internal US state/county/parcel TopoJSON/GeoJSON vector tiles + local MBTiles/vector tile endpoint (`/api/maps/tiles/{z}/{x}/{y}`) rendered via MapLibre GL / Canvas / SVG layers directly from our server (`/api/maps/*`), eliminating OSM & ArcGIS external tile servers. |
| `https://www.google.com/maps/...`, `https://www.openstreetmap.org/...`, `https://www.mapillary.com/...` | `FieldRouteView.tsx`, `MarketResearchView.tsx`, `NationalSearchMap.tsx`, `PropertyCard.tsx`, `PropertyDossierModal.tsx`, `StreetViewPanel.tsx` | Replace outbound links with **Built-In Turn-by-Turn Route Planner, Interactive Parcel Panorama / Isometric 3D Lot Inspector (Three.js + local parcel geometry), and Printable Route Manifest**, keeping users 100% inside the app with zero external map redirects. |
| `https://duckduckgo.com/?q=...` | `server.ts` (1037, 1041), `countyResources.ts` (130, 136) | Replace DuckDuckGo links with **Built-In Internal Search & Indexed County Directory** (`GET /api/county-portals/:state/:county` + local Second Brain OSINT/Assessor matcher) showing curated official county records and indexed dockets directly inside Prob8. |
| `https://www.zillow.com/...` & `https://www.redfin.com/...` | `countyCsvImporter.ts` (199, 205), `PropertyDossierModal.tsx` | Replace external Zillow/Redfin scraping/links with **Built-In Comparative Market Analysis (CMA) & AVM Engine** using indexed county sales/tax assessment comps + local valuation bands inside PostgreSQL (keep URL fields optional metadata only if imported offline, never fetch/redirect externally). |
| `https://fonts.googleapis.com` & `https://fonts.gstatic.com` | `index.html` (23–25) | **Self-Host Fonts Locally:** Bundle `DM Sans`, `Plus Jakarta Sans`, and `JetBrains Mono` `.woff2` files in `public/fonts/` via `@font-face` in `src/index.css` (`0` Google Fonts network requests). |
| `@google/genai` (Gemini API) & BYO External LLM Links (OpenAI/Anthropic/Grok/OpenRouter) | `server.ts` (10, etc.), `SettingsView.tsx` | **100% Built-In Deterministic + Local Inference Engine:** Remove `@google/genai` external Google API calls and external SaaS LLM calls completely; execute probate parsing, regex/NER extraction, underwriting commentary, LOI/contract drafting, and OSINT scoring via deterministic in-house Rust/TS/Node NLP engines + local containerized/on-host model runtime (optional `localhost` local weights bundled with the deployment—zero external SaaS APIs). |
| `https://api.resend.com/emails` | `server.ts` (895, 1901) | **Built-In Transactional Mailer & In-App Message Queue:** Replace Resend HTTP API with configurable internal SMTP relay (`nodemailer` to own mail server) + built-in In-App Notification Inbox & `.eml`/outbound queue (`email_outbox` table) so zero third-party SaaS email API is required. |
| `https://api.lob.com/v1/letters` & Integrations links (`lob.com`, `docusign.com`, `quickbooks.intuit.com`, `zapier.com`) | `server.ts` (1253), `IntegrationsView.tsx` (59, 67, 75, 83) | **Built-In Direct Mail PDF Batch & E-Sign / Ledger / Automation Engine:** Generate print-ready USPS #10 / postcard PDF mail-merge batches directly inside Prob8 (`/api/mail/batch-pdf`), built-in electronic signature verification with SHA-256 tamper seal (`/api/contracts/sign`), built-in double-entry accounting/CSV/IIF export, and built-in **Event Automation Rules Engine** (replacing Zapier). |
| `https://ollama.com/download/...` external download URLs | `server.ts` (1381–1430) | Remove `ollama.com` external installer URLs; provide self-contained server-side NLP/OCR processing & browser-local WASM inference without relying on third-party downloads. |
| External Payment Processors (`Paddle / Stripe / PayPal / Polar / Creem / etc.` external APIs) | `AdminDashboardView.tsx`, `paymentAdapter.ts`, `server.ts` | **Clarify & Reconcile Zero-External-API Requirement vs Billing:** Build an internal **Self-Hosted Billing, Invoice, License-Key, Subscription State Machine & Webhook/Manual-Settlement Ledger** (`billing_invoices`, `subscription_grants`, `promo_codes`, `affiliate_payout_batches`) with pluggable local invoice/ACH/manual-wire approval, PLUS an optional self-hosted crypto/BTCPay-compatible or pluggable gateway adapter disabled unless explicitly configured by owner—ensuring the core app runs 100% autonomously with **zero** external API dependencies. *(Update `ROADMAP.md` Section 8 to align with Zero External APIs while supporting built-in subscription billing & local ledger controls.)* |
| External Cloud Supabase SaaS (`*.supabase.co`) & `PROBATE_DATA_API_URL` / `SKIP_TRACE_API_URL` | `src/lib/supabase.ts`, `supabaseSyncService.ts`, `server.ts` | Use **Internal/Self-Hosted PostgreSQL (`pg` driver directly from `server.ts`)** (or local containerized Postgres/SQLite WAL fallback in dev) **never calling external Supabase JS from the browser** (`VITE_SUPABASE_URL` removed from client bundle!). All database queries stay 100% inside `server.ts`. Remove `PROBATE_DATA_API_URL` / `SKIP_TRACE_API_URL` external vendor hooks in favor of the built-in ingestion/CRM/assessor engine. |

---

## 5. Complete App Source-Code Concealment Architecture (Public Website vs. Hidden App)

User requirement: **"I want the source code to be completely hidden in all regards once it is actually attached to the website ... People will be able to see the source code of the website sure but not the app part of it."**

Right now, `prob8` ships the entire React app—including `AdminDashboardView.tsx`, founder admin email constants, `underwriting.ts`, `countyResources.ts`, `paymentAdapter.ts`, `courthouseSync.ts`, `supabase.ts`, and all prompts/rules—as readable public JS modules at `/`!

**Best-Practice Production Architecture to Completely Hide App Source Code:**
1. **Hard Origin / Sub-Application Split (Public Website vs. Private App Gateway):**
   - **Public Website (`/` — static/SSR marketing site, SEO, AEO/GEO, `/docs`, `/legal`, `/pricing`, public `/affiliates` info):** Contains **zero** application logic, **zero** underwriting math, **zero** admin routes, **zero** API schemas, and **zero** proprietary datasets. Anyone doing "View Source" or DevTools sees only clean marketing HTML/CSS.
   - **Authenticated App Shell (`/app/*`) & Standalone Affiliate Workspace (`/partners/*`):** Hosted strictly behind an **authenticated BFF (Backend-for-Frontend) Reverse Proxy / Edge Gate** (`app.domain.com` or `/app` route enforced by Express/Edge auth middleware). Unauthenticated requests to `/app/assets/*.js` or `/api/app/*` return `401 / 302` to login—bots and website visitors **cannot even download the app's JavaScript bundle** without an active verified session!
2. **BFF Thin-Client Engine Migration (Zero Proprietary Logic in Browser JS):**
   - Even for logged-in users, **never send proprietary algorithms or raw business rules to the browser**. Move 100% of:
     - Probate underwriting formulas (Flip MAO, BRRRR, Sub-To, Lease-Option, DSCR, Seller Finance, MHP NOI)
     - Motivation scoring & distress weighting (`motivationScore.ts`)
     - Buy-Box matching algorithms (`buyBoxMatcher.ts`)
     - 51-Jurisdiction compliance rule evaluation & TCPA curfew/cap checks
     - LOI & Purchase Contract legal clause assembly
     - Second Brain knowledge graph & crawler/OCR/NLP pipelines
     - Skip-trace matching, field route TSP optimizer, & commission/tax ledger math
   - Execute them **100% server-side inside compiled/private Node.js (or Rust/Go/WASM-protected) backend endpoints** (`/api/engine/underwrite`, `/api/engine/route`, `/api/engine/loi`, `/api/engine/compliance`). The browser UI acts strictly as a **thin presentation & input view** rendering pre-computed JSON results!
3. **Role-Gated Chunk Delivery & Bundle Hardening:**
   - **Split Admin UI (`AdminDashboardView`) into a separate isolated build target/endpoint (`/internal-admin/*`)** that is never referenced, linked, or served in the standard User JS bundle. Non-admin users never receive a single byte of Admin UI code.
   - **Vite / Build Hardening (`vite.config.ts` & server response headers):**
     - `build.sourcemap: false` (zero `.map` files emitted or served).
     - `build.minify: 'terser'` (or Oxc/Terser + optional `rollup-plugin-obfuscator` / `javascript-obfuscator` on non-vendor app chunks: control-flow flattening, string-array encryption, dead-code injection, property/identifier mangling) + `legalComments: 'none'` + `drop: ['console', 'debugger']`.
     - Strip all developer comments, internal constants (`busapower07@gmail.com` NEVER in client code), and internal route names from unauthenticated bundles.
     - Enforce `Cache-Control: no-store, no-cache, must-revalidate, private` + `X-Robots-Tag: noindex, nofollow` on all `/app/*` and `/internal-admin/*` bundles and responses so CDNs, search crawlers, and shared proxies never cache or leak app code.
     - Compile sensitive server engines to V8 bytecode (`bytenode` / standalone binary via `pkg` / Node SEA / private Docker container) on production hosts so even server-side source files aren't exposed on edge web roots.

---

## 6. Remaining Functional, Data, UX, Admin, Spatial AR, AI/MCP & Docs Gaps

1. **`ROADMAP.md` False `[x]` Discrepancies (`1.2` & `1.3`):**
   - `1.2` & `1.3` are marked `[x]` even though `server.ts` and `supabaseSyncService.ts` never query/persist to the `004_production_core.sql` tables (`court_minutes`, `docket_documents`, `county_portals`, `property_change_history`, `brain_vault_*`, `user_notifications`, `system_audit_logs`, `system_error_telemetry`, `compliance_state_rules`, `privacy_opt_out_requests`, `agent_api_keys`, `telemetry_search_events`), `persistenceStore.ts` still saves `.prob8-data/*.json` and keeps properties in RAM, and `dataService.ts` + `offlinePropertyCache.ts` + `index.html` still rely on `localStorage`. Must uncheck/reopen or enforce full wiring before proceeding.
2. **Database Bootstrap & Non-Empty Discover Experience:**
   - Currently fresh boot has `0` indexed properties (`Indexed Records: 0`). Need built-in deterministic seed/bootstrap pipeline into PostgreSQL so all 50 states + DC have verified baseline probate records + realistic court minutes, docket PDFs, and parcel geometries ready for immediate test & search (with zero external API calls).
3. **Discover, Map-to-List Parity & Copy Drift:**
   - Fix `BuyBoxesView.tsx` & `DocumentationView.tsx` stale schedule copy (`11:00 AM & 3:00 PM` -> `11:00 AM & 4:00 PM ET/CT/MT/PT`) and stale free cap copy (`2 full dossiers` -> `10 dossiers per county`).
   - Add `StateOnboardingModal` integration + Home-State auto-zoom on Discover load + 1:1 visible map bounds-to-list pagination (`Load More`).
   - Add **TopBar Notification Bell** with unread red badge, dropdown feed, and click-to-open-property + field highlight.
   - Upgrade `PropertyDossierModal.tsx` with **Scrollable Property Change History**, **Court Minutes Timeline + Original Docket PDF & Saved Webpage Snapshot Viewer**, built-in Official County Clerk/Assessor directory, and dynamic state-localized LOI/Contract Generator.
   - Add `Cmd+K`/`Ctrl+K` Global Quick Jump, 30-day soft-delete Trash recovery, bulk pipeline actions, and `>=44px` mobile touch ergonomics across all tabs (plus re-add `Field Route` clearly in navigation).
4. **2027 Interactive UI/UX Standards:**
   - Install `lenis` for smooth inertia scrolling; upgrade UI with GPU-accelerated `motion` choreography, high-contrast spatial depth (Pure White / Midnight Navy / Mint-Emerald), bento editorial metrics, zero-pill discipline, custom canvas/WebGL accents, and lazy-loaded route splitting.
5. **Complete Admin Command Center (`/admin` -> hidden `/internal-admin`):**
   - Replace fabricated `dailySearches` formula (`AdminDashboardView.tsx:249`) with real `telemetry_search_events` DB counts.
   - Remove stale gateway strings (`Paddle / Square / Authorize.Net / PayPal`) and align with self-contained internal billing + configurable settlement adapters.
   - Add: Real Server/Client Error Telemetry UI, Immutable Audit Log Viewer + CSV/JSON export, Mass In-App Broadcast Console, Crawler Queue & Failed County Retry Monitor, Second Brain Knowledge Graph Explorer (`react-force-graph-2d`), 50-State Privacy Opt-Out / DSAR Processing Desk, and AI-Agent / MCP API Key Monitor.
6. **Spatial Computing & Augmented Reality (AR) Property Recognition (`FieldRouteView`):**
   - Build WebXR `immersive-ar` session manager + fallback 3D Spatial Camera & Compass Radar HUD (`Three.js`) matching GPS + DeviceOrientation compass heading against indexed probate parcels, rendering floating spatial HUD cards with valuation/equity, probate status, and state-localized compliance alerts + 1-tap Save/Note.
7. **SEO, AEO, GEO & Local AI-Agent / MCP Bridge:**
   - Serve real `sitemap.xml`, `robots.txt` (allow search + AI answer bots on **public** marketing/docs pages ONLY while explicitly disallowing `/app/`, `/affiliate/`, `/internal-admin/`, `/api/`), `/llms.txt`, `/llms-full.txt`, `/.well-known/mcp.json`, `/api/openapi.json`, and nested Schema.org JSON-LD **only on the Public Website** (keeping the Private App hidden!).
   - Instrument every interactive app control with deterministic `data-testid`, `data-agent-action`, semantic ARIA roles, keyboard navigation, and scoped authenticated `window.__AGENT_BRIDGE__` + `/api/mcp` tools/resources.
8. **Extensive `/docs` Portal Updates:**
   - Update `DocumentationView.tsx` (on Public Website + Help modal) with complete User Manual, Admin Operations Guide, All-50-State Compliance Matrix, AR/WebXR Setup Guide, Zero-External-API Self-Hosted Architecture Docs, and Interactive MCP / OpenAPI Reference.
