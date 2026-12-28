-- State court/property sources with documented retrieval channels and restrictions.
-- Published limits are recorded separately from conservative internal pacing defaults.

-- Oklahoma OSCN: official court records notice says bulk distribution of electronic
-- case information is not allowed (2009 OK 78). Human search remains available.
UPDATE public.data_sources SET
 authorization_status='prohibited',
 access_terms_status='bulk_distribution_prohibited',
 permission_basis='Oklahoma AOC notice of fees/costs cites In the Matter of Public Access to Electronic Case Information, 2009 OK 78, and states bulk distribution of electronic case information is not allowed.',
 published_rate_limit=NULL,
 source_coverage='Statewide participating district courts; public lookup only, no bulk automated collection',
 research_checked_at='2026-12-28',
 research_notes='Official OSCN public docket search is a human lookup interface. Official AOC notice explicitly states bulk distribution of electronic case information is not allowed. The public form exposes county, party, case type, filing date and closed date filters, but that does not override the bulk-distribution restriction. Do not schedule unattended bulk searches.'
WHERE id='ok-oscn-probate';

UPDATE public.data_sources SET
 access_terms_status='api_only_person_centric_no_bulk',
 permission_basis='ODCR Terms of Service allow automated access only through its API. Its official FAQ says those APIs are person-centric and that bulk distribution of large quantities is not available.',
 published_rate_limit=NULL,
 source_coverage='Participating Oklahoma courts; provider API is person-centric, not bulk case discovery',
 research_checked_at='2026-12-28',
 research_notes='Request provider API access and exact rate/retention terms. API may support individual case/party refreshes after case identifiers are independently obtained; it is not a source for bulk discovery of every newly filed probate case.'
WHERE id='ok-odcr-api';

-- Indiana MyCase: explicit no-automation / no commercial-use terms.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('in-mycase-public','court_portal','probate_docket','Indiana Odyssey Public Access - MyCase','Indiana Supreme Court / Office of Judicial Administration','IN','public.courts.in.gov',
 'https://public.courts.in.gov/mycase/','https://public.courts.in.gov/mycase/','indiana-mycase',
 'prohibited','https://www.in.gov/courts/policies/tou-mycase/','GET',
 '{"search_modes":["case number","party name","attorney"],"bulk_access":"separate bulk data applications"}'::jsonb,
 'automation_and_commercial_use_prohibited','Official MyCase Terms prohibit spiders, robots, intelligent agents, automated extraction/navigation, aggregation and copying beyond ordinary single use. Public portal is expressly not intended for commercial use; bulk access is a separate program.',
 NULL,10000,0,'Statewide Odyssey-participating courts; most Indiana courts','2026-12-28',
 'Do not automate MyCase. Research the separate official bulk data application and terms before considering any alternate feed.',
 '{"official_terms":"https://www.in.gov/courts/policies/tou-mycase/","official_help":"https://www.in.gov/courts/help/mycase/","bulk_program":"https://www.in.gov/courts/"}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 source_coverage=EXCLUDED.source_coverage,research_checked_at=EXCLUDED.research_checked_at,
 research_notes=EXCLUDED.research_notes,source_metadata=EXCLUDED.source_metadata,
 authorization_status=EXCLUDED.authorization_status;

-- Wisconsin WCCA: statewide probate case data entered by clerks/Register in Probate;
-- REST interface is available by signed annual subscription, not anonymous scraping.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('wi-wcca-rest','court_portal','probate_docket','Wisconsin Circuit Court Access (WCCA) REST subscription','Wisconsin Supreme Court / Consolidated Court Automation Programs','WI','wcca.wicourts.gov',
 'https://wcca.wicourts.gov/case.html','https://wcca.wicourts.gov/','wisconsin-wcca-rest',
 'agreement_required','https://www.wicourts.gov/courts/resources/docs/RESTagreementnonstateagency.pdf','REST',
 '{"interface":"WCCA REST","probate_records":"Register in Probate case-management entries","refresh_requirement":"update all downstream records within 7 days of each download"}'::jsonb,
 'signed_subscription_required','Official REST agreement describes data access/download via WCCA REST. Non-state agency agreement lists annual subscription fee $6,250; subscriber must identify websites displaying data and keep published data updated within 7 days. The agreement limits data to public WCCA records and excludes sealed/confidential data.',
 'No public numeric request-per-minute quota found in agreement; request current technical limits from CCAP.',
 10000,100,'Wisconsin circuit courts using CCAP; data begins at each county system implementation unless back-loaded','2026-12-28',
 'Strong candidate for licensed nationwide-system adapter after Prob8 executes the current agreement and receives REST technical specifications. Contact WCCAREST@wicourts.gov. Keep current-only publication and required disclosure.',
 '{"public_search":"https://wcca.wicourts.gov/case.html","rest_agreement":"https://www.wicourts.gov/courts/resources/docs/RESTagreementnonstateagency.pdf","annual_subscription_usd":6250,"update_within_days":7,"contact":"WCCAREST@wicourts.gov"}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Nebraska JUSTICE: official 2026 schedule prices bulk subscriber and nightly index products.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('ne-justice-volume','court_portal','probate_docket','Nebraska JUSTICE court case information services','Nebraska Judicial Branch / Nebraska.gov','NE','supremecourt.nebraska.gov',
 'https://supremecourt.nebraska.gov/e-services/case-information-eservices',NULL,'nebraska-justice-volume',
 'agreement_required','https://supremecourt.nebraska.gov/e-services/case-information-eservices','SUBSCRIPTION',
 '{"products":["bulk subscriber up to 20000 records/month","incremental Court Record Index for new and sealed cases","nightly full JUSTICE system copy"]}'::jsonb,
 'paid_bulk_subscription','Official 2026 Nebraska State Records Board schedule lists JUSTICE bulk subscriber up to 20,000 records/month at $1,000/month; incremental Court Record Index at $1,200/month; nightly full system copy at $2,000/month. Confirm current service agreement, permitted use and file formats with Nebraska.gov.',
 'Subscriber contract quota; published bulk tier 20000 records/month. Nightly full-copy cadence is stated in product schedule.',
 10000,100,'Nebraska JUSTICE county, district and appellate court records; probate coverage/file layout to confirm with vendor','2026-12-28',
 'A real state-level bulk-data route exists, but it is paid and requires enrollment. Obtain current schema, probate case-type coverage, incremental index format, sealed-case handling and commercial redistribution terms before enabling.',
 '{"official_service":"https://supremecourt.nebraska.gov/e-services/case-information-eservices","2026_schedule":"https://staterecordsboard.nebraska.gov/sites/default/files/doc/NSRB%20Meeting%2001.08.2026%20Complete.pdf","bulk_tier_usd_month":1000,"bulk_tier_records_month":20000,"incremental_index_usd_month":1200,"nightly_full_copy_usd_month":2000}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Miami-Dade Clerk commercial data service: actual documented bulk files and APIs.
-- This record is for Official Records/deed reconciliation, not probate docket discovery.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('fl-miami-dade-official-records-api','county_site','recorder_deed','Miami-Dade Clerk Commercial Data Services - Official Records','Miami-Dade Clerk of the Court and Comptroller','FL','Miami-Dade','www2.miamidadeclerk.gov',
 'https://www2.miamidadeclerk.gov/Developers/','https://www2.miamidadeclerk.gov/Developers/api/OfficialRecords','miami-dade-official-records',
 'agreement_required','https://www2.miamidadeclerk.gov/Developers/content/downloads/API-Docs-JSON.pdf','GET',
 '{"endpoint":"api/OfficialRecords?parameter1={parameter1}&parameter2={parameter2}&authKey={authKey}&returnType=json","lookup_modes":{"CFN":"parameter1=4-digit CFN year; parameter2=R plus CFN sequence","book_page":"parameter1=4-digit book; parameter2=page","folio":"parameter1=folio number; parameter2=FN"},"bulk_files":"api/FtpApi/DownloadDirectory?folderName={folderName}&authKey={authKey}&returnType=json"}'::jsonb,
 'approved_account_and_paid_usage_required','Official Clerk Commercial Data Services offers programmatic APIs and daily/weekly/monthly bulk files. API requires approved developer account, authentication key, notarized AOSC-15-18 form and prepaid units. API usage $0.20/unit; bulk folders $110/month; official-record images FTP $420/month. Agreement imposes provider-defined max requests/minute; public numeric quota not displayed.',
 'Provider assigns maximum requests per minute to approved accounts; obtain exact value in account agreement.',
 5000,100,'Miami-Dade County Official Records, including recorded deeds; not a verified probate-docket feed',
 '2026-12-28',
 'Use this adapter for official-record/deed evidence and property transfer reconciliation. Bulk folder files remain available for 30 days. API lookup requires CFN/book-page/folio identifiers; bulk FTP/API is the acquisition route for newly recorded records. Do not treat this as a probate-case source.',
 '{"api_docs":"https://www2.miamidadeclerk.gov/Developers/content/downloads/API-Docs-JSON.pdf","developer_portal":"https://www2.miamidadeclerk.gov/Developers/","registration":"https://www2.miamidadeclerk.gov/Developers/Account/Register","official_page":"https://www.miamidadeclerk.gov/clerk/commercial-data-services.page","api_unit_usd":0.20,"bulk_folder_usd_month":110,"official_record_images_usd_month":420,"file_retention_days":30,"collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;
