-- Verified probate-specific court bulk-data programs. These require agreements/subscriptions;
-- they are not activated until the subscriber contract and source adapter are in place.

-- Minnesota: official weekly Probate extract (formal and informal probate).
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('mn-probate-bulk','court_portal','probate_docket','Minnesota Judicial Branch - Formal and Informal Probate Bulk Extract','Minnesota State Court Administrator','MN','mncourts.gov',
 'https://mncourts.gov/help-topics/court-statistics/bulk-data',NULL,'minnesota-probate-bulk-extract',
 'agreement_required','https://mncourts.gov/help-topics/court-statistics/bulk-data','SUBSCRIPTION',
 '{"extract":"Formal and Informal Probate","cadence":"weekly Monday","format":"pipe-delimited TXT","delivery":"secure delivery method selected by SCAO, e.g. SFTP","fields":"official extract mapping document","retention_policy":"replace complete snapshot and destroy prior downloaded copy after successful installation"}'::jsonb,
 'signed_paid_data_use_agreement','Official Minnesota Judicial Branch states Probate is one of seven bulk extracts, delivered weekly Monday, only public information, under signed data use agreement. Published May 2025 fee schedule: $500 initial plus $40/month.',
 'Weekly delivery; no HTTP request quota because delivered as a bulk extract.',
 10000,1,'Minnesota statewide court probate records in the Formal and Informal Probate extract','2026-12-28',
 'Excellent direct probate feed. Request extract mapping, signed ongoing subscriber agreement, current pricing and delivery method from State Court Administrator. SCAO makes a complete file available weekly via secure delivery (e.g. SFTP); each weekly file replaces the prior complete snapshot and the subscriber must destroy the prior downloaded copy after installation. The file changes to remove cases that become non-public or are destroyed. Do not retain prior raw snapshots.',
 '{"bulk_page":"https://mncourts.gov/help-topics/court-statistics/bulk-data","fee_schedule":"https://mncourtsdocs.courts.state.mn.us/mncourtsgov/media/Research-Evaluation/Fee-Schedule.pdf","public_case_lookup":"https://publicaccess.courts.state.mn.us/CaseSearch","initial_fee_usd":500,"monthly_fee_usd":40,"cadence":"weekly Monday","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- North Dakota: statewide court bulk-data license with ongoing refresh obligations.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('nd-court-bulk','court_portal','probate_docket','North Dakota Court System - Bulk Data Access','North Dakota Court System / State Court Administrator','ND','ndcourts.gov',
 'https://www.ndcourts.gov/Media/Default/court-administration/information-technology/bulk-data/Bulk%20Data%20-%20Information.pdf',NULL,'north-dakota-court-bulk-data',
 'agreement_required','https://www.ndcourts.gov/Media/Default/court-administration/information-technology/bulk-data/Bulk%20Data%20-%20Information.pdf','LICENSED_BULK_FILE',
 '{"delivery":"court records database bulk download","update_requirement":"download updated records within 48 hours after each new version","restricted_records":"remove sealed/restricted records when identified"}'::jsonb,
 'annual_bulk_license_required','Official North Dakota Court System Bulk Data Access Agreement grants a non-exclusive license for $4,200/year and requires subscriber to download updated records within 48 hours of new version; records restricted/sealed must be removed.',
 'Periodic source updates; subscriber must retrieve each new version within 48 hours.',
 10000,1,'North Dakota statewide court records database; verify included probate fields and case types in technical specification','2026-12-28',
 'Request data dictionary, delivery location, update notification method, probate field coverage and commercial redistribution scope. Agreement is personal/non-transferable.',
 '{"agreement":"https://www.ndcourts.gov/Media/Default/court-administration/information-technology/bulk-data/Bulk%20Data%20-%20Information.pdf","annual_fee_usd":4200,"update_sla_hours":48,"collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Arkansas: AOC explicitly offers compiled civil, probate and domestic case data.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('ar-probate-compiled','court_portal','probate_docket','Arkansas Judiciary - Compiled Probate Case Data','Arkansas Administrative Office of the Courts / Office of Research and Justice Statistics','AR','arcourts.gov',
 'https://arcourts.gov/administration/orjs/data-requests',NULL,'arkansas-probate-compiled-data',
 'agreement_required','https://arcourts.gov/administration/orjs/data-requests','REQUEST',
 '{"data_class":"compiled civil, probate or domestic case data","required_documents":["Request for Compilation of Court Information from AOC","Compiled Records License Agreement","Performance Bond for AOC License Agreement"],"compliance":"Administrative Order 19"}'::jsonb,
 'formal_compilation_license_and_performance_bond','Official Arkansas AOC data request page expressly provides a company process for compiled civil, probate and domestic case data, requiring application, license agreement and performance bond. Not an anonymous public API.',
 'Delivery schedule and rate limits are negotiated in approved data request; not published.',
 10000,1,'Arkansas statewide court records subject to Administrative Order 19 and AOC data compilation approval','2026-12-28',
 'Submit request for probate-only compiled case data; obtain schema, fee, cadence, refresh/deletion notices and performance bond requirements before building file importer.',
 '{"official_request_page":"https://arcourts.gov/administration/orjs/data-requests","public_case_search":"https://caseinfonew.arcourts.gov","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Indiana: MyCase public UI is prohibited for automation, but the official bulk program
-- allows approved subscribers to receive new/changed case data by file-drop or messaging.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('in-court-bulk','court_portal','probate_docket','Indiana Office of Court Services - Approved Bulk Case Data','Indiana Supreme Court / Office of Judicial Administration','IN','www.in.gov',
 'https://www.in.gov/courts/iocs/statistics/bulk-data/',NULL,'indiana-approved-bulk-case-data',
 'agreement_required','https://www.in.gov/courts/iocs/statistics/bulk-data/','SUBSCRIPTION',
 '{"methods":["monthly file drop","messaging method updates approximately every 15 minutes"],"pricing":{"closed_case_usd":0.01,"open_or_new_case_file_drop_usd":0.10,"open_or_new_case_messaging_usd":0.15,"prior_updates_usd":0}}'::jsonb,
 'application_and_signed_user_agreement_required','Official Indiana Office of Court Services accepts bulk distribution applications under Administrative Rule 9(F); approved applicants must execute a User Agreement. Messaging method updates changes approximately every 15 minutes. Published fees are per case.',
 'Messaging updates approximately every 15 minutes; file-drop currently monthly.',
 10000,100,'Indiana statewide court records; only approved non-confidential data and approved scope','2026-12-28',
 'Use this approved bulk program, not the prohibited public MyCase UI. Application approval and signed agreement required. Obtain schema, case-type coverage (including probate), distribution protocol, confidentiality scrubs and redistribution terms.',
 '{"official_bulk_page":"https://www.in.gov/courts/iocs/statistics/bulk-data/","official_policy":"https://www.in.gov/courts/iocs/files/pubs-trial-court-bulk-data.pdf","contact":"courtdatarequests@courts.in.gov","messaging_update_minutes":15,"collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Polk County Florida: daily Probate court case files, directly relevant to estate discovery.
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('fl-polk-probate-bulk','county_site','probate_docket','Polk County Clerk - Daily Probate Court Bulk Data','Polk County Clerk of Courts','FL','Polk','pro.polkcountyclerk.net',
 'https://pro.polkcountyclerk.net/PRR/Home/BulkDataSubscriber',NULL,'polk-county-probate-bulk',
 'agreement_required','https://pro.polkcountyclerk.net/PRR/Home/BulkDataSubscriber','SECURE_FTP',
 '{"data":"Probate court daily files","cadence":"Monday-Friday daily","format":"ASCII comma-delimited","historical":"available by request","price":{"daily_subscription_usd_month":75,"historical_usd_year":100}}'::jsonb,
 'notarized_subscription_and_bulk_access_agreements','Official Clerk bulk data page explicitly offers Probate court bulk data, daily Monday-Friday secure FTP files, ASCII comma-delimited format, $75/month per court division and $100/year for historical files. Commercial purchasers must sign and notarize Subscription Service Agreement and Bulk Data Access agreements and establish escrow deposit.',
 'Daily weekday file delivery; no HTTP rate limit (secure FTP subscriber delivery).',
 10000,1,'Polk County, Florida Probate Court','2026-12-28',
 'Highly relevant source. Apply for Probate division daily data and obtain file layouts, FTP credentials, case event fields, update/correction protocol, record removal/expungement notices and commercial republication permissions.',
 '{"official_bulk_portal":"https://pro.polkcountyclerk.net/PRR/Home/BulkDataSubscriber","daily_subscription_usd_month":75,"historical_usd_year":100,"cadence":"weekdays","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;

-- Washington State: official weekly Probate Filing Index (state-level court bulk index).
INSERT INTO public.data_sources
(id,provider,source_kind,title,publisher,jurisdiction_state,domain,dataset_url,api_url,external_id,
 authorization_status,search_url,request_method,query_parameters,access_terms_status,permission_basis,
 published_rate_limit,internal_min_interval_ms,max_requests_per_run,source_coverage,research_checked_at,research_notes,source_metadata)
VALUES
('wa-probate-filing-index','court_portal','probate_docket','Washington Courts - Probate Filing Index','Washington State Administrative Office of the Courts','WA','courts.wa.gov',
 'https://www.courts.wa.gov/appellate_trial_courts/aocwho/?fa=atc_aocwho.display&fileID=msd&section=DataDissemination',NULL,'washington-probate-filing-index',
 'agreement_required','https://www.courts.wa.gov/appellate_trial_courts/aocwho/?fa=atc_aocwho.display&fileID=msd&section=DataDissemination','SUBSCRIPTION',
 '{"index":"Probate Filing Index","cadence":"weekly","coverage":"Superior Court probate filings; listed courts excluded during system reconfiguration"}'::jsonb,
 'annual_public_index_subscription','Official Washington Courts AOC page lists a public Probate Filing Index containing the prior week probate filings at $1,200/year. The page explicitly lists missing courts while AOC reconfigures its processes.',
 'Weekly index distribution; no HTTP request quota because delivered as subscription index.',
 10000,1,'Washington Superior Court probate filings; documented missing-court exclusions apply','2026-12-28',
 'Request data dissemination agreement, index layout, distribution mechanism, update/delete handling, list of currently missing courts and commercial republication terms.',
 '{"official_index_page":"https://www.courts.wa.gov/appellate_trial_courts/aocwho/?fa=atc_aocwho.display&fileID=msd&section=DataDissemination","annual_fee_usd":1200,"cadence":"weekly","collector_enabled":false}'::jsonb)
ON CONFLICT(id) DO UPDATE SET
 title=EXCLUDED.title,search_url=EXCLUDED.search_url,query_parameters=EXCLUDED.query_parameters,
 access_terms_status=EXCLUDED.access_terms_status,permission_basis=EXCLUDED.permission_basis,
 published_rate_limit=EXCLUDED.published_rate_limit,source_coverage=EXCLUDED.source_coverage,
 research_checked_at=EXCLUDED.research_checked_at,research_notes=EXCLUDED.research_notes,
 source_metadata=EXCLUDED.source_metadata,
 authorization_status=CASE WHEN public.data_sources.authorization_status='approved_open_license'
 THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END;
