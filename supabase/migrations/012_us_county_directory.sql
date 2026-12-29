-- Canonical US county-equivalent geography from the US Census Bureau 2026 Gazetteer.
-- This is a geographic reference directory only; it contains no parcels, owners, or probate cases.
CREATE TABLE IF NOT EXISTS public.us_county_directory (
  geoid TEXT PRIMARY KEY CHECK (geoid ~ '^[0-9]{5}$'),
  state_fips TEXT NOT NULL CHECK (state_fips ~ '^[0-9]{2}$'),
  county_fips TEXT NOT NULL CHECK (county_fips ~ '^[0-9]{3}$'),
  state_code TEXT NOT NULL CHECK (state_code ~ '^[A-Z]{2}$'),
  state_name TEXT NOT NULL,
  county_name TEXT NOT NULL,
  source_year SMALLINT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  land_area_sq_mi DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (land_area_sq_mi >= 0),
  water_area_sq_mi DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (water_area_sq_mi >= 0),
  source_url TEXT NOT NULL,
  source_sha256 TEXT NOT NULL CHECK (source_sha256 ~ '^[a-f0-9]{64}
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_fips, county_fips)
);

CREATE INDEX IF NOT EXISTS idx_us_county_directory_state_county
  ON public.us_county_directory (state_code, county_name);
CREATE INDEX IF NOT EXISTS idx_us_county_directory_state_fips
  ON public.us_county_directory (state_fips, county_fips);

ALTER TABLE public.us_county_directory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.us_county_directory FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.us_county_directory TO service_role;

COMMENT ON TABLE public.us_county_directory IS
  'Census county-equivalent geography reference; not property inventory or probate case data.';
),
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_fips, county_fips)
);

CREATE INDEX IF NOT EXISTS idx_us_county_directory_state_county
  ON public.us_county_directory (state_code, county_name);
CREATE INDEX IF NOT EXISTS idx_us_county_directory_state_fips
  ON public.us_county_directory (state_fips, county_fips);

ALTER TABLE public.us_county_directory ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.us_county_directory FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.us_county_directory TO service_role;

COMMENT ON TABLE public.us_county_directory IS
  'Census county-equivalent geography reference; not property inventory or probate case data.';
