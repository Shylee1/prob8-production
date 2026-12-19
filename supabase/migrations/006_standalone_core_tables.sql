-- Prob8 Migration 006: Standalone Core Tables & PgBouncer-Safe Additions
-- Adds billing_invoices, email_outbox, legal_acceptances, seed_manifest, system_settings,
-- user_sessions, affiliate_attribution_events, spatial_gazetteer, map_tile_cache, and
-- photo_verification_votes cleanly on top of 001-005.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS admin_role TEXT NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS billing_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS recovery_codes_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS banked_free_months INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS legal_accepted_version_hash TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paused_until TIMESTAMPTZ;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS skip_trace_cached JSONB;

ALTER TABLE public.docket_documents
  ADD COLUMN IF NOT EXISTS triage_status TEXT NOT NULL DEFAULT 'auto_parsed';

ALTER TABLE public.pipeline_deals
  ADD COLUMN IF NOT EXISTS share_token TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS public.user_sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  portal_scope TEXT NOT NULL DEFAULT 'investor',
  home_state TEXT,
  refresh_token_hash TEXT,
  ip_address TEXT,
  user_agent TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.billing_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  transaction_id UUID REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  plan_label TEXT NOT NULL,
  cohort_tag TEXT NOT NULL DEFAULT 'organic',
  locked_plan_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  subtotal_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  state_code TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  pdf_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.affiliate_attribution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID REFERENCES public.affiliate_partners(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  sub_id TEXT,
  event_type TEXT NOT NULL,
  referred_user_email TEXT,
  ip_hash TEXT,
  user_agent TEXT,
  amount_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  agreement_type TEXT NOT NULL,
  state_code TEXT NOT NULL,
  version_hash TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_secret BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  text_body TEXT NOT NULL,
  html_body TEXT,
  category TEXT NOT NULL DEFAULT 'transactional',
  status TEXT NOT NULL DEFAULT 'queued',
  error_message TEXT,
  list_unsubscribe_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.seed_manifest (
  chunk_id TEXT PRIMARY KEY,
  chunk_sha256 TEXT NOT NULL,
  record_count INTEGER NOT NULL DEFAULT 0,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.spatial_gazetteer (
  id TEXT PRIMARY KEY,
  zip TEXT,
  city TEXT NOT NULL,
  county TEXT NOT NULL,
  state_code TEXT NOT NULL,
  state_name TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'ET',
  population INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.map_tile_cache (
  tile_key TEXT PRIMARY KEY,
  z INTEGER NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'image/svg+xml',
  payload TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.photo_verification_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, user_email)
);
