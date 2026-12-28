-- Fixed, researched source registry. This migration does not enable automation by itself.
ALTER TABLE public.data_sources
  ADD COLUMN IF NOT EXISTS adapter_key text,
  ADD COLUMN IF NOT EXISTS search_url text,
  ADD COLUMN IF NOT EXISTS request_method text NOT NULL DEFAULT 'GET',
  ADD COLUMN IF NOT EXISTS query_parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS access_terms_status text NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS permission_basis text,
  ADD COLUMN IF NOT EXISTS published_rate_limit text,
  ADD COLUMN IF NOT EXISTS internal_min_interval_ms integer NOT NULL DEFAULT 10000,
  ADD COLUMN IF NOT EXISTS max_requests_per_run integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS source_coverage text,
  ADD COLUMN IF NOT EXISTS research_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS research_notes text;

-- Oklahoma State Courts Network: official statewide docket portal. Its form exposes
-- county, party, case-type, filing-date and closed-date searches. The precise POST
-- field contract and unattended-use permission have not been published/verified.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('ok-oscn-probate','court_portal','probate_docket','Oklahoma State Courts Network - District Court Dockets','Oklahoma Supreme Court / Administrative Office of the Courts','OK','www.oscn.net',
 'https://www.oscn.net/dockets/Search.aspx',NULL,'oscn-district-dockets',
 'pending_review','https://www.oscn.net/dockets/Search.aspx','POST',
 '{"county":"county selector on official form","party_last_name":"official party search","party_first_name":"official party search","case_type":["PB","PMI","PT","PC","PG","WIL"],"filed_after":"official date-range filter","filed_before":"official date-range filter","closed_after":"official date-range filter","closed_before":"official date-range filter"}'::jsonb,
 'unverified','Official public search portal; public visibility confirmed. No published automated request allowance or numeric rate limit verified. Search form field names and response contract require source-specific verification.',
 NULL,10000,100,'Statewide participating district courts; per-county record availability varies','2026-12-28',
 'OSCN help states docket data is retrieved from working appellate and district court dockets, appears close to real time, and county coverage varies. Current portal can present a human-verification challenge. Do not automate around it; verify official automation permission and form contract first. Probate case types confirmed from Oklahoma court-clerk handbook: PB, PMI, PT, PC, PG, WIL.',
 '{"official_search":"https://www.oscn.net/dockets/Search.aspx","official_help":"https://www.oscn.net/applications/oscn/simplehelp.asp?helpcontextid=5","official_available_records":"https://www.oscn.net/dockets/Default.aspx","statewide":true,"case_types":["PB","PMI","PT","PC","PG","WIL"],"collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,publisher=EXCLUDED.publisher,search_url=EXCLUDED.search_url,
 query_parameters=EXCLUDED.query_parameters,access_terms_status=EXCLUDED.access_terms_status,
 permission_basis=EXCLUDED.permission_basis,published_rate_limit=EXCLUDED.published_rate_limit,
 source_coverage=EXCLUDED.source_coverage,research_checked_at=EXCLUDED.research_checked_at,
 research_notes=EXCLUDED.research_notes,source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- ODCR publishes public court dockets and explicitly permits automated access only via its API.
-- Its API access is requested through its contact channel; no public endpoint/contract or
-- published request limit has been confirmed. Do not scrape the human search UI.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('ok-odcr-api','court_portal','probate_docket','On Demand Court Records - Court Data API','KellPro Inc. / participating Oklahoma courts','OK','odcr.com',
 'https://odcr.com/',NULL,'odcr-court-records-api',
 'agreement_required','https://odcr.com/terms','GET','{"search":"person-centric case/party search; exact API schema supplied by provider"}'::jsonb,
 'api_only_automated_access','ODCR Terms of Service expressly prohibit automated access except through its API; provider states interested entities may contact it for API access. API contract must be obtained before enabling.',
 NULL,10000,100,'Participating Oklahoma courts; source coverage listed by ODCR','2026-12-28',
 'Public UI terms prohibit automated mechanisms unless using the API. Provider FAQ describes API as person-centric, not bulk; do not infer bulk rights. Request API documentation, allowed use, fields, retention and rate limits from KellPro.',
 '{"terms":"https://odcr.com/terms","pricing":"https://odcr.com/pricing","api_contact":"https://odcr.com/terms","status_page":"https://webserver3.odcr.com/status","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Oklahoma County Clerk: official public real-estate/UCC records server. Public online
-- access is confirmed, but unattended commercial query permissions and rate limits are not.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('ok-oklahoma-county-clerk-deeds','county_site','recorder_deed','Oklahoma County Clerk - Registrar of Deeds public records','Oklahoma County Clerk','OK','Oklahoma','www.oklahomacounty.org',
 'https://www.oklahomacounty.org/elected-offices/county-clerk/records',NULL,'oklahoma-county-registrar-of-deeds',
 'pending_review','https://www.oklahomacounty.org/elected-offices/county-clerk/records','GET',
 '{"search_fields":"not verified; follow official OKCC.ONLINE public records link"}'::jsonb,
 'public_web_access_automation_unverified','County Clerk confirms public online access to real estate and UCC filings via OKCC.ONLINE. No automated access permission or rate limit verified. Certain document types are unavailable online.',
 NULL,10000,100,'Oklahoma County','2026-12-28',
 'Official page says real-estate/UCC records are publicly accessible online, subject to update delays and document-type exclusions. Follow the clerk-hosted link to OKCC.ONLINE; do not guess its query endpoints.',
 '{"official_records_page":"https://www.oklahomacounty.org/elected-offices/county-clerk/records","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 source_coverage=EXCLUDED.source_coverage,research_checked_at=EXCLUDED.research_checked_at,
 research_notes=EXCLUDED.research_notes,source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Tulsa County Assessor: official records/data requests, not an open query API.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('ok-tulsa-assessor-data','county_site','assessor_parcel','Tulsa County Assessor - assessment and parcel data','Tulsa County Assessor','OK','Tulsa','assessor.tulsacounty.org',
 'https://assessor.tulsacounty.org/',NULL,'tulsa-county-assessor-records',
 'agreement_required','https://assessor.tulsacounty.org/documents/info/RecordsReproductionPolicy/ReproductionPolicy.pdf','REQUEST',
 '{"available_formats":["Access","Excel","delimited text","SHP parcel GIS"],"request_channel":"Assessor-DataRequest@tulsacounty.org"}'::jsonb,
 'commercial_data_request_fee','Official 2025 records reproduction policy states commercial custom data extraction is billed at $50/hour with one-hour minimum; no self-service API or automated-query permission documented.',
 NULL,10000,0,'Tulsa County','2026-12-28',
 'Official policy identifies assessor data exports and GIS parcel datasets as available by request, with commercial fees. Assessor is not legal repository of ownership records; County Clerk is. Do not automate the public website as if it were an API.',
 '{"policy":"https://assessor.tulsacounty.org/documents/info/RecordsReproductionPolicy/ReproductionPolicy.pdf","request_email":"Assessor-DataRequest@tulsacounty.org","commercial_custom_extraction_usd_per_hour":50,"collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 source_coverage=EXCLUDED.source_coverage,research_checked_at=EXCLUDED.research_checked_at,
 research_notes=EXCLUDED.research_notes,source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;
