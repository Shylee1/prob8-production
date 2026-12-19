# Prob8 — National Probate Real Estate Search, Courthouse Intelligence, Underwriting & Relational CRM

Prob8 is an enterprise SaaS platform covering all **50 US States + Washington, D.C.** (`3,143 counties`) with live probate search, interactive OpenStreetMap & Esri 19x Satellite inspection (zero API keys required), multi-strategy real estate underwriting, built-in zero-key skip tracing, relational People CRM, Portfolio & Field Route tracking, a Founder Admin Command Center, and a standalone Affiliate Partner portal.

## Subscription Tiers
- **Free Tier ($0/mo):** Nationwide search across all 50 states + DC, up to 10 unlocked dossiers per county forever (no expiring 14-day trial).
- **Prob8 Pro ($199/mo Early Adopter for first 1,000 paid subscribers -> programmatically shifts to $299/mo at subscriber #1,001; grandfathered while continuously active):** 100% nationwide dossier access, on-demand OSINT/Google Dorking Skip Tracing, 8x daily courthouse docket sync, Multi-Strategy Underwriting, and localized contracts.
- **Prob8 VIP Lifetime (`vip_lifetime`):** Hidden from public pricing with zero discount/promo codes; assignable strictly by `founder_admin` inside `/internal-admin`.

## Zero-Key Self-Hosted Architecture
- **Web Push & Email Notifications:** Server generates and stores an EC P-256 VAPID keypair in PostgreSQL (`system_settings`) paired with cursor-backed notification feeds.
- **On-Demand Skip Trace Engine:** `POST /api/skip-trace` enriches contacts on click via indexed court PDFs + Google Dorking + Open OSINT lookups and caches verified outputs onto the property's Vault 1 node.
- **Local & Self-Hosted AI:** Built-in deterministic parsers, state templates, and Admin-configurable local inference endpoint (zero external paid LLM keys required).

## Payment Processors & M&A Billing
Integrates **PayPal Complete Payments (PPCP)** (`2.89% + $0.29` Advanced Card / `3.49% + $0.49` Wallet) + processor-agnostic M&A cohort/grandfathering columns (`payment_provider`, `external_customer_id`, `acquisition_source`, `cohort_tag`, `locked_plan_price`) supporting legacy webhooks in `/internal-admin`.

## Affiliate Program
- **Commission Plan (12-Month Cap -> 0%):** Bronze `25%` (`0–24`), Silver `30%` + `$250` (`25–74`), Gold `35%` + `$500` (`75–199`), Platinum `40%` + `$1,000` (`200+`) over Months 1–12, decaying to `0%` at Month 13+, plus repeatable `$5,000` per `250` net-retained paid accounts (`>= 3` billing cycles + NET-30 + OSINT check).
- **Attribution & Payouts:** 60-day cookie (`?ref=CODE`), NET-30 hold + staged review batches, `$50` minimum PayPal Payouts, 51-jurisdiction partner agreement, FTC 16 CFR Part 255 disclosure, and IRS W-9/W-8BEN `$600` 1099-NEC tracking.

## Production Deployment (Vercel + Supabase PostgreSQL)
1. Configure `DATABASE_URL` (Supabase Supavisor Transaction Pooler port `6543`, SSL, `?pgbouncer=true`). Server-side `pg` pool auto-applies schema & `<100MB` chunked seeds (`data/seed-chunks/*.jsonl.gz`).
2. Courthouse ingestion deploys dormant (`courthouseSyncPaused = true`) until `activePaidCount >= 1`, then runs Mon–Fri via GitHub Actions (`.github/workflows/courthouse-sync.yml`).

## Android APK & Google Play Publishing
- App ID: `com.prob8.app` (`capacitor.config.ts`).
- Digital Asset Links template: `/public/.well-known/assetlinks.json`.
- Build bundle locally: `npm run build:android` -> open `android/` in Android Studio -> **Generate Signed Bundle (`.aab`)** -> upload to Google Play Console.

## Pushing to GitHub
```bash
git remote add origin https://github.com/<your-username>/prob8.git
git push -u origin main
```

## Public Website Note (#3 — Future Website Integration)
- **Interactive 50-State Probate & Compliance Explorer (Lead Magnet):** Embedded zero-login 50-state lookup + 1 anonymized sample estate dossier preview on `/` (`data-fallback-price-usd="299"` synced via `GET /api/public/pricing`), keeping proprietary engines and app JS bundles strictly behind the authenticated `/app` BFF gateway.

