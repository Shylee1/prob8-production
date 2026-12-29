-- One national Regrid API source. County paths are resolved dynamically from Regrid's Verse metadata.
-- This source is deliberately NOT authorized or enabled by this migration.
INSERT INTO public.data_sources
  (id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,domain,
   dataset_url,api_url,external_id,authorization_status,adapter_key,search_url,request_method,
   access_terms_status,permission_basis,published_rate_limit,internal_min_interval_ms,
   max_requests_per_run,source_coverage,research_checked_at,source_metadata)
VALUES
  ('regrid-national-parcels','other','assessor_parcel','Regrid National Parcel API','Regrid',NULL,NULL,
   'app.regrid.com','https://regrid.com/api',
   'https://app.regrid.com/api/v2/parcels/owner','regrid-us-national-parcels',
   'agreement_required','regrid_api','https://support.regrid.com/reference/get_parcels-owner-1','GET',
   'agreement_required',
   'Commercial API access. Obtain and approve a written agreement covering Prob8 commercial use, owner-name searches, caching, retention, display, and permitted request volume before activation.',
   'Regrid documentation: 10 simultaneous requests or approximately 200 requests per minute; account plan and agreement may impose different limits.',
   10000,100,
   'Nationwide US parcel API; county availability and freshness resolved through Regrid Verse metadata',
   '2026-12-28',
   '{"statewide":true,"official_api_docs":"https://support.regrid.com/reference/get_parcels-owner-1","coverage_metadata_endpoint":"https://support.regrid.com/docs/metadata-endpoints","targeted_lookup":{"enabled":false,"reviewed":false,"automation_permitted":false,"internal_min_interval_ms":10000,"max_results":25}}'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  title=EXCLUDED.title,
  publisher=EXCLUDED.publisher,
  adapter_key=EXCLUDED.adapter_key,
  search_url=EXCLUDED.search_url,
  request_method=EXCLUDED.request_method,
  access_terms_status=EXCLUDED.access_terms_status,
  permission_basis=EXCLUDED.permission_basis,
  published_rate_limit=EXCLUDED.published_rate_limit,
  internal_min_interval_ms=EXCLUDED.internal_min_interval_ms,
  max_requests_per_run=EXCLUDED.max_requests_per_run,
  source_coverage=EXCLUDED.source_coverage,
  research_checked_at=EXCLUDED.research_checked_at,
  source_metadata=public.data_sources.source_metadata || jsonb_build_object(
    'statewide',true,
    'official_api_docs','https://support.regrid.com/reference/get_parcels-owner-1',
    'coverage_metadata_endpoint','https://support.regrid.com/docs/metadata-endpoints'
  ),
  authorization_status=CASE
    WHEN public.data_sources.authorization_status='approved_contract'
      THEN public.data_sources.authorization_status
    ELSE 'agreement_required'
  END;
