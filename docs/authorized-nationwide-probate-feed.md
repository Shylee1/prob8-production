# Prob8 Fixed Court-Source Registry & Direct Supabase Ingestion

Prob8 does not depend on a commercial nationwide feed. Court and property sources are researched in advance, registered as fixed endpoints, and called directly by source-specific workers. Scheduled collection does not perform general internet searches or dynamically discover new providers.

## Execution architecture

`GitHub Actions -> Node.js source workers -> Supabase PostgreSQL`

- GitHub Actions runs the initial and recurring collection workers.
- Workers connect directly to Supabase Postgres using `SUPABASE_DB_URL` (or the compatible `DATABASE_URL` secret).
- Workers write source observations, probate case events, property candidates, ingestion runs and reconciliation results directly into Supabase.
- Vercel is not in the ingestion data path. No ingestion payload is committed into Git history; the database is the system of record.
- The existing timezone-staggered schedule remains the scheduler. GitHub Actions free minutes and concurrency limits still apply according to repository visibility and account plan.

## Fixed-source policy

The source registry is populated by version-controlled migrations, not a live web search. Each source record includes:
- official portal and search URLs;
- source owner and jurisdiction;
- adapter key and request method;
- known query fields and pagination contract;
- access terms and permission evidence;
- published rate limit, if the provider actually publishes one;
- internal conservative pacing, separately labeled from official limits;
- coverage notes, research date, and source-specific operational state.

A source is not automatically collected just because it is publicly viewable. It is enabled only when its unattended retrieval method is documented and permitted. We do not invent provider limits. If no numeric rate limit is published, the registry records that fact and applies a conservative internal interval pending confirmation. HTTP 401/403/429/503, CAPTCHA or other access challenges pause the source; workers do not rotate IPs, spoof identities or bypass challenges.

## Oklahoma sources researched and registered

### 1. Oklahoma State Courts Network (OSCN)

- Official statewide docket search: https://www.oscn.net/dockets/Search.aspx
- Court records landing page: https://www.oscn.net/dockets/Default.aspx
- Official help: https://www.oscn.net/applications/oscn/simplehelp.asp?helpcontextid=5
- Search controls documented on the official form: county/court, case number, party name, case type, filing date range and closed date range.
- Probate case-type codes verified in the Oklahoma court-clerk handbook: `PB` (probate), `PMI` (probate miscellaneous), `PT` (trust), `PC` (conservatorship), `PG` (guardianship), and `WIL` (filing of wills).
- Coverage: statewide participating district courts; official help says availability varies by county.
- Access status: public search is confirmed; unattended automation permission, exact POST field names and numeric request limits are not published/verified. Current requests may encounter human verification. Registry status is `pending_review`; no challenge bypass or automated collector is enabled.

### 2. On Demand Court Records (ODCR / KellPro)

- Public search: https://odcr.com/
- Terms: https://odcr.com/terms
- Pricing and coverage description: https://odcr.com/pricing
- Court update status: https://webserver3.odcr.com/status
- Public UI supports participating-court, party-name, party-type, case-type, case-number and filed-date-range search.
- Critical access rule: ODCR Terms of Service prohibit automated access except through its API. ODCR's FAQ says the API is person-centric and asks interested entities to contact the provider. No API endpoint schema or rate limit is published on the public pages.
- Registry status: `agreement_required`; do not automate the human UI. Obtain the provider's API specification, permitted commercial use, retention terms and numeric rate limits before activating the adapter.

### 3. Oklahoma County Clerk - Registrar of Deeds

- Official records page: https://www.oklahomacounty.org/elected-offices/county-clerk/records
- The Clerk confirms public online access to real-estate and UCC filings through its linked OKCC.ONLINE service.
- The Clerk warns that records can lag actual recording and that some document types are unavailable online.
- Registry status: `pending_review`; unattended query permission, form contract and request limits are not documented on the official page.

### 4. Tulsa County Assessor

- Official site: https://assessor.tulsacounty.org/
- Official records reproduction policy (revised September 26, 2025): https://assessor.tulsacounty.org/documents/info/RecordsReproductionPolicy/ReproductionPolicy.pdf
- The policy says assessment/ownership data and parcel GIS exports can be requested in structured formats. Commercial custom extraction is billed at $50/hour with a one-hour minimum. The assessor is not the legal repository of ownership records; the County Clerk is.
- Registry status: `agreement_required`; this is a records-request/data-export route, not an unattended public API.

## Current adapter status

The Oklahoma source registry entries are real, researched endpoints with explicit operational statuses. They are not falsely marked as active collectors. OSCN's search form and current access challenge require confirmation of permitted unattended access and its exact request contract. ODCR explicitly requires its API for automation and the API contract must be obtained. County records pages do not publish a self-service bulk API or numeric query quota.

The existing Socrata/ArcGIS collectors remain available for individually researched sources, but generic internet-wide catalog discovery is disabled in the scheduled workflows. A source must have a fixed registry entry and explicit adapter key before the recurring worker can query it.

## Initial and recurring jobs

- `npm run seed:sources`: apply the fixed source registry migrations and report registered sources; does not search the internet.
- `npm run ingest:initial`: initial acquisition from sources with enabled, authorized adapters.
- `npm run sync:nationwide -- --tz=ET|CT|MT|PT|ALL`: recurring incremental acquisition from enabled fixed sources.
- `.github/workflows/probate-source-discovery.yml`: weekly fixed-registry refresh (migration only).
- `.github/workflows/probate-initial-ingestion.yml`: manually dispatched initial acquisition, four-hour maximum.
- `.github/workflows/courthouse-sync.yml`: twice-daily timezone-staggered incremental acquisition.

## Data model and reconciliation

Raw observations retain the source ID, external record ID, original payload, payload hash, first/last-seen timestamps and current-source status. Probate cases are normalized into case events. Where records expose parcel/APN or situs address, the system cross-matches property candidates with assessor and recorder observations. A recorded transfer/deed can change property availability; a closed probate case by itself cannot. A missing record is marked non-current only after a successful complete source scan, never after a partial/failed run.

## Nationwide coverage status

The nationwide source inventory is a research deliverable, not something to infer from state landing-page links. Each state must be researched for its actual statewide case portal or county-by-county clerk portals, probate case codes, published access rules, search controls, coverage gaps and property-record systems. The source registry must contain those exact endpoints before claiming that a state is connected. The official state-court directory is a starting point for research, not a runtime source: https://www.dcbar.org/for-lawyers/external-resources/legal-links/courts-state-links.
