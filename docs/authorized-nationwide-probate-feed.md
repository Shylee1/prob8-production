# Authorized nationwide probate feed

Prob8 uses one feed contract for both initial acquisition and recurring updates. The ingestion worker does not scrape a court portal or infer permission from public access.

## Required runtime configuration

Configure these GitHub Actions repository secrets and the production runtime environment:

- `DATABASE_URL`: production PostgreSQL connection string.
- `PROBATE_DATA_API_URL`: HTTPS endpoint for a provider whose agreement expressly permits commercial, nationwide bulk probate/property ingestion.
- `PROBATE_DATA_API_KEY`: bearer token, if required by the provider.
- `PROBATE_DATA_API_AUTHORIZED`: exact string `true`, set only after the provider agreement and permitted use have been verified.

The endpoint is also checked by Prob8's external-URL safety validator. Never put credentials in the endpoint URL.

## Feed response

Return either a JSON array of complete Prob8 `PropertyRecord` objects for a single response, or a paginated object:

```json
{
  "properties": [],
  "nextCursor": "opaque-provider-cursor-or-null"
}
```

Prob8 requests `limit=500`, `mode=initial|incremental`, and (after page one) `cursor=<opaque cursor>`. The provider must return stable cursor pagination and complete records. Required fields include id, address, city, state (two-letter uppercase), county, zip, probateCaseNumber, and lastSyncedAt; the rest must satisfy the application's PropertyRecord contract.

## Run modes

- Initial full acquisition: `npm run ingest:initial` or manually dispatch **Prob8 Initial Nationwide Probate Acquisition** after configuring the secrets and confirming the provider agreement.
- Recurring updates: existing Mon–Fri timezone-staggered courthouse workflow calls the same worker in incremental mode.

The worker deduplicates records by state/county/APN-or-address/case number, persists in batches of 500, uses a 30-second request timeout, and stops on authorization, access-denied, or repeated-cursor errors. On 429/503 it honors numeric Retry-After (bounded to 15 minutes) and then stops the run rather than changing IP identity or bypassing a challenge.

## Important operational distinction

Creating the worker and schedule does not supply the licensed source dataset or production database. The initial run is executable only after the above provider and database secrets are configured. A provider that only offers a public case-search UI is not a substitute for a contracted bulk feed.
