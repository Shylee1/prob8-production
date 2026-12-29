-- Retire the unapproved commercial parcel API integration.
-- Preserve source history if observations or lookup audit rows already reference it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.data_sources WHERE id='regrid-national-parcels') THEN
    IF EXISTS (SELECT 1 FROM public.source_observations WHERE source_id='regrid-national-parcels')
       OR EXISTS (SELECT 1 FROM public.source_targeted_lookup_runs WHERE source_id='regrid-national-parcels') THEN
      UPDATE public.data_sources
      SET authorization_status='pending_review',
          api_url=NULL,
          adapter_key=NULL,
          search_url=NULL,
          paused_reason='Disabled by product owner: commercial third-party parcel API integration removed.',
          next_eligible_at=NULL
      WHERE id='regrid-national-parcels';
    ELSE
      DELETE FROM public.data_sources WHERE id='regrid-national-parcels';
    END IF;
  END IF;
END $$;
