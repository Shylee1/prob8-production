-- One reusable county coverage view. The Census directory is geography, not proof of data coverage.
-- A source counts only when its jurisdiction explicitly matches the county or it declares statewide scope.
CREATE OR REPLACE VIEW public.county_data_coverage AS
SELECT
  c.geoid,
  c.state_code,
  c.state_name,
  c.county_fips,
  c.county_name,
  c.latitude,
  c.longitude,
  COUNT(s.id) FILTER (
    WHERE s.source_kind IN ('probate_docket','estate_notice')
      AND s.authorization_status IN ('approved_open_license','approved_contract')
      AND s.adapter_key IS NOT NULL
      AND s.paused_reason IS NULL
  )::integer AS enabled_probate_sources,
  COUNT(s.id) FILTER (
    WHERE s.source_kind = 'assessor_parcel'
      AND s.authorization_status IN ('approved_open_license','approved_contract')
      AND s.adapter_key IS NOT NULL
      AND s.paused_reason IS NULL
  )::integer AS enabled_assessor_sources,
  COUNT(s.id) FILTER (
    WHERE s.source_kind IN ('probate_docket','estate_notice','assessor_parcel')
      AND s.authorization_status IN ('approved_open_license','approved_contract')
      AND s.adapter_key IS NOT NULL
      AND s.paused_reason IS NULL
  )::integer AS enabled_relevant_sources,
  COALESCE(
    jsonb_agg(jsonb_build_object(
      'id',s.id,'kind',s.source_kind,'title',s.title,'adapter',s.adapter_key,
      'authorization',s.authorization_status,'last_success_at',s.last_success_at
    )) FILTER (
      WHERE s.id IS NOT NULL
        AND s.authorization_status IN ('approved_open_license','approved_contract')
        AND s.adapter_key IS NOT NULL
        AND s.paused_reason IS NULL
    ), '[]'::jsonb
  ) AS enabled_sources
FROM public.us_county_directory c
LEFT JOIN public.data_sources s
  ON s.jurisdiction_state = c.state_code
 AND (
      lower(regexp_replace(trim(coalesce(s.jurisdiction_county,'')), '\\s+county
      OR (
        coalesce(s.jurisdiction_county,'') = ''
        AND (
          s.source_metadata->>'statewide' = 'true'
          OR lower(coalesce(s.source_coverage,'')) LIKE 'statewide%'
          OR lower(coalesce(s.source_coverage,'')) LIKE 'nationwide%'
        )
      )
 )
GROUP BY c.geoid,c.state_code,c.state_name,c.county_fips,c.county_name,c.latitude,c.longitude;

REVOKE ALL ON public.county_data_coverage FROM anon, authenticated;
GRANT SELECT ON public.county_data_coverage TO service_role;
, '', 'i')) = lower(c.county_name)
      OR (
        coalesce(s.jurisdiction_county,'') = ''
        AND (
          s.source_metadata->>'statewide' = 'true'
          OR lower(coalesce(s.source_coverage,'')) LIKE 'statewide%'
          OR lower(coalesce(s.source_coverage,'')) LIKE 'nationwide%'
        )
      )
 )
GROUP BY c.geoid,c.state_code,c.state_name,c.county_fips,c.county_name,c.latitude,c.longitude;

REVOKE ALL ON public.county_data_coverage FROM anon, authenticated;
GRANT SELECT ON public.county_data_coverage TO service_role;
