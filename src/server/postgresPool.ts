import { Pool, type PoolClient, type QueryResultRow } from 'pg';

let sharedPool: Pool | null = null;
let schemaBootPromise: Promise<boolean> | null = null;
let schemaReady = false;

export function getDatabaseUrl(): string | null {
  const raw =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.SUPABASE_DB_URL?.trim() ||
    '';
  if (!raw || raw.includes('user:password@localhost')) {
    return null;
  }
  return raw;
}

export function isPostgresConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export function parsePgPoolConfig(connectionString: string) {
  const isLocal =
    /localhost|127\.0\.0\.1|::1/i.test(connectionString) &&
    !connectionString.includes('sslmode=require');
  const isPgBouncer =
    connectionString.includes(':6543') ||
    /pooler\.supabase\.com/i.test(connectionString) ||
    /pgbouncer=true/i.test(connectionString) ||
    Boolean(process.env.VERCEL);

  return {
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    // Supabase Transaction Pooler (port 6543) + Vercel Lambdas require tight per-Lambda pool sizing
    max: process.env.VERCEL ? 3 : isPgBouncer ? 6 : 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 5_000,
    allowExitOnIdle: Boolean(process.env.VERCEL) || isPgBouncer,
    statement_timeout: 25_000,
    query_timeout: 25_000,
  };
}

export function getPgPool(): Pool | null {
  const url = getDatabaseUrl();
  if (!url) return null;
  if (!sharedPool) {
    sharedPool = new Pool(parsePgPoolConfig(url));
    sharedPool.on('error', () => {
      // Pool handles transient reconnects cleanly without crashing serverless lambdas
    });
  }
  return sharedPool;
}

export async function closePgPool(): Promise<void> {
  if (sharedPool) {
    const closing = sharedPool;
    sharedPool = null;
    schemaReady = false;
    schemaBootPromise = null;
    await closing.end().catch(() => null);
  }
}

export async function queryPg<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<{ rows: T[]; rowCount: number } | null> {
  const pool = getPgPool();
  if (!pool) return null;
  if (!schemaReady) {
    await ensurePostgresSchema();
  }
  const result = await pool.query<T>(sql, params);
  return { rows: result.rows, rowCount: result.rowCount ?? result.rows.length };
}

export async function withPgTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T | null> {
  const pool = getPgPool();
  if (!pool) return null;
  if (!schemaReady) {
    await ensurePostgresSchema();
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => null);
    throw err;
  } finally {
    client.release();
  }
}

const STANDALONE_CORE_DDL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  partner_handle TEXT UNIQUE,
  password_hash TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'vip_lifetime')),
  billing_status TEXT NOT NULL DEFAULT 'active' CHECK (billing_status IN ('active', 'past_due', 'paused', 'cancelled')),
  trial_ends_at TIMESTAMPTZ,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  admin_role TEXT NOT NULL DEFAULT 'member' CHECK (admin_role IN ('member', 'affiliate', 'ops_admin', 'founder_admin')),
  force_password_change BOOLEAN NOT NULL DEFAULT FALSE,
  push_subscription JSONB,
  ai_config JSONB NOT NULL DEFAULT '{"mode":"built_in","provider":"prob8_local","modelName":"prob8-deterministic","autoConfigured":true}'::jsonb,
  affiliate_code TEXT UNIQUE,
  referred_by TEXT,
  referred_by_affiliate_id UUID,
  payment_provider TEXT NOT NULL DEFAULT 'paypal_ppcp',
  external_customer_id TEXT,
  external_subscription_id TEXT,
  acquisition_source TEXT NOT NULL DEFAULT 'organic',
  cohort_tag TEXT NOT NULL DEFAULT 'organic',
  locked_plan_price NUMERIC(10, 2) CHECK (locked_plan_price IS NULL OR locked_plan_price >= 0),
  banked_free_months INTEGER NOT NULL DEFAULT 0,
  billing_interval TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_interval IN ('monthly', 'annual')),
  paid_referrals_count INTEGER NOT NULL DEFAULT 0 CHECK (paid_referrals_count >= 0),
  dunning_attempts INTEGER NOT NULL DEFAULT 0 CHECK (dunning_attempts >= 0),
  dunning_next_retry_at TIMESTAMPTZ,
  cancel_reason TEXT,
  home_state TEXT,
  company_name TEXT,
  company_logo_url TEXT,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret_encrypted TEXT,
  recovery_codes_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  default_underwriting_assumptions JSONB NOT NULL DEFAULT '{"flipMaoPct":70,"rehabContigencyPct":15,"holdingMonths":4,"refiLtvPct":75,"closingCostPct":4,"vacancyRatePct":5}'::jsonb,
  privacy_preferences JSONB NOT NULL DEFAULT '{"doNotSellOrShare":true,"essentialStorageOnly":true,"marketingOptIn":false}'::jsonb,
  accepted_state_terms_at TIMESTAMPTZ,
  legal_accepted_version_hash TEXT,
  cancelled_at TIMESTAMPTZ,
  paused_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  portal_scope TEXT NOT NULL DEFAULT 'investor' CHECK (portal_scope IN ('investor', 'affiliate', 'admin')),
  home_state TEXT,
  refresh_token_hash TEXT,
  ip_address TEXT,
  user_agent TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_email_active ON public.user_sessions (email, revoked, expires_at DESC);

CREATE TABLE IF NOT EXISTS public.buy_boxes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  alert_push BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apn TEXT NOT NULL,
  county_fips TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  county TEXT NOT NULL,
  zip TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'purged_sold', 'no_longer_available', 'reentered_probate')),
  property_type TEXT NOT NULL DEFAULT 'Single-Family',
  beds INTEGER,
  baths NUMERIC(4,1),
  sqft INTEGER,
  lot_sqft INTEGER,
  year_built INTEGER,
  probate_case_number TEXT,
  filing_date DATE,
  probate_price NUMERIC(14,2),
  court_name TEXT,
  decedent_name TEXT,
  executor_name TEXT,
  probate_attorney TEXT,
  assessor_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  zillow_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  redfin_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  avm_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  estimated_equity NUMERIC(14,2) NOT NULL DEFAULT 0,
  equity_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  mortgage_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_delinquent BOOLEAN NOT NULL DEFAULT FALSE,
  is_vacant BOOLEAN NOT NULL DEFAULT FALSE,
  pre_foreclosure_overlap BOOLEAN NOT NULL DEFAULT FALSE,
  media_urls JSONB NOT NULL DEFAULT '{}'::jsonb,
  comps JSONB NOT NULL DEFAULT '[]'::jsonb,
  court_clerk_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  court_docket_url TEXT,
  county_search_url TEXT,
  docket_sha256 TEXT,
  vault_node_path TEXT,
  last_diff_at TIMESTAMPTZ,
  court_minutes_count INTEGER NOT NULL DEFAULT 0,
  docket_documents_count INTEGER NOT NULL DEFAULT 0,
  skip_trace_cached JSONB,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  purged_at TIMESTAMPTZ,
  UNIQUE (state, county, apn)
);
CREATE INDEX IF NOT EXISTS idx_properties_state_county_status ON public.properties (state, county, status, filing_date DESC);

CREATE TABLE IF NOT EXISTS public.people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  phones JSONB NOT NULL DEFAULT '[]'::jsonb,
  emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  mailing_address TEXT,
  notes TEXT,
  skip_traced BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pipeline_deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'New Probate Lead',
  offer_amount NUMERIC(14,2),
  arv_estimate NUMERIC(14,2),
  rehab_estimate NUMERIC(14,2),
  underwriting_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  next_follow_up DATE,
  task_title TEXT,
  notes TEXT,
  is_no_longer_available BOOLEAN NOT NULL DEFAULT FALSE,
  unavailable_reason TEXT,
  unavailable_detected_at TIMESTAMPTZ,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  reentered_probate_at TIMESTAMPTZ,
  partners JSONB NOT NULL DEFAULT '[]'::jsonb,
  partner_portfolio_id UUID,
  last_partner_updated_by TEXT,
  share_token TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.portfolio_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  asset_class TEXT NOT NULL DEFAULT 'Single-Family',
  acquisition_date DATE,
  purchase_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  loan_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  monthly_rent NUMERIC(12,2) NOT NULL DEFAULT 0,
  monthly_expenses NUMERIC(12,2) NOT NULL DEFAULT 0,
  occupancy_pct NUMERIC(5,2) NOT NULL DEFAULT 100,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  discount_pct INTEGER NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
  free_trial_days INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  usage_limit INTEGER NOT NULL DEFAULT 100,
  times_used INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.county_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_slot TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'ALL',
  counties_scanned INTEGER NOT NULL DEFAULT 0,
  new_filings_ingested INTEGER NOT NULL DEFAULT 0,
  existing_properties_updated INTEGER NOT NULL DEFAULT 0,
  sold_properties_purged INTEGER NOT NULL DEFAULT 0,
  clerk_notes_appended INTEGER NOT NULL DEFAULT 0,
  reentered_probate_count INTEGER NOT NULL DEFAULT 0,
  dockets_refreshed INTEGER NOT NULL DEFAULT 0,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  plan TEXT NOT NULL,
  processor TEXT NOT NULL,
  transaction_id TEXT,
  external_order_id TEXT,
  cohort_tag TEXT NOT NULL DEFAULT 'organic',
  promo_code text,
  gross_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  fee_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  net_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('paid', 'refunded', 'trial', 'paused', 'cancelled')),
  affiliate_code TEXT,
  affiliate_id UUID,
  commission_status TEXT NOT NULL DEFAULT 'none' CHECK (commission_status IN ('none', 'pending', 'approved', 'paid', 'reversed')),
  commission_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  billing_cycle_number INTEGER NOT NULL DEFAULT 1,
  refunded_amount_usd NUMERIC(10, 2),
  refunded_at TIMESTAMPTZ,
  refund_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_txns_provider_txn_id ON public.payment_transactions (processor, transaction_id) WHERE transaction_id IS NOT NULL;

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
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'open', 'void', 'refunded')),
  pdf_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_provider TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  external_customer_id TEXT,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  cohort_tag TEXT NOT NULL DEFAULT 'organic',
  payload_sha256 TEXT NOT NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processing_status TEXT NOT NULL DEFAULT 'processing' CHECK (processing_status IN ('processing', 'processed', 'ignored_duplicate', 'failed')),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payment_provider, transaction_id)
);

CREATE TABLE IF NOT EXISTS public.custom_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  endpoint_url TEXT NOT NULL,
  trigger_event TEXT NOT NULL,
  auth_header TEXT,
  field_mappings JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_tested_at TIMESTAMPTZ,
  last_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.integration_requests (
  id TEXT PRIMARY KEY,
  tool_name TEXT NOT NULL,
  category TEXT NOT NULL,
  use_case TEXT NOT NULL,
  requested_by_email TEXT NOT NULL,
  votes INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'submitted',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.affiliate_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_name TEXT NOT NULL,
  partner_email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  state_of_residence TEXT NOT NULL DEFAULT 'OH',
  payout_method TEXT NOT NULL DEFAULT 'PayPal',
  payout_destination TEXT NOT NULL DEFAULT '',
  tax_form_type TEXT NOT NULL DEFAULT 'W-9',
  signed_full_name TEXT NOT NULL,
  signed_state_agreement BOOLEAN NOT NULL DEFAULT FALSE,
  signed_ftc_disclosure BOOLEAN NOT NULL DEFAULT FALSE,
  signed_tax_form BOOLEAN NOT NULL DEFAULT FALSE,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  referral_code TEXT UNIQUE NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  signups INTEGER NOT NULL DEFAULT 0,
  active_pro_conversions INTEGER NOT NULL DEFAULT 0,
  lifetime_conversions INTEGER NOT NULL DEFAULT 0,
  commissions_owed_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_paid_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payout_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.affiliate_attribution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID REFERENCES public.affiliate_partners(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  sub_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('click', 'signup_free', 'convert_pro', 'renewal', 'refund_reversal')),
  referred_user_email TEXT,
  ip_hash TEXT,
  user_agent TEXT,
  amount_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_aff_attr_code_created ON public.affiliate_attribution_events (referral_code, created_at DESC);

CREATE TABLE IF NOT EXISTS public.affiliate_commission_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL,
  affiliate_code TEXT NOT NULL,
  referred_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  payment_transaction_id UUID REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  payment_provider TEXT NOT NULL,
  external_transaction_id TEXT NOT NULL,
  cohort_tag TEXT NOT NULL,
  billing_cycle_number INTEGER NOT NULL DEFAULT 1,
  gross_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  commission_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  commission_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  commission_status TEXT NOT NULL DEFAULT 'pending' CHECK (commission_status IN ('pending', 'approved', 'paid', 'reversed')),
  matured_at TIMESTAMPTZ NOT NULL,
  payout_batch_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payment_provider, external_transaction_id)
);

CREATE TABLE IF NOT EXISTS public.affiliate_payout_batches (
  id TEXT PRIMARY KEY,
  period_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_approval',
  total_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.partner_portfolios (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  owner_handle TEXT NOT NULL,
  default_equity_split_pct INTEGER NOT NULL DEFAULT 50,
  members JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  user_name TEXT NOT NULL,
  subscription_tier TEXT NOT NULL DEFAULT 'free',
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  related_transaction_id TEXT,
  related_order_id TEXT,
  requested_refund_usd NUMERIC(10, 2),
  status TEXT NOT NULL DEFAULT 'open',
  admin_response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.county_portals (
  id TEXT PRIMARY KEY,
  fips TEXT UNIQUE,
  state_code TEXT NOT NULL,
  county_name TEXT NOT NULL,
  timezone TEXT NOT NULL CHECK (timezone IN ('ET', 'CT', 'MT', 'PT')),
  adapter_type TEXT NOT NULL,
  is_fee_state BOOLEAN NOT NULL DEFAULT FALSE,
  free_workaround_strategy TEXT,
  probate_search_url TEXT NOT NULL,
  assessor_gis_url TEXT,
  public_notice_url TEXT,
  crawl_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_crawled_at TIMESTAMPTZ,
  last_status TEXT NOT NULL DEFAULT 'ready',
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_error_message TEXT,
  active_listings_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_code, county_name)
);

CREATE TABLE IF NOT EXISTS public.court_minutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  state_code TEXT NOT NULL,
  county_name TEXT NOT NULL,
  case_number TEXT NOT NULL,
  minute_date DATE NOT NULL,
  event_title TEXT NOT NULL,
  event_description TEXT NOT NULL DEFAULT '',
  judge_or_clerk TEXT,
  source_url TEXT,
  sha256_hash TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_code, county_name, case_number, sha256_hash)
);

CREATE TABLE IF NOT EXISTS public.docket_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  state_code TEXT NOT NULL,
  county_name TEXT NOT NULL,
  case_number TEXT NOT NULL,
  document_title TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'probate_filing',
  filed_date DATE,
  source_url TEXT,
  storage_path TEXT,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  sha256_hash TEXT NOT NULL,
  extraction_method TEXT NOT NULL DEFAULT 'deterministic_pdf',
  ocr_confidence NUMERIC(5,2) NOT NULL DEFAULT 100.00,
  extracted_text TEXT,
  parsed_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  triage_status TEXT NOT NULL DEFAULT 'auto_parsed' CHECK (triage_status IN ('auto_parsed', 'needs_triage', 'triaged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_code, county_name, case_number, sha256_hash)
);

CREATE TABLE IF NOT EXISTS public.property_change_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  case_number TEXT NOT NULL,
  change_type TEXT NOT NULL,
  field_name TEXT NOT NULL,
  previous_value TEXT,
  next_value TEXT,
  summary TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT 'County Crawler SHA-256 Diff',
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.brain_vault_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_scope TEXT NOT NULL CHECK (vault_scope IN ('properties', 'users', 'affiliates', 'admin', 'maps', 'system')),
  owner_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  vault_path TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  node_type TEXT NOT NULL,
  state_code TEXT,
  county_name TEXT,
  timezone TEXT,
  frontmatter JSONB NOT NULL DEFAULT '{}'::jsonb,
  markdown_body TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  content_sha256 TEXT NOT NULL,
  lint_status TEXT NOT NULL DEFAULT 'healthy',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.brain_vault_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_node_id UUID NOT NULL REFERENCES public.brain_vault_nodes(id) ON DELETE CASCADE,
  target_node_id UUID NOT NULL REFERENCES public.brain_vault_nodes(id) ON DELETE CASCADE,
  edge_type TEXT NOT NULL,
  weight NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_node_id, target_node_id, edge_type)
);

CREATE TABLE IF NOT EXISTS public.brain_raw_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_scope TEXT NOT NULL DEFAULT 'properties',
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  artifact_type TEXT NOT NULL,
  source_url TEXT,
  storage_path TEXT NOT NULL,
  sha256_hash TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  highlight_field TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread ON public.user_notifications (user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.system_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  state_code TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'system_audit_logs is append-only (SOC 2 / ISO 27001 immutable audit trail)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON public.system_audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
  BEFORE UPDATE OR DELETE ON public.system_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

CREATE TABLE IF NOT EXISTS public.system_error_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'error',
  route TEXT NOT NULL DEFAULT '/',
  error_message TEXT NOT NULL,
  stack_trace TEXT,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.telemetry_search_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT,
  query_text TEXT NOT NULL DEFAULT '',
  resolved_state TEXT,
  resolved_county TEXT,
  results_count INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.compliance_state_rules (
  state_code TEXT PRIMARY KEY,
  state_name TEXT NOT NULL,
  timezone TEXT NOT NULL CHECK (timezone IN ('ET', 'CT', 'MT', 'PT')),
  calling_curfew_start TEXT NOT NULL DEFAULT '08:00',
  calling_curfew_end TEXT NOT NULL DEFAULT '20:00',
  sunday_calls_prohibited BOOLEAN NOT NULL DEFAULT FALSE,
  max_calls_per_24h INTEGER,
  state_privacy_act TEXT NOT NULL,
  biometric_privacy_act TEXT,
  privacy_opt_out_mandated BOOLEAN NOT NULL DEFAULT FALSE,
  wholesaling_disclosure_required BOOLEAN NOT NULL DEFAULT TRUE,
  bereavement_buffer_days INTEGER NOT NULL DEFAULT 14,
  contract_rescission_clause TEXT NOT NULL,
  probate_administration_note TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.privacy_opt_out_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  requester_email TEXT NOT NULL,
  state_code TEXT NOT NULL,
  request_type TEXT NOT NULL,
  target_phone_or_address TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.legal_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL,
  agreement_type TEXT NOT NULL CHECK (agreement_type IN ('master_tos', 'investor_service_agreement', 'state_privacy_disclosure', 'affiliate_partner_agreement', 'property_data_disclaimer')),
  state_code TEXT NOT NULL,
  version_hash TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_legal_acceptances_email ON public.legal_acceptances (user_email, accepted_at DESC);

CREATE TABLE IF NOT EXISTS public.agent_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT,
  label TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT ARRAY['read:properties', 'read:pipeline']::TEXT[],
  rate_limit_rpm INTEGER NOT NULL DEFAULT 60,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_runtime_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'suppressed')),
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
CREATE INDEX IF NOT EXISTS idx_spatial_gazetteer_state_city ON public.spatial_gazetteer (state_code, city);
CREATE INDEX IF NOT EXISTS idx_spatial_gazetteer_zip ON public.spatial_gazetteer (zip);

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

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS billing_interval TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS paid_referrals_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dunning_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dunning_next_retry_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_dunning_retry
  ON public.profiles (billing_status, dunning_next_retry_at)
  WHERE billing_status = 'past_due';
`;

export async function ensurePostgresSchema(): Promise<boolean> {
  if (schemaReady) return true;
  if (schemaBootPromise) return schemaBootPromise;

  const pool = getPgPool();
  if (!pool) return false;

  schemaBootPromise = (async () => {
    const client = await pool.connect();
    try {
      await client.query(STANDALONE_CORE_DDL);
      schemaReady = true;
      return true;
    } finally {
      client.release();
      schemaBootPromise = null;
    }
  })();

  return schemaBootPromise;
}

export async function getSystemSettingPg<T = unknown>(key: string): Promise<T | null> {
  try {
    const res = await queryPg<{ value: T }>(
      'SELECT value FROM public.system_settings WHERE key = $1 LIMIT 1',
      [key]
    );
    if (!res || res.rows.length === 0) return null;
    return res.rows[0].value ?? null;
  } catch {
    return null;
  }
}

export async function setSystemSettingPg(
  key: string,
  value: unknown,
  options?: { isSecret?: boolean; updatedBy?: string }
): Promise<boolean> {
  try {
    const res = await queryPg(
      `INSERT INTO public.system_settings (key, value, is_secret, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         is_secret = EXCLUDED.is_secret,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [
        key,
        JSON.stringify(value ?? {}),
        Boolean(options?.isSecret),
        options?.updatedBy || 'system',
      ]
    );
    return Boolean(res);
  } catch {
    return false;
  }
}
