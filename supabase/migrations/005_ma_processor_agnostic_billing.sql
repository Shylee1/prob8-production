-- Prob8 Migration 005: Processor-Agnostic M&A Billing, Grandfather Rate Lock,
-- Acquisition Cohort Earnouts, Independent Affiliate Ledger & Webhook Idempotency

-- 1. Extend public.profiles (users) with processor, M&A customer identity, acquisition cohort & locked rate
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS payment_provider TEXT NOT NULL DEFAULT 'paypal_ppcp'
    CHECK (payment_provider IN ('paypal_ppcp', 'paypal', 'braintree', 'stripe_legacy', 'paypal_legacy', 'polar', 'creem', 'paddle', 'fastspring', 'dodo', 'square', 'authorizenet', 'admin_grant', 'none')),
  ADD COLUMN IF NOT EXISTS external_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS external_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS acquisition_source TEXT NOT NULL DEFAULT 'organic',
  ADD COLUMN IF NOT EXISTS cohort_tag TEXT NOT NULL DEFAULT 'organic',
  ADD COLUMN IF NOT EXISTS locked_plan_price NUMERIC(10, 2) CHECK (locked_plan_price IS NULL OR locked_plan_price >= 0),
  ADD COLUMN IF NOT EXISTS referred_by_affiliate_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_provider_ext_customer
  ON public.profiles (payment_provider, external_customer_id)
  WHERE external_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_cohort_tag
  ON public.profiles (cohort_tag, subscription_tier);

CREATE INDEX IF NOT EXISTS idx_profiles_referred_affiliate_id
  ON public.profiles (referred_by_affiliate_id)
  WHERE referred_by_affiliate_id IS NOT NULL;

-- 2. Extend payment_transactions for processor-agnostic ledger, earnout isolation & strict transaction_id idempotency
ALTER TABLE public.payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_processor_check;
ALTER TABLE public.payment_transactions
  ADD CONSTRAINT payment_transactions_processor_check
  CHECK (processor IN (
    'paypal_ppcp', 'paypal', 'braintree', 'stripe_legacy', 'paypal_legacy',
    'polar', 'creem', 'paddle', 'fastspring', 'dodo', 'square', 'authorizenet', 'admin_grant'
  ));

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS transaction_id TEXT,
  ADD COLUMN IF NOT EXISTS cohort_tag TEXT NOT NULL DEFAULT 'organic',
  ADD COLUMN IF NOT EXISTS affiliate_id UUID,
  ADD COLUMN IF NOT EXISTS commission_status TEXT NOT NULL DEFAULT 'none'
    CHECK (commission_status IN ('none', 'pending', 'approved', 'paid', 'reversed')),
  ADD COLUMN IF NOT EXISTS commission_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS billing_cycle_number INTEGER NOT NULL DEFAULT 1;

UPDATE public.payment_transactions
SET transaction_id = COALESCE(NULLIF(external_order_id, ''), id::text)
WHERE transaction_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_txns_provider_txn_id
  ON public.payment_transactions (processor, transaction_id)
  WHERE transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_txns_cohort_created
  ON public.payment_transactions (cohort_tag, status, created_at DESC);

-- 3. Immutable Webhook Idempotency Log (logs & locks unique processor transaction_id BEFORE crediting renewals/earnouts/milestones)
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

CREATE INDEX IF NOT EXISTS idx_webhook_events_customer
  ON public.webhook_events (payment_provider, external_customer_id, created_at DESC);

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin read webhook_events" ON public.webhook_events;
CREATE POLICY "Admin read webhook_events"
  ON public.webhook_events FOR SELECT
  USING (public.is_current_user_admin());

-- 4. Processor-Agnostic Affiliate Commission Ledger (independent of PPCP / Braintree / Stripe legacy)
CREATE TABLE IF NOT EXISTS public.affiliate_commission_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL,
  affiliate_code TEXT NOT NULL,
  referred_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  payment_transaction_id UUID REFERENCES public.payment_transactions(id) ON DELETE SET NULL,
  payment_provider TEXT NOT NULL,
  external_transaction_id TEXT NOT NULL,
  cohort_tag TEXT NOT NULL,
  billing_cycle_number INTEGER NOT NULL DEFAULT 1,
  gross_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  commission_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  commission_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  commission_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (commission_status IN ('pending', 'approved', 'paid', 'reversed')),
  matured_at TIMESTAMPTZ NOT NULL,
  payout_batch_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (payment_provider, external_transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_aff_ledger_affiliate_status
  ON public.affiliate_commission_ledger (affiliate_id, commission_status, matured_at);

CREATE INDEX IF NOT EXISTS idx_aff_ledger_user_cycle
  ON public.affiliate_commission_ledger (referred_user_id, billing_cycle_number);

ALTER TABLE public.affiliate_commission_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Affiliates read own commission ledger" ON public.affiliate_commission_ledger;
CREATE POLICY "Affiliates read own commission ledger"
  ON public.affiliate_commission_ledger FOR SELECT
  USING (
    affiliate_id IN (SELECT id FROM public.affiliate_partners WHERE partner_email = current_setting('request.jwt.claim.email', true))
    OR public.is_current_user_admin()
  );

-- 5. Cohort Earnout Summary View for Automated Seller-Financed Acquisition Accounting
CREATE OR REPLACE VIEW public.cohort_earnout_revenue_summary AS
SELECT
  cohort_tag,
  processor AS payment_provider,
  COUNT(*) FILTER (WHERE status = 'paid') AS paid_renewals_count,
  COUNT(DISTINCT user_id) FILTER (WHERE status = 'paid') AS active_paying_users,
  COALESCE(SUM(gross_usd) FILTER (WHERE status = 'paid'), 0)::NUMERIC(14, 2) AS gross_revenue_usd,
  COALESCE(SUM(fee_usd) FILTER (WHERE status = 'paid'), 0)::NUMERIC(14, 2) AS processor_fees_usd,
  COALESCE(SUM(net_usd) FILTER (WHERE status = 'paid'), 0)::NUMERIC(14, 2) AS net_revenue_usd,
  COALESCE(SUM(refunded_amount_usd), 0)::NUMERIC(14, 2) AS refunded_usd
FROM public.payment_transactions
GROUP BY cohort_tag, processor;
