# Prob8 Public Website Architecture & Conversion Blueprint

> Grounded strictly in the relevant public-facing **Top SaaS Founder Tips** (`#2, #3, #4, #5, #6, #11, #17, #18, #20, #23, #24`) and Prob8's **Source-Code Concealment & SEO/AEO/GEO Architecture** (`ROADMAP.md §2.5, §8.1, §11.1`). The public website contains **zero private app logic, underwriting math, or admin chunks**—it serves high-converting outcome-driven marketing HTML synced dynamically to Prob8's autonomous pricing hook.

---

## 1. Site Architecture & Route Map (`Public Website` vs. `Gated App`)

| Route | Purpose | Visibility / Index Rule |
| :--- | :--- | :--- |
| **`/` (Landing Home)** | Outcome hero, real-time courthouse sync proof, interactive 50-State Probate Explorer lead magnet, FAQ/AEO blocks, and live pricing CTA. | **Public · Indexed** (`SEO + AEO + GEO + JSON-LD`) |
| **`/pricing`** | Dead-simple 2-column pricing (`Free` vs `Pro`) + Annual toggle (`2 months free`), live early-adopter counter, and autonomous price slot (zero launch discounts). | **Public · Indexed** |
| **`/docs`** | Searchable documentation hub (User Guides, 51-State Compliance Matrix, AR/WebXR Manual, MCP/OpenAPI Reference). | **Public · Indexed** |
| **`/legal`** | Terms of Service, Acceptable Use, 51-State Privacy & GPC/Cookie Notice, DMCA / Public-Record Takedown. | **Public · Indexed** |
| **`/affiliate` & `/partners`** | Dedicated Affiliate Partner signup/portal landing (`25%–40%` Months 1–12 + `$5,000 / 250 Retained` + FTC compliance disclosures). | **Public Entry / Private Dashboard** |
| **`/app/*` & `/internal-admin/*`** | Authenticated Investor Workspace & Isolated Admin Command Center. | **Gated (`302`/`401`, `noindex`, `Cache-Control: no-store`)** |

---

## 2. Page-by-Page High-Converting Layout Structure (Applying Founder Tips)

### A. Hero & Above-the-Fold (`Tip #2: Sell the Outcome`, `#19`, `#20`)
- **Primary Eyebrow Badge:** `True Real-Time · Multiple Daily Courthouse Syncs (11:00 AM & 4:00 PM Mon–Fri)`
- **Outcome Headline:** *"Close Probate Deals Months Before Competitors Know They Exist."* *(Sells speed, reduced legal risk, and off-market deal margin—never raw database jargon).*
- **Subhead:** Direct Executor contacts, Court Clerk minutes, condition-verified ARV comps (`Renovated` vs. `As-Is`), and 51-state TCPA/wholesale compliance across all **3,143 US counties** in one workspace.
- **Dual-Path CTA:**
  - Primary: **`Unlock 10 Free Dossiers in Your County`** (`Tip #5: Free tier is the hook—instant "aha" inside 5 minutes without a card`).
  - Secondary: **`Explore Live 50-State Probate Map`** (jumps straight to Interactive Lead Magnet).

### B. Interactive 50-State Probate Lead Magnet (`README Note #3`)
- Embedded public explorer allowing visitors to click any US state to preview statutory **Creditor Claim timelines, IAEA vs. Court Confirmation rules, and anonymized courthouse sync velocity**—capturing organic state-level SEO traffic across all 51 jurisdictions.

### C. Why Prob8 Beats Multi-Tool Stacks (`Cost Consolidation Visual`)
- Side-by-side comparison showing investors currently paying `$300–$1,200/mo` across *PropStream + BatchLeads + All The Leads + Skip-Tracing Credit Packs* vs. Prob8's single flat subscription with zero hidden per-trace traps.

### D. Autonomous Pricing Section + Website Plug-In Hook (`Tip #3, #4, #6` + `§8.1`)
- **Dead-Simple Two-Tier Layout (`Tip #4`):**
  1. **Free Tier (`$0/mo`):** `10` unlocked probate dossiers per county · full court minutes & preview · zero expiring trial tricks.
  2. **Pro Tier (`Dynamic Slot`):** Unlimited US counties, Vault-cached on-demand skip tracing, Rehab vs. As-Is ARV, CRM, 51-state LOIs, Field AR HUD.
     - **Early-Adopter Counter (`0 → 1,000`):** Automatically displays remaining grandfather spots (`e.g., "First 1,000 Early Adopters Lock $199/mo Forever — X Remaining"`).
     - **Autonomous Milestone Flip (`Tip #3` & `§8.1`):** The exact second active paid subscribers reach `1,000`, `GET /api/public/pricing` flips seamlessly from `$199/mo` -> `$299/mo` and removes the early-adopter counter.
     - **Annual Billing Switch (`Tip #6`):** Clean Monthly vs. Annual (`2 Months Free`) toggle pulling upfront cashflow cleanly.
     - **Zero Launch Discounting:** Partner referrals track cleanly with **full price at checkout** (`$0` Month-1 promo bleed; optional promo codes toggleable later from `/internal-admin` only if ever desired).

```html
<!-- PROB8_AUTONOMOUS_PRICING_HOOK -->
<!-- External or Static Marketing Website Slot: Hydrates live from GET /api/public/pricing -->
<section
  id="prob8-pricing-slot"
  data-pricing-endpoint="/api/public/pricing"
  data-fallback-price-usd="299"
  data-early-adopter-cap="1000"
  aria-live="polite"
>
  <!-- Injects: { activePaidCount, earlyAdopterCap, currentProPriceUsd, grandfatheredActive, annualMonthsFree: 2 } -->
</section>
```

### E. Trust, Compliance & Transparent Billing Guarantee (`Tip #17, #23` + `§8.1`)
- Prominent trust strip addressing every competitor complaint head-on:
  - **1-Click Self-Serve Cancel & Pause** right inside Settings (`zero phone calls or hostages`, collecting 1-click feedback + optional 1-month pause offer per `Tip #17`).
  - **Encrypted Hosted Payment Vaulting (`PayPal Complete Payments / PPCP`)**: Zero raw card/bank info touches Prob8 servers (`Tip #7`).
  - **51-Jurisdiction Automated Compliance Badge**: Per-state TCPA curfews, Litigator Scrub, and statutory closing disclosures enforced automatically.

### F. Structured AEO / GEO & FAQ Accordion (`ROADMAP §11.1`)
- Citation-ready Q&A blocks backed by nested JSON-LD (`Organization`, `SoftwareApplication`, `FAQPage`, `Product`, `BreadcrumbList`) answering exact buyer/AI queries (*"How fast does Prob8 sync county courthouses?"*, *"What happens to my $199/mo rate after 1,000 subscribers?"*, *"Does Prob8 separate rehabbed vs. unrenovated comps?"*).
