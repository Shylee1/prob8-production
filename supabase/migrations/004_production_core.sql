-- Prob8 Production Core Migration (004)
-- Pure Probate Schema, 3,143-County Registry, Court Minutes, PDF/HTML Snapshots,
-- Property Change Diff History, Obsidian-Compatible Second Brain Vaults,
-- 50-State Dynamic Compliance, Immutable SOC 2 / ISO 27001 Audit Logs, Telemetry & MCP Agent Keys.

-- 1. Clean legacy Sheriff/Auction schema artifacts & switch to Pure Probate constraints
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_status_check;
UPDATE public.properties SET status = 'active' WHERE status NOT IN ('active', 'purged_sold', 'no_longer_available', 'reentered_probate');
ALTER TABLE public.properties
  ADD CONSTRAINT properties_status_check
  CHECK (status IN ('active', 'purged_sold', 'no_longer_available', 'reentered_probate'));

DROP INDEX IF EXISTS idx_properties_watched_auction;
ALTER TABLE public.properties
  DROP COLUMN IF EXISTS auction_data,
  DROP COLUMN IF EXISTS is_watched_auction,
  ADD COLUMN IF NOT EXISTS court_docket_url TEXT,
  ADD COLUMN IF NOT EXISTS county_search_url TEXT,
  ADD COLUMN IF NOT EXISTS docket_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS vault_node_path TEXT,
  ADD COLUMN IF NOT EXISTS last_diff_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS court_minutes_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS docket_documents_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.engagements DROP CONSTRAINT IF EXISTS engagements_channel_check;
UPDATE public.engagements SET channel = 'note' WHERE channel = 'auction_bid';
ALTER TABLE public.engagements
  ADD CONSTRAINT engagements_channel_check
  CHECK (channel IN ('call', 'sms', 'email', 'direct_mail', 'loi', 'offer', 'note', 'skip_trace'));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'county_sync_logs' AND column_name = 'auctions_updated'
  ) THEN
    ALTER TABLE public.county_sync_logs RENAME COLUMN auctions_updated TO dockets_refreshed;
  END IF;
END $$;
ALTER TABLE public.county_sync_logs
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'ALL',
  ADD COLUMN IF NOT EXISTS existing_properties_updated INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS clerk_notes_appended INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reentered_probate_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dockets_refreshed INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_processor_check;
ALTER TABLE public.payment_transactions
  ADD CONSTRAINT payment_transactions_processor_check
  CHECK (processor IN ('paypal', 'polar', 'creem', 'paddle', 'fastspring', 'dodo', 'square', 'authorizenet', 'admin_grant'));
ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS external_order_id TEXT,
  ADD COLUMN IF NOT EXISTS refunded_amount_usd NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS refund_reason TEXT;

-- 2. Extend profiles for Home State, Company Branding, 2FA/MFA, Default Underwriting & Privacy Acceptance
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS home_state TEXT,
  ADD COLUMN IF NOT EXISTS company_name TEXT,
  ADD COLUMN IF NOT EXISTS company_logo_url TEXT,
  ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  ADD COLUMN IF NOT EXISTS default_underwriting_assumptions JSONB NOT NULL DEFAULT '{"flipMaoPct":70,"rehabContigencyPct":15,"holdingMonths":4,"refiLtvPct":75,"closingCostPct":4,"vacancyRatePct":5}'::jsonb,
  ADD COLUMN IF NOT EXISTS privacy_preferences JSONB NOT NULL DEFAULT '{"doNotSellOrShare":true,"essentialStorageOnly":true,"marketingOptIn":false}'::jsonb,
  ADD COLUMN IF NOT EXISTS accepted_state_terms_at TIMESTAMPTZ;

-- 3. County Portals Registry (All 3,143 US Counties + Statewide & Fee-State Free Workaround Sources)
CREATE TABLE IF NOT EXISTS public.county_portals (
  id TEXT PRIMARY KEY,
  fips TEXT UNIQUE,
  state_code TEXT NOT NULL,
  county_name TEXT NOT NULL,
  timezone TEXT NOT NULL CHECK (timezone IN ('ET', 'CT', 'MT', 'PT')),
  adapter_type TEXT NOT NULL CHECK (adapter_type IN (
    'oscn', 'wcca', 'mycase_in', 'casenet_mo', 'pa_ujs', 'md_casesearch',
    'ny_websurrogate', 'tyler_odyssey', 'pioneer_benchmark', 'catalis_civitek',
    'equivant_courtview', 'public_notice_aggregator', 'county_register_tax_roll', 'generic_clerk_scraper'
  )),
  is_fee_state BOOLEAN NOT NULL DEFAULT FALSE,
  free_workaround_strategy TEXT,
  probate_search_url TEXT NOT NULL,
  assessor_gis_url TEXT,
  public_notice_url TEXT,
  crawl_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_crawled_at TIMESTAMPTZ,
  last_status TEXT NOT NULL DEFAULT 'ready' CHECK (last_status IN ('ready', 'ok', 'rate_limited', 'error', 'disabled')),
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_error_message TEXT,
  active_listings_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_code, county_name)
);
CREATE INDEX IF NOT EXISTS idx_county_portals_tz_state ON public.county_portals (timezone, state_code, crawl_enabled);

-- 4. Chronological Court Minutes (Normalized & SHA-256 Tracked)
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
CREATE INDEX IF NOT EXISTS idx_court_minutes_prop_date ON public.court_minutes (property_id, minute_date DESC);

-- 5. Docket Documents (Original Filings, PDFs, HTML Snapshots + Deterministic OCR Extract)
CREATE TABLE IF NOT EXISTS public.docket_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  state_code TEXT NOT NULL,
  county_name TEXT NOT NULL,
  case_number TEXT NOT NULL,
  document_title TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'probate_filing' CHECK (document_type IN ('petition', 'letters_testamentary', 'inventory', 'creditor_notice', 'order_of_sale', 'tax_roll', 'docket_snapshot', 'probate_filing')),
  filed_date DATE,
  source_url TEXT,
  storage_path TEXT,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  sha256_hash TEXT NOT NULL,
  extraction_method TEXT NOT NULL DEFAULT 'deterministic_pdf' CHECK (extraction_method IN ('deterministic_pdf', 'docling_ocr', 'tesseract_ocr', 'qwen_vl_fallback', 'html_turndown')),
  ocr_confidence NUMERIC(5,2) NOT NULL DEFAULT 100.00,
  extracted_text TEXT,
  parsed_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_code, county_name, case_number, sha256_hash)
);
CREATE INDEX IF NOT EXISTS idx_docket_documents_prop ON public.docket_documents (property_id, created_at DESC);

-- 6. Property Change History (Exact Field Diffs for Scrollable Timeline & Bell Notifications)
CREATE TABLE IF NOT EXISTS public.property_change_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  case_number TEXT NOT NULL,
  change_type TEXT NOT NULL CHECK (change_type IN (
    'new_filing', 'new_court_minute', 'new_docket_pdf', 'valuation_change',
    'tax_delinquency_change', 'status_no_longer_available', 'reentered_probate', 'executor_updated'
  )),
  field_name TEXT NOT NULL,
  previous_value TEXT,
  next_value TEXT,
  summary TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT 'County Crawler SHA-256 Diff',
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prop_change_history_prop ON public.property_change_history (property_id, detected_at DESC);

-- 7. Autonomous Backend Second Brain Vaults (/vault-system/ & /vault-users/)
CREATE TABLE IF NOT EXISTS public.brain_vault_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_scope TEXT NOT NULL CHECK (vault_scope IN ('system', 'users')),
  owner_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  vault_path TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  node_type TEXT NOT NULL CHECK (node_type IN ('index_map', 'timezone_moc', 'state_moc', 'county_moc', 'property_note', 'docket_note', 'image_note', 'user_root', 'user_buybox', 'user_deal_note')),
  state_code TEXT,
  county_name TEXT,
  timezone TEXT,
  frontmatter JSONB NOT NULL DEFAULT '{}'::jsonb,
  markdown_body TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  content_sha256 TEXT NOT NULL,
  lint_status TEXT NOT NULL DEFAULT 'healthy' CHECK (lint_status IN ('healthy', 'orphan_warning', 'broken_link', 'stale')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_brain_nodes_scope_type ON public.brain_vault_nodes (vault_scope, node_type, state_code);
CREATE INDEX IF NOT EXISTS idx_brain_nodes_tags_gin ON public.brain_vault_nodes USING GIN (tags);

CREATE TABLE IF NOT EXISTS public.brain_vault_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_node_id UUID NOT NULL REFERENCES public.brain_vault_nodes(id) ON DELETE CASCADE,
  target_node_id UUID NOT NULL REFERENCES public.brain_vault_nodes(id) ON DELETE CASCADE,
  edge_type TEXT NOT NULL CHECK (edge_type IN ('hierarchy', 'wikilink', 'property_ref', 'docket_ref', 'image_ref', 'user_saved', 'entity_match')),
  weight NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_node_id, target_node_id, edge_type)
);

CREATE TABLE IF NOT EXISTS public.brain_raw_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_scope TEXT NOT NULL DEFAULT 'system' CHECK (vault_scope IN ('system', 'users')),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  artifact_type TEXT NOT NULL CHECK (artifact_type IN ('html_snapshot', 'pdf_docket', 'parcel_image', 'tax_roll', 'ocr_json')),
  source_url TEXT,
  storage_path TEXT NOT NULL,
  sha256_hash TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. In-App Notification Bell & Broadcast Feed
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('property_diff', 'reentered_probate', 'no_longer_available', 'buybox_match', 'admin_broadcast', 'security', 'billing', 'affiliate')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  highlight_field TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread ON public.user_notifications (user_id, is_read, created_at DESC);

-- 9. Immutable SOC 2 Type II / ISO 27001 Audit Logs (Append-Only)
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
CREATE INDEX IF NOT EXISTS idx_system_audit_logs_created ON public.system_audit_logs (created_at DESC);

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

-- 10. Real Error Telemetry & Search Observability (Zero Fabricated Metrics)
CREATE TABLE IF NOT EXISTS public.system_error_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (source IN ('client', 'server', 'crawler', 'webhook')),
  severity TEXT NOT NULL DEFAULT 'error' CHECK (severity IN ('info', 'warn', 'error', 'critical')),
  route TEXT NOT NULL DEFAULT '/',
  error_message TEXT NOT NULL,
  stack_trace TEXT,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_error_telemetry_created ON public.system_error_telemetry (created_at DESC, resolved);

CREATE TABLE IF NOT EXISTS public.telemetry_search_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  query_text TEXT NOT NULL DEFAULT '',
  resolved_state TEXT,
  resolved_county TEXT,
  results_count INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_telemetry_search_created ON public.telemetry_search_events (created_at DESC);

-- 11. All-50-State Dynamic Compliance Rules & Privacy Opt-Out Requests
CREATE TABLE IF NOT EXISTS public.compliance_state_rules (
  state_code TEXT PRIMARY KEY,
  state_name TEXT NOT NULL,
  timezone TEXT NOT NULL CHECK (timezone IN ('ET', 'CT', 'MT', 'PT')),
  calling_curfew_start TEXT NOT NULL DEFAULT '08:00',
  calling_curfew_end TEXT NOT NULL DEFAULT '20:00',
  sunday_calls_prohibited BOOLEAN NOT NULL DEFAULT FALSE,
  max_calls_per_24h INTEGER,
  state_privacy_act TEXT NOT NULL,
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
  request_type TEXT NOT NULL CHECK (request_type IN ('data_export', 'right_to_delete', 'do_not_sell_share', 'owner_suppression', 'tcpa_global_stop')),
  target_phone_or_address TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'completed', 'rejected')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 12. Scoped AI-Agent / MCP API Keys & Platform Settings
CREATE TABLE IF NOT EXISTS public.agent_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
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

-- 13. Row-Level Security Policies
ALTER TABLE public.county_portals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.court_minutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.docket_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_change_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brain_vault_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brain_vault_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brain_raw_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_error_telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry_search_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_state_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_opt_out_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_runtime_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read county_portals" ON public.county_portals FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin write county_portals" ON public.county_portals FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE POLICY "Authenticated read court_minutes" ON public.court_minutes FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated read docket_documents" ON public.docket_documents FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Authenticated read property_change_history" ON public.property_change_history FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "Admin read system vault nodes" ON public.brain_vault_nodes FOR SELECT USING (
  (vault_scope = 'users' AND auth.uid() = owner_user_id) OR public.is_current_user_admin()
);
CREATE POLICY "Admin manage vault nodes" ON public.brain_vault_nodes FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE POLICY "Admin read vault edges" ON public.brain_vault_edges FOR SELECT USING (public.is_current_user_admin());
CREATE POLICY "Admin read raw artifacts" ON public.brain_raw_artifacts FOR SELECT USING (public.is_current_user_admin());
CREATE POLICY "Users own notifications" ON public.user_notifications FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin read immutable audit logs" ON public.system_audit_logs FOR SELECT USING (public.is_current_user_admin());
CREATE POLICY "Admin manage error telemetry" ON public.system_error_telemetry FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE POLICY "Admin read search telemetry" ON public.telemetry_search_events FOR SELECT USING (public.is_current_user_admin());
CREATE POLICY "Public read compliance_state_rules" ON public.compliance_state_rules FOR SELECT USING (TRUE);
CREATE POLICY "Admin write compliance_state_rules" ON public.compliance_state_rules FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());
CREATE POLICY "Users read own privacy opt-outs" ON public.privacy_opt_out_requests FOR SELECT USING (auth.uid() = user_id OR public.is_current_user_admin());
CREATE POLICY "Users submit privacy opt-outs" ON public.privacy_opt_out_requests FOR INSERT WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
CREATE POLICY "Users manage own agent API keys" ON public.agent_api_keys FOR ALL USING (auth.uid() = user_id OR public.is_current_user_admin()) WITH CHECK (auth.uid() = user_id OR public.is_current_user_admin());
CREATE POLICY "Admin manage platform_runtime_config" ON public.platform_runtime_config FOR ALL USING (public.is_current_user_admin()) WITH CHECK (public.is_current_user_admin());

-- Realtime updates for notification bell & property diff stream
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.property_change_history;
