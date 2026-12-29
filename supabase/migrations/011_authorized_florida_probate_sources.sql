-- Broward County, Florida: documented paid API includes probate case filings and disposition search.
-- Activation requires a signed commercial data registration, purchased units, and an API key.
ALTER TABLE public.data_sources
  DROP CONSTRAINT IF EXISTS data_sources_authorization_status_check;
ALTER TABLE public.data_sources
  ADD CONSTRAINT data_sources_authorization_status_check
  CHECK (authorization_status IN ('approved_open_license','approved_contract','agreement_required','prohibited','pending_review'));

INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,jurisdiction_timezone,domain,dataset_url,api_url,external_id,
 authorization_status,adapter_key,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('fl-broward-probate-api','court_portal','probate_docket','Broward County Clerk - Commercial Probate Case API','Broward County Clerk of Courts, 17th Judicial Circuit','FL','Broward','ET','api.browardclerk.org',
 'https://www.browardclerk.org/Web2/Services/AboutAPI','https://api.browardclerk.org/api/search_cases_filed.json','broward-probate-commercial-api',
 'agreement_required','broward_clerk_api','https://www.browardclerk.org/Web2/Services/AboutAPI','GET',
 '{"court_type_code":"PR","case_type_code":"All","filing_search":"search_cases_filed.json","disposition_search":"search_disposition.json","page_size":200,"max_date_range_days":31,"incremental_created_date":true,"refresh_dispositions":true}'::jsonb,
 'notarized_commercial_data_registration_and_purchased_units',
 'Official Broward Clerk Commercial Data Access API explicitly supports Probate case type PR, structured JSON search by filed/created date and dispositions, 200 results/page, and paid unit-based access. Subscription requires accepting terms and notarized registration form. Do not activate until the commercial registration is approved and keys/units are issued.',
 'Maximum 200 records/page; provider does not publish a requests-per-minute quota in technical documentation.',
 5000,1000,'Broward County, Florida 17th Judicial Circuit probate filings and disposition updates','2026-12-28',
 'API technical documentation dated May 14, 2021 specifies court_type_code=PR, case_type_code=All, date ranges up to 31 days, page_number, and search_disposition. Incremental worker uses created-date searches plus disposition-date refresh. Purchase API units and confirm current limits/redistribution rights before use.',
 '{"api_overview":"https://www.browardclerk.org/Web2/Services/AboutAPI","api_technical_documentation":"https://www.browardclerk.org/Web2/Broward%20Clerk%20Web%20API%20Service%20Technical%20Documentation.pdf","request_parameters":"https://www.browardclerk.org/Web2/Broward%20Clerk%20Web%20API%20Service%20Technical%20Documentation%20-%20Request%20Parameters.pdf","case_type_code":"PR","api_unit_purchase_required":true,"max_results_per_page":200,"max_date_range_days":31,"collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,adapter_key=EXCLUDED.adapter_key,api_url=EXCLUDED.api_url,jurisdiction_timezone=EXCLUDED.jurisdiction_timezone,
 search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_contract'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Miami-Dade has a separately documented monthly probate extract; this is a paid
-- commercial file product, not the Official Records/deed API.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,jurisdiction_timezone,domain,dataset_url,api_url,external_id,
 authorization_status,adapter_key,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('fl-miami-dade-probate-bulk','county_site','probate_docket','Miami-Dade Clerk - Monthly Probate Case and Party Extract','Miami-Dade Clerk of the Court and Comptroller','FL','Miami-Dade','ET','miamidadeclerk.com',
 'https://www.miami-dadeclerk.com/library/FTP_File_Layouts/FTP_Layout_Family.pdf',NULL,'miami-dade-monthly-probate-extract',
 'agreement_required','miami_dade_probate_bulk','https://www.miamidadeclerk.gov/clerk/commercial-data-services.page','SUBSCRIPTION',
 '{"file":"PRMOESTCCYYMM.txt","cadence":"monthly","contents":"all parties for all probate cases filed the previous month","fields":["case number","filing date","case type description","party type","party full name","date of death","party street/city/state/zip","attorney fields"],"format":"ASCII caret-delimited variable-length records"}'::jsonb,
 'approved_commercial_data_services_account_and_paid_folder_subscription',
 'Official Miami-Dade Clerk Family Public Access Folder Description (revised March 17, 2026) documents a monthly Probate file named PRMOESTCCYYMM.txt containing all parties for all probate cases filed the previous month. Commercial Data Services requires account registration and paid access; confirm that the probate folder is enabled on the account and obtain its current file layout/sample before activation.',
 'Monthly file delivery; no HTTP request quota because delivered through commercial data service.',
 10000,1,'Miami-Dade County, Florida probate filings and party records; monthly cadence','2026-12-28',
 'Strong source-specific probate dataset. The file contains party mailing addresses and date of death; these are not necessarily situs/property addresses. Preserve field provenance and match to parcels using assessor/recorder data. Confirm current subscription, retention/deletion rules, file transfer protocol, and whether historic files are available.',
 '{"official_file_layout":"https://www.miami-dadeclerk.com/library/FTP_File_Layouts/FTP_Layout_Family.pdf","revised":"2026-03-17","file_name_pattern":"PRMOESTCCYYMM.txt","cadence":"monthly","delimiter":"^","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,adapter_key=EXCLUDED.adapter_key,search_url=EXCLUDED.search_url,jurisdiction_timezone=EXCLUDED.jurisdiction_timezone,
 query_parameters=EXCLUDED.query_parameters,access_terms_status=EXCLUDED.access_terms_status,
 permission_basis=EXCLUDED.permission_basis,published_rate_limit=EXCLUDED.published_rate_limit,
 source_coverage=EXCLUDED.source_coverage,research_checked_at=EXCLUDED.research_checked_at,
 research_notes=EXCLUDED.research_notes,source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_contract'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;
