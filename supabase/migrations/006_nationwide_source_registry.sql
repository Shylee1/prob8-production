-- Durable registry for discovered public probate, assessor, recorder and notice sources.
CREATE TABLE IF NOT EXISTS public.data_sources (
  id text PRIMARY KEY,
  provider text NOT NULL CHECK (provider IN ('arcgis_hub','socrata','court_portal','county_site','other')),
  source_kind text NOT NULL CHECK (source_kind IN ('probate_docket','estate_notice','assessor_parcel','recorder_deed','tax_roll','gis','unknown')),
  title text NOT NULL,
  publisher text,
  jurisdiction_state char(2),
  jurisdiction_county text,
  jurisdiction_timezone char(2),
  domain text NOT NULL,
  dataset_url text NOT NULL,
  api_url text,
  external_id text,
  license_name text,
  license_url text,
  terms_url text,
  attribution text,
  authorization_status text NOT NULL DEFAULT 'pending_review'
    CHECK (authorization_status IN ('approved_open_license','agreement_required','prohibited','pending_review')),
  discovery_query text,
  source_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  discovered_at timestamptz NOT NULL DEFAULT now(),
  last_checked_at timestamptz,
  last_success_at timestamptz,
  last_cursor text,
  last_modified_at timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0,
  paused_reason text,
  next_eligible_at timestamptz,
  UNIQUE(provider, domain, external_id)
);
CREATE INDEX IF NOT EXISTS data_sources_jurisdiction_kind_idx
  ON public.data_sources(jurisdiction_state, source_kind, authorization_status);
CREATE INDEX IF NOT EXISTS data_sources_due_idx
  ON public.data_sources(authorization_status, last_success_at);

CREATE TABLE IF NOT EXISTS public.source_observations (
  id bigserial PRIMARY KEY,
  source_id text NOT NULL REFERENCES public.data_sources(id) ON DELETE RESTRICT,
  external_record_id text NOT NULL,
  record_kind text NOT NULL,
  jurisdiction_state char(2),
  jurisdiction_county text,
  payload jsonb NOT NULL,
  payload_sha256 char(64) NOT NULL,
  source_record_updated_at timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  is_current boolean NOT NULL DEFAULT true,
  UNIQUE(source_id, external_record_id)
);
CREATE INDEX IF NOT EXISTS source_observations_kind_state_idx
  ON public.source_observations(record_kind, jurisdiction_state, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS source_observations_payload_gin_idx
  ON public.source_observations USING gin(payload);

CREATE TABLE IF NOT EXISTS public.source_ingestion_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id text NOT NULL REFERENCES public.data_sources(id) ON DELETE RESTRICT,
  run_mode text NOT NULL CHECK (run_mode IN ('initial','incremental','discovery')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running','completed','partial','failed','paused')),
  pages_fetched integer NOT NULL DEFAULT 0,
  records_received integer NOT NULL DEFAULT 0,
  records_inserted integer NOT NULL DEFAULT 0,
  records_updated integer NOT NULL DEFAULT 0,
  records_unchanged integer NOT NULL DEFAULT 0,
  records_rejected integer NOT NULL DEFAULT 0,
  error_message text,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS source_ingestion_runs_source_idx
  ON public.source_ingestion_runs(source_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.probate_case_events (
  id bigserial PRIMARY KEY,
  source_id text NOT NULL REFERENCES public.data_sources(id) ON DELETE RESTRICT,
  external_case_id text NOT NULL,
  state_code char(2) NOT NULL,
  county_name text NOT NULL,
  case_number text,
  event_type text NOT NULL,
  event_date date,
  subject_name text,
  property_address text,
  parcel_apn text,
  source_url text,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  observed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_id, external_case_id, event_type, event_date)
);
CREATE INDEX IF NOT EXISTS probate_case_events_case_idx
  ON public.probate_case_events(state_code, county_name, case_number);
CREATE INDEX IF NOT EXISTS probate_case_events_property_idx
  ON public.probate_case_events(state_code, county_name, parcel_apn);

CREATE TABLE IF NOT EXISTS public.probate_property_candidates (
  candidate_id char(64) PRIMARY KEY,
  state_code char(2) NOT NULL,
  county_name text NOT NULL,
  case_number text NOT NULL,
  decedent_name text,
  filing_date date,
  property_address text,
  parcel_apn text,
  case_status text NOT NULL DEFAULT 'unknown',
  property_availability text NOT NULL DEFAULT 'unknown'
    CHECK (property_availability IN ('available','unavailable','unknown')),
  assessor_source_id text REFERENCES public.data_sources(id) ON DELETE SET NULL,
  assessor_record_id text,
  assessor_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  court_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  last_case_check_at timestamptz,
  last_property_check_at timestamptz,
  UNIQUE(state_code, county_name, case_number)
);
CREATE INDEX IF NOT EXISTS probate_property_candidates_jurisdiction_idx
  ON public.probate_property_candidates(state_code, county_name, property_availability, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS probate_property_candidates_apn_idx
  ON public.probate_property_candidates(state_code, county_name, parcel_apn);
