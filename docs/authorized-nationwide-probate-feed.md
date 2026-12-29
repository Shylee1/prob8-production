# Prob8 Fixed Court-Source Registry & Direct Supabase Ingestion

Prob8 does not depend on a commercial nationwide feed. Court and property sources are researched in advance, registered as fixed endpoints, and called directly by source-specific workers. Scheduled collection does not perform general internet searches or dynamically discover new providers.

## Execution architecture

`GitHub Actions -> Node.js source workers -> Supabase PostgreSQL`

- GitHub Actions runs the initial and recurring collection workers.
- Workers connect directly to Supabase Postgres using `SUPABASE_DB_URL` (or the compatible `DATABASE_URL` secret). For GitHub-hosted runners, use the Supabase **Session Pooler** connection string from the Dashboard Connect panel unless the project has IPv4 direct connectivity; standard GitHub-hosted runners are IPv4-only.
- Workers write source observations, probate case events, property candidates, ingestion runs and reconciliation results directly into Supabase.
- Vercel is not in the ingestion data path. No ingestion payload is committed into Git history; Supabase is the system of record.
- GitHub Actions has plan- and repository-visibility-dependent minute/concurrency limits; it is not unlimited compute.

## Fixed-source policy

The source registry is populated by version-controlled migrations, not a live web search. Each source record includes official portal/search URLs, owner, jurisdiction, adapter key, request method, query fields, access terms, permission evidence, published request limits, conservative internal pacing, coverage, research date and operational status.

A source is not automatically collected just because it is publicly viewable. It is enabled only when its unattended retrieval method is documented and permitted. We do not invent provider limits. If no numeric rate limit is published, the registry records that fact and uses a conservative internal interval pending confirmation. HTTP 401/403/429/503, CAPTCHA or other access challenges pause the source; workers do not rotate IPs, spoof identities or bypass challenges.

## Individual, case-driven property lookup

Prob8 supports a separate **one probate candidate → one exact assessor owner query** workflow for reviewed Socrata and ArcGIS Feature Service assessor sources. This is distinct from the paginated full-dataset collectors:

- The caller supplies one existing active probate candidate. The worker never enumerates the assessor dataset or constructs a county-wide owner-name list.
- A source must already be approved by an open commercial-use license or signed agreement and have a reviewed `source_metadata.targeted_lookup` mapping with `enabled=true`, `reviewed=true`, `automation_permitted=true`, an official HTTPS `permission_evidence` URL, and an exact owner field. County field filtering is applied when configured. ArcGIS sources also require a reviewed numeric `layer_id`; ArcGIS query results are keyed by layer and object ID.
- Each lookup is exact-match only, capped at 25 returned rows, and internally paced (minimum 5 seconds; default 10 seconds). Results are checked again against the normalized decedent name before persistence.
- Every attempt is audited in `source_targeted_lookup_runs`. The audit stores a hash of the query identity, not the raw decedent name. Normal source-observation hashing and assessor-to-probate evidence matching are reused.
- No source is automatically enabled by this code. A public web form, searchable portal, or open API does not by itself establish permission for repeated automated lookups.
- Operator invocation: `npm run lookup:probate-candidate -- --source=<registered-source-id> --candidate=<candidate-sha256>`. The CLI performs one candidate lookup and exits; a scheduler or queue must not fan this out across a county unless the source authorization expressly permits that discovery volume.

**Important:** individually formed requests can still constitute systematic/bulk collection when a worker loops through enough candidates to cover a county or a substantial share of a source. The source's contract, terms, published policy, and applicable law govern the activity—not merely whether each HTTP request contains one name. Targeted lookup is for individually selected candidates within the source's permitted scope; it is not a workaround for a bulk prohibition.

## Researched sources currently registered

### Oklahoma

**Oklahoma State Courts Network (OSCN)**
- Search: https://www.oscn.net/dockets/Search.aspx
- Official landing page: https://www.oscn.net/dockets/Default.aspx
- Official AOC fees/reproduction notice: https://www.oscn.net/applications/oscn/DeliverDocument.asp?CiteID=464837
- Official search controls: county/court, case number, party name, case type, filing date range and closed date range.
- Probate case codes verified in the Oklahoma court-clerk handbook: `PB`, `PMI`, `PT`, `PC`, `PG`, `WIL`.
- **Bulk status: prohibited.** The AOC notice expressly states bulk distribution of electronic case information is not allowed, citing *In the Matter of Public Access to Electronic Case Information*, 2009 OK 78. Public lookup does not grant bulk-collection permission. The portal may also issue human-verification challenges. The worker must not conduct unattended bulk searches.

**On Demand Court Records (ODCR / KellPro)**
- Search: https://odcr.com/
- Terms: https://odcr.com/terms
- Pricing: https://odcr.com/pricing
- Court update status: https://webserver3.odcr.com/status
- Public search fields include court, party, party type, case type, case number and filing date range.
- **Automation status: API only, person-centric.** Terms prohibit automated access except through the API. ODCR's official FAQ says its API is person-centric and that bulk distribution of large quantities is not available. Request the provider API contract for individual case refreshes; it is not a bulk new-case discovery source.

**Oklahoma County Clerk - Registrar of Deeds**
- Official page: https://www.oklahomacounty.org/elected-offices/county-clerk/records
- Confirms public online access to real-estate and UCC filings through the Clerk's linked OKCC.ONLINE service.
- The Clerk warns records can lag actual recording and certain document types are unavailable online.
- **Automation status: pending review.** No unattended query permission, form contract or numeric limit was found on the official page.

**Tulsa County Assessor**
- Official site: https://assessor.tulsacounty.org/
- Records reproduction policy (revised September 26, 2025): https://assessor.tulsacounty.org/documents/info/RecordsReproductionPolicy/ReproductionPolicy.pdf
- Assessment/ownership exports and parcel GIS data can be requested in structured formats. Commercial custom extraction is $50/hour with a one-hour minimum. The assessor is not the legal repository of ownership records; the County Clerk is.
- **Automation status: records request / paid custom export**, not an unattended public API.

### Oklahoma — Muskogee County source audit (December 2026)

**Muskogee County Assessor**
- Official public property search and interactive mapping: https://www.muskogeeassessor.com/
- The Assessor states that real-property records are available online and free to the public; the office reports approximately 49,000 real-property parcels.
- The public site links to individual property search and interactive map experiences. No documented bulk parcel API, machine-readable export endpoint, open-data license, or unattended retrieval permission was located in the official material reviewed.
- The County's published CAMA vendor contract identifies the assessment software and vendor-created work product as proprietary and restricts copying/disclosure of those materials without written permission. This is not treated as a blanket legal conclusion about public assessment records; it is a reason to obtain written clarification of export, reuse, and redistribution rights before bulk ingestion.
- **Automation status: individual public lookup only; bulk ingestion pending written permission and a documented export/API.** Do not scrape the search/map UI or treat a publicly viewable record as bulk-use authorization.
- Property fields to request for a permitted assessor export: parcel/account identifier, situs/property address, owner name, legal description, property class/use, land and improvement values, total assessed/appraised value, exemptions, tax year, and sale/transfer date and amount where available. Do not request owner mailing address, DOB, SSN/tax ID, phone, or email for Prob8's property inventory.

**Oklahoma State Courts Network (OSCN) — probate**
- Public docket search: https://www.oscn.net/dockets/Search.aspx
- Probate case codes researched for Oklahoma include `PB`, `PMI`, `PT`, `PC`, `PG`, and `WIL`.
- The Oklahoma AOC bulk-distribution notice prohibits bulk distribution of all or a significant subset of electronic case information. Public case-by-case search is not bulk permission.
- **Automation status: bulk ingestion prohibited on OSCN.** Do not automate broad case enumeration or scrape docket results. Pursue a formal AOC-approved data arrangement or another court source with documented commercial bulk rights. Any individually user-requested case lookup is a separate product capability and must not be converted into a background harvesting feed.

### Indiana

**Indiana Odyssey Public Access (MyCase)**
- Search: https://public.courts.in.gov/mycase/
- Official Terms: https://www.in.gov/courts/policies/tou-mycase/
- Official terms expressly prohibit spiders, robots, intelligent agents, automated extraction/navigation and aggregation beyond ordinary single use. The public portal is not intended for commercial use; bulk access is a separate program.
- **Automation status: prohibited on the public UI.** Do not attempt to automate MyCase. The separate bulk-data program must be evaluated independently.

### Wisconsin

**Wisconsin Circuit Court Access (WCCA / CCAP)**
- Public search: https://wcca.wicourts.gov/case.html
- Official REST agreement: https://www.wicourts.gov/courts/resources/docs/RESTagreementnonstateagency.pdf
- The agreement confirms WCCA records include data entered by clerks or Registers in Probate in each county. REST downloads require a signed subscription. The non-state-agency agreement lists an annual fee of $6,250, requires subscriber website disclosure, and requires downstream records to be updated within seven days after each download.
- **Automation status: signed subscription required.** Public numeric request-per-minute quota was not found; obtain current technical limits from CCAP. Data excludes sealed/confidential records and may not include pre-CCAP historical cases.

### Nebraska

**Nebraska JUSTICE court case information**
- Official service: https://supremecourt.nebraska.gov/e-services/case-information-eservices
- 2026 State Records Board schedule: https://staterecordsboard.nebraska.gov/sites/default/files/doc/NSRB%20Meeting%2001.08.2026%20Complete.pdf
- The 2026 schedule lists a bulk subscriber tier up to 20,000 records/month for $1,000/month, an incremental Court Record Index for $1,200/month, and a nightly full-system copy for $2,000/month.
- **Automation status: paid bulk subscription required.** Confirm current agreement, file schema, probate case-type coverage, sealed-case handling and commercial redistribution terms before enabling.

### Florida

**Broward County Clerk Commercial Data Access API**
- API overview: https://www.browardclerk.org/Web2/Services/AboutAPI
- Technical documentation: https://www.browardclerk.org/Web2/Broward%20Clerk%20Web%20API%20Service%20Technical%20Documentation.pdf
- Request parameters: https://www.browardclerk.org/Web2/Broward%20Clerk%20Web%20API%20Service%20Technical%20Documentation%20-%20Request%20Parameters.pdf
- The commercial API explicitly supports Probate (court_type_code=PR), JSON search by filed/created date and disposition date, 200 results per page, and date ranges up to 31 days. Subscription requires accepting terms, a notarized registration form and purchased API units.
- **Automation status: paid API agreement and purchased units required.** A source-specific worker is implemented but remains disabled until the agreement is approved, BROWARD_PROBATE_API_AUTHORIZED=true, and the API key is supplied. It searches created cases plus dispositions for recurring status updates.
- Active discovery uses `case_disposition_code=open`; the disposition-date refresh remains unfiltered so case closures/status changes are observed. The documented search result fields include case number, caption, case type, court type, filed date, disposition code/date/status, court location, party type/name and case-detail URIs. Personal party fields are not used as property fields.
- Optional case enrichment is enabled only when repository variable `BROWARD_PROBATE_FETCH_CASE_DETAILS=true` is deliberately set. It fetches the case summary and `events_and_documents` resources for active cases, stores event dates/descriptions and non-confidential document labels/page counts, and excludes personal contact/mailing fields. The Clerk states electronic document downloads are not available through this API. Case-summary and event-detail requests each consume API units, so keep enrichment disabled until the commercial account has sufficient purchased units.
- A court case is not automatically a property lead. Candidate creation requires an explicit situs/property address or parcel identifier, or an exact normalized decedent/assessor-owner name match within the same county. Name matches remain review-required candidates, not proof of title or estate ownership.

**Miami-Dade Clerk Monthly Probate Extract**
- Official file layout: https://www.miami-dadeclerk.com/library/FTP_File_Layouts/FTP_Layout_Family.pdf
- The Clerk's March 17, 2026 Family Public Access Folder Description documents PRMOESTCCYYMM.txt, a monthly extract of all parties for probate cases filed the previous month. It is caret-delimited text and includes case number, filing date, case type, party type/name, date of death, and party mailing address.
- **Automation status: commercial account/subscription required.** Party addresses are not necessarily property situs addresses; parcel matching requires assessor/recorder evidence.

**Miami-Dade Clerk Commercial Data Services**
- Official page: https://www.miamidadeclerk.gov/clerk/commercial-data-services.page
- Developer/API docs: https://www2.miamidadeclerk.gov/Developers/content/downloads/API-Docs-JSON.pdf
- Developer portal: https://www2.miamidadeclerk.gov/Developers/
- Official Records API: `GET api/OfficialRecords?parameter1={parameter1}&parameter2={parameter2}&authKey={authKey}&returnType=json`; lookup keys are CFN year + sequence, book + page, or folio.
- Bulk-file API: `GET api/FtpApi/DownloadDirectory?folderName={folderName}&authKey={authKey}&returnType=json`.
- API requires an approved account, authentication key, notarized AOSC-15-18 form and prepaid units. Published charges: $0.20/API unit, $110/month per bulk folder, $420/month for official-record images. Files remain available for 30 days. The Clerk's agreement assigns a maximum requests-per-minute limit to each approved account; the numeric limit is not publicly displayed.
- **Automation status: approved commercial account required.** This is a confirmed deed/official-record reconciliation source, not a verified probate-docket discovery feed.

### Additional confirmed probate bulk programs

**Minnesota Judicial Branch**
- Bulk-data page: https://mncourts.gov/help-topics/court-statistics/bulk-data
- Probate is an explicitly offered **Formal and Informal Probate** extract, delivered weekly on Mondays, limited to public information, under a signed data-use agreement.
- Published fee schedule (May 2025): $500 initial + $40/month. The State delivers a complete pipe-delimited TXT snapshot weekly via a secure method such as SFTP; each new snapshot replaces the previous full file, and the agreement requires destruction of the prior downloaded copy after installation. The extract removes cases that become non-public or are destroyed, so this source needs a replace-snapshot retention adapter rather than historical raw-payload retention.
- This is a direct statewide probate data source, subject to the current extract mapping and signed subscriber agreement.

**North Dakota Court System**
- Bulk-data agreement: https://www.ndcourts.gov/Media/Default/court-administration/information-technology/bulk-data/Bulk%20Data%20-%20Information.pdf
- Annual license: $4,200. The subscriber must download each updated version within 48 hours and remove records later identified as sealed/restricted.
- Confirm probate data fields and file delivery with the Court Administrator before activation.

**Arkansas Administrative Office of the Courts**
- Data request page: https://arcourts.gov/administration/orjs/data-requests
- The AOC expressly accepts company requests for compiled civil, probate and domestic case data. Required documents include the compilation request, compiled-records license agreement and performance bond.
- This is a formal data-compilation program, not an anonymous API. Request probate-only scope, delivery cadence, schema and fees.

**Indiana Office of Court Services - approved bulk data**
- Bulk program: https://www.in.gov/courts/iocs/statistics/bulk-data/
- MyCase's public UI prohibits automation, but the separate approved bulk-data program permits distribution after application approval and signed user agreement.
- Messaging updates are approximately every 15 minutes. Published pricing: $0.10 per open/new case by file drop, $0.15 by messaging, $0.01 per closed case; previously provided updates are free.
- This is the permitted path to evaluate instead of scraping MyCase.

**Polk County, Florida Clerk**
- Bulk subscriber portal: https://pro.polkcountyclerk.net/PRR/Home/BulkDataSubscriber
- Explicitly offers daily weekday Probate court data in ASCII comma-delimited files over secure FTP.
- Published fee: $75/month for daily subscription per court division; historical files $100/year per division. Notarized subscription and bulk-access agreements plus escrow are required.
- This is a particularly direct county-level probate feed.

**Washington State Administrative Office of the Courts**
- Data dissemination page: https://www.courts.wa.gov/appellate_trial_courts/aocwho/?fa=atc_aocwho.display&fileID=msd&section=DataDissemination
- Official Probate Filing Index contains the prior week's probate filings, delivered weekly, for $1,200/year.
- The AOC lists courts currently missing from the index during system reconfiguration; obtain the current missing-court list and index layout before activation.

## Important distinction: public search versus bulk acquisition

A portal may let a person search an individual case while explicitly prohibiting automated collection, commercial reuse, or bulk distribution. Those are different permissions. The source registry records those differences rather than treating every public search page as an ingestion API.

## Worker and schedule

- `npm run seed:sources`: apply the fixed source registry migrations and report researched sources; does not search the internet.
- Broward paid API activation requires source row `authorization_status='approved_contract'`, GitHub Actions secrets `BROWARD_PROBATE_API_KEY` and `BROWARD_PROBATE_API_AUTHORIZED=true`, plus repository variable `BROWARD_PROBATE_INITIAL_START_DATE` for the first historical load. The initial worker checkpoints each 31-day window/page and resumes after interruption.
- `npm run ingest:initial`: initial acquisition from sources with enabled, authorized adapters.
- `npm run sync:nationwide -- --tz=ET|CT|MT|PT|ALL`: recurring incremental acquisition from enabled fixed sources.
- `.github/workflows/probate-source-discovery.yml`: weekly fixed-registry refresh (migration only).
- `.github/workflows/probate-initial-ingestion.yml`: manually dispatched initial acquisition, four-hour maximum.
- `.github/workflows/courthouse-sync.yml`: twice-daily timezone-staggered incremental acquisition.

The workers use `SUPABASE_DB_URL` (or `DATABASE_URL`) from GitHub Actions secrets and write directly to Supabase Postgres. They do not call Vercel to perform ingestion and do not commit acquired records into the Git repository.

## Data model and reconciliation

Raw observations retain source ID, external record ID, original payload, payload hash, first/last-seen timestamps and current-source status. Probate cases are normalized into case events. Where records expose parcel/APN or situs address, the system cross-matches property candidates with assessor and recorder observations. An explicit deed/sale/transfer record can change property availability; a closed probate case by itself cannot. A missing record is marked non-current only after a successful complete source scan, never after a partial/failed run.

## Nationwide coverage status

The nationwide source inventory is a research deliverable, not something to infer from state landing-page links. Each state must be researched for its actual statewide case portal or county-by-county clerk portals, probate case codes, published access rules, search controls, coverage gaps and property-record systems. The source registry must contain those exact endpoints before claiming that a state is connected. The official state-court directory is a starting point for research, not a runtime source: https://www.dcbar.org/for-lawyers/external-resources/legal-links/courts-state-links.


## Census county-equivalent directory foundation

Prob8's county-only hydration path uses the official U.S. Census Bureau 2026 National Counties Gazetteer, downloaded as one state file for each of the 50 states and Washington, D.C. The source provides county-equivalent GEOIDs, names, land/water area, and representative internal-point coordinates. It does not provide parcel ownership, situs addresses, assessor values, probate filings, or estate/property matches.

- Official release directory: https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/
- Files follow the Census `2026_gaz_counties_{state FIPS}.txt` naming pattern.
- Import validates the state FIPS prefix, five-character GEOID, required columns, coordinate bounds, uniqueness, and presence of all 51 state/DC jurisdictions before any database write.
- Writes are batched and idempotent into `public.us_county_directory`; rows are updated only when the source-row SHA-256 changes; each row also retains its official source-file URL.
- Run only after the `DATABASE_URL` secret is configured: `npm run hydrate:us -- --counties-only`.
- The GitHub Actions workflow is manual and requires an explicit confirmation input. It does not run court searches or enable any courthouse adapter.
- County-equivalent geography is a directory/index layer. It must never be counted as property inventory, probate cases, leads, or active listings.


## County coverage reporting

The Census directory supplies county geography only. Prob8 does not create one adapter per county. The reusable `county_data_coverage` view joins the county directory to the fixed source registry and counts only sources that have an approved authorization status, a configured adapter, and no pause reason. A source with no county assignment counts as statewide/nationwide only when its metadata or documented coverage explicitly says so; null county is not treated as nationwide coverage.

Run `npm run coverage:us` after applying the source schema to produce a county-by-county report and state summaries for enabled probate and assessor sources. This is a coverage audit, not a claim that all counties are currently covered. It deliberately distinguishes the number of counties in the Census directory from counties with an operational probate source, an operational assessor source, or both.


### Licensed nationwide assessor enrichment — Regrid API

Prob8 now has a separate Regrid owner-search adapter so nationwide parcel enrichment does not require one custom API integration per county. Regrid documents a US parcel API with owner-name search, county-scoped `path` filtering, a maximum API result limit, and API token authentication. Its API documentation also describes a 10-concurrent / approximately 200-requests-per-minute rate ceiling and record-based billing; Prob8 uses a much more conservative internal default interval and caps each candidate lookup at 25 returned records.

Migration `015_regrid_national_parcel_source.sql` registers exactly one national Regrid source row, not 3,100 county-specific adapters. It remains `agreement_required` and has `targeted_lookup.enabled=false` until a signed/approved commercial agreement, `REGRID_API_TOKEN`, and a reviewed `source_metadata.targeted_lookup` configuration (`enabled=true`, `reviewed=true`, `automation_permitted=true`, HTTPS permission-evidence URL) are supplied. Prob8 resolves each candidate's county path from Regrid's national Verse metadata endpoint, which publishes county/state/path metadata without a parcel-record charge; no hand-maintained county path table is required. The API owner endpoint prefix-matches names, so Prob8 normalizes and exact-validates every returned owner before storing it. Results are audited and passed through the same assessor-to-probate evidence matcher as the existing adapters.

This is a parcel-data integration, not a probate-case feed. It does not create or discover probate cases. It does not grant permission to harvest every owner in a county. Each lookup is candidate-driven and must remain within the signed API plan's permitted use, volume, retention and display terms. Regrid API results are billed by returned parcel records, so the 25-record cap is also a cost-control measure. Identical candidate lookups reuse stored results for 24 hours (our freshness choice), within the provider's maximum permitted 30-day cache window. The provider's 30-day limit is a maximum retention permission, not a freshness guarantee. No Regrid contract, token, source activation, or production lookup is assumed by this code.


## Licensed national probate file feeds

Prob8 now includes a generic CSV/JSONL importer for a licensed national or multi-state probate data feed. This is the integration path for a provider that delivers county/state/national files instead of exposing a documented API. It avoids writing one court scraper per county and uses a reviewed field map to normalize each provider's schema into Prob8's existing probate-event and candidate model.

- Register the provider source with `adapter_key=licensed_probate_csv`, `source_kind=probate_docket` (or `estate_notice`), and `authorization_status=approved_contract`.
- Configure `source_metadata.feed_mapping` with `enabled=true`, `reviewed=true`, `automation_permitted=true`, an HTTPS `permission_evidence` URL, and source column names for `state`, `county`, `case_number`, `decedent_name`, and `case_status`. Optional mappings include filing date, source-provided record-update and source-refresh timestamps, explicit property/situs address, parcel/APN, source URL, and stable external ID. Source-provided record-update and source-refresh dates are stored separately from Prob8's `last_seen_at` timestamp so old vendor snapshots cannot be presented as newly refreshed records. Set `max_records_per_run` to the reviewed contract limit.
- Store the feed file locally in the ingestion worker and run `npm run ingest:licensed-probate -- --source=<source-id> --file=<path> [--format=csv|jsonl]`. CSV is the default; JSONL is also supported. Each import is capped at 250 MB per file and 250,000 records unless a lower reviewed mapping limit is configured. Large deliveries should be chunked by the provider's delivery format.
- Records are sanitized before persistence. DOB, SSN/tax IDs, contact details, generic addresses and party mailing addresses are not copied into the property inventory. Only active cases are promoted, and a property candidate is created only when the feed contains an explicit property/situs address or parcel identifier. Source observations are idempotent and each import is audited with a file hash and run metrics.

Potential national feed counterparties identified in public research include EIS Management (which describes a National Estate Database compiled from probate searches in 3,141 U.S. counties), DCM Services / Probate Finder (which advertises 10.2 million estate records across 3,400+ probate courts), and The Warren Group (which advertises bulk probate/pre-probate/divorce data delivery at county, state, or national level with weekly updates). These are vendor claims and procurement leads—not confirmed Prob8 data licenses, APIs, or rights to redistribute records. Obtain a sample schema, coverage/freshness specification, permitted commercial use, downstream display/redistribution rights, and recurring delivery agreement before enabling any source.


### Parcel freshness and owner-mailing fields

Regrid is an aggregator of county assessor data, not a live county recorder feed. Its API serves the latest dataset Regrid has processed, but county refresh dates differ. Prob8 now carries the county `last_refresh` / parcel `ll_last_refresh` date, the assessor's own `assessor_data_date` when supplied, and a calculated age/status into the stored assessor evidence. Status labels are `recent` (up to 180 days), `aging` (181–365 days), and `stale` (over 365 days); missing dates are `unknown`. These labels are operational thresholds, not a claim that the underlying source changes on that schedule. A stale parcel record must be verified against the county's current assessor/recorder record before being represented as current ownership.

The API's documented token parameter is sent as `token` in the query string. The Verse metadata endpoint supplies county path, FIPS GEOID, last county refresh and assessor data date; it is not itself a parcel record and does not prove ownership.

Prob8 preserves Regrid's assessor owner name and explicit owner mailing fields (including `mailadd`, mailing city/state/ZIP) in assessor evidence because they are relevant public parcel-record fields for property-owner outreach, subject to the signed provider agreement and applicable law. The privacy filter still removes DOB, SSN/tax IDs, phone, email and generic or probate-party mailing addresses. A court party mailing address is never treated as the property's situs address. The default probate-feed sanitizer remains restrictive; owner mailing fields are retained only by the Regrid assessor adapter.


The freshness lineage columns have distinct meanings: `source_record_updated_at` is the date the underlying case/assessor record says it changed; `source_refreshed_at` is when the provider last refreshed or verified its source dataset; `last_seen_at` is when Prob8 last ingested/observed that record. These timestamps must never be substituted for one another.
