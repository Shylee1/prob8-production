-- Preserve record-update and provider-source refresh times independently of Prob8 ingestion time.
ALTER TABLE public.source_observations
  ADD COLUMN IF NOT EXISTS source_refreshed_at timestamptz;

CREATE INDEX IF NOT EXISTS source_observations_source_refreshed_idx
  ON public.source_observations(source_id, source_refreshed_at DESC)
  WHERE source_refreshed_at IS NOT NULL;
