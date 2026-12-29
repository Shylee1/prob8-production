-- Auditable one-candidate-at-a-time assessor lookups. No raw owner names are stored in the audit table.
CREATE TABLE IF NOT EXISTS public.source_targeted_lookup_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id text NOT NULL REFERENCES public.data_sources(id) ON DELETE RESTRICT,
  candidate_id char(64) NOT NULL REFERENCES public.probate_property_candidates(candidate_id) ON DELETE RESTRICT,
  query_sha256 char(64) NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','failed','paused')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  records_received integer NOT NULL DEFAULT 0,
  records_inserted integer NOT NULL DEFAULT 0,
  records_updated integer NOT NULL DEFAULT 0,
  records_unchanged integer NOT NULL DEFAULT 0,
  records_rejected integer NOT NULL DEFAULT 0,
  error_message text
);
CREATE INDEX IF NOT EXISTS source_targeted_lookup_runs_candidate_idx
  ON public.source_targeted_lookup_runs(candidate_id, started_at DESC);
CREATE INDEX IF NOT EXISTS source_targeted_lookup_runs_source_idx
  ON public.source_targeted_lookup_runs(source_id, started_at DESC);
ALTER TABLE public.source_targeted_lookup_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.source_targeted_lookup_runs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.source_targeted_lookup_runs TO service_role;
