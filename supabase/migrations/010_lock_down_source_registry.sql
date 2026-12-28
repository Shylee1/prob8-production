-- Source records contain names, addresses and court/property evidence.
-- Keep all ingestion tables server-only; the GitHub Actions Postgres credential is privileged.
ALTER TABLE public.data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.source_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.source_ingestion_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.probate_case_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.probate_property_candidates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.data_sources,
  public.source_observations,
  public.source_ingestion_runs,
  public.probate_case_events,
  public.probate_property_candidates
FROM anon, authenticated;

REVOKE ALL ON SEQUENCE
  public.source_observations_id_seq,
  public.probate_case_events_id_seq
FROM anon, authenticated;
