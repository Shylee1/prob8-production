# Prob8 Nationwide Public-Records Discovery & Ingestion

Prob8 discovers and collects public-record datasets itself. A commercial nationwide feed is optional and is not a prerequisite.

## Data acquisition layers

1. **Source discovery:** recurring searches of the ArcGIS public content catalog and Socrata public-data catalog, scoped across all 50 states and DC, for probate dockets, estate notices, assessor parcels, recorder/deed indexes, tax rolls and GIS datasets.
2. **Source registry:** every discovered endpoint is stored with publisher, jurisdiction (only when supported by source metadata), dataset/API URL, license text/link, terms link, attribution, source type, discovery query, last check and operational status.
3. **Permission gate:** a dataset is automatically eligible only when it is publicly shared and carries an explicit recognized open-license signal that does not indicate non-commercial or no-derivatives restrictions. Missing or ambiguous terms remain `pending_review`. A public URL alone is not permission.
4. **Collectors:** Socrata SODA JSON and ArcGIS Feature Service collectors paginate through source records, retain the original JSON and geometry, hash each observation, and upsert by stable source/record identity.
5. **Probate normalization:** structured probate/estate datasets are normalized into case events. When the source supplies a property address or APN, a durable probate-property candidate is created.
6. **Assessor/deed reconciliation:** assessor, tax-roll and recorder observations are matched against probate candidates by normalized APN or address. An explicit deed/sale/transfer record marks the property unavailable; a closed probate case alone does not imply that the real estate sold.
7. **History and freshness:** raw observations, first/last-seen timestamps, source ingestion runs, payload hashes, and case/property evidence are retained. A record absent from a successfully completed full source scan is marked non-current at that source; it is not deleted from the historical registry.

## Workers and schedules

- `npm run discover:nationwide`: discover/update source catalog records across the 51 U.S. jurisdictions.
- `npm run ingest:initial`: full initial collection from approved open-licensed Socrata and ArcGIS sources.
- `npm run sync:nationwide -- --tz=ET|CT|MT|PT|ALL`: recurring jurisdiction-timezone batch. The existing courthouse schedule invokes the worker twice daily across the four timezone groups.
- `.github/workflows/probate-source-discovery.yml`: weekly catalog rediscovery plus manual dispatch.
- `.github/workflows/probate-initial-ingestion.yml`: manual initial bootstrap with a four-hour execution window.

The worker applies `supabase/migrations/006_nationwide_source_registry.sql` before running. It requires the production PostgreSQL `DATABASE_URL`; it does not require `PROBATE_DATA_API_URL`, a paid data vendor, or a provider API key for the public catalogs.

## Safety, reliability and access behavior

- Use the official catalog/API endpoints, a descriptive User-Agent, bounded request timeouts, sequential requests and conservative pacing.
- Respect source licenses, terms, API limits and attribution.
- Stop a source on 401/403/429/503 or access challenges. Do not rotate identities/IPs, solve CAPTCHAs, impersonate browsers, or bypass access controls.
- Failed or partial scans never mark missing records as removed.
- No property is labeled sold/unavailable solely because a probate case closed.
- Sources without explicit open reuse terms remain discoverable but are not automatically collected.

## Current coverage boundary

This implementation provides working catalog discovery and collectors for public Socrata and ArcGIS Feature Services. It creates a durable raw-observation registry and normalizes structured probate/estate datasets when those catalogs expose them. It does **not** claim that every county publishes probate dockets through these two catalogs, nor does it yet contain a verified live adapter for every state/county court portal. Court portal adapters must be enabled individually only after their exact access terms and permitted retrieval method are established. The existing descriptive adapter directory is not evidence of coverage.

A nationwide discovery run and real ingestion require the production PostgreSQL secret to be configured. No acquisition is reported complete until the worker runs and its source-level ingestion metrics confirm it.
