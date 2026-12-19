-- Prob8 Enterprise Partners, Shared Portfolios, Integration Requests, Support Tickets, Staged Affiliate Payouts & Hardened RLS
-- Run in Supabase SQL Editor after 001 & 002 migrations.

-- 1. Extend profiles & pipeline_deals for real-time partner collaboration and courthouse protection
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS partner_handle text UNIQUE;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS court_clerk_notes jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.pipeline_deals
  ADD COLUMN IF NOT EXISTS is_no_longer_available boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unavailable_reason text,
  ADD COLUMN IF NOT EXISTS unavailable_detected_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reentered_probate_at timestamptz,
  ADD COLUMN IF NOT EXISTS partners jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS partner_portfolio_id uuid,
  ADD COLUMN IF NOT EXISTS last_partner_updated_by text;

-- 2. Shared Partner Portfolios & Members (Real-Time Joint Pipeline)
CREATE TABLE IF NOT EXISTS public.partner_portfolios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  owner_handle text NOT NULL,
  default_equity_split_pct int NOT NULL DEFAULT 50 CHECK (default_equity_split_pct BETWEEN 1 AND 99),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.portfolio_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL REFERENCES public.partner_portfolios(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  handle text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL CHECK (role IN ('co_owner', 'capital_partner', 'acquisitions', 'view_only')),
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (portfolio_id, handle)
);

ALTER TABLE public.partner_portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read own or shared portfolios"
  ON public.partner_portfolios FOR SELECT
  USING (
    auth.uid() = owner_user_id OR EXISTS (
      SELECT 1 FROM public.portfolio_members pm
      WHERE pm.portfolio_id = id AND pm.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners write own portfolios"
  ON public.partner_portfolios FOR ALL
  USING (auth.uid() = owner_user_id);

CREATE POLICY "Members read portfolio roster"
  ON public.portfolio_members FOR SELECT
  USING (
    user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.partner_portfolios pp
      WHERE pp.id = portfolio_id AND pp.owner_user_id = auth.uid()
    )
  );

-- 3. User Support Tickets & Refund Desk
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id text PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email text NOT NULL,
  user_name text NOT NULL,
  subscription_tier text NOT NULL DEFAULT 'free',
  category text NOT NULL CHECK (category IN ('feature_suggestion', 'refund_request', 'billing_support', 'bug_report', 'general')),
  subject text NOT NULL,
  message text NOT NULL,
  related_transaction_id text,
  related_order_id text,
  requested_refund_usd numeric(10, 2),
  status text NOT NULL CHECK (status IN ('open', 'in_review', 'resolved', 'refunded')) DEFAULT 'open',
  admin_response text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own support tickets"
  ON public.support_tickets FOR SELECT
  USING (auth.uid() = user_id OR lower(user_email) = lower(coalesce(auth.jwt()->>'email', '')));

CREATE POLICY "Users insert own support tickets"
  ON public.support_tickets FOR INSERT
  WITH CHECK (lower(user_email) = lower(coalesce(auth.jwt()->>'email', '')));

-- 4. User Integration Requests Queue
CREATE TABLE IF NOT EXISTS public.integration_requests (
  id text PRIMARY KEY,
  tool_name text NOT NULL,
  category text NOT NULL,
  use_case text NOT NULL,
  requested_by_email text NOT NULL,
  votes int NOT NULL DEFAULT 1,
  status text NOT NULL CHECK (status IN ('submitted', 'under_review', 'building', 'live')) DEFAULT 'submitted',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.integration_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users read integration requests"
  ON public.integration_requests FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users submit integration requests"
  ON public.integration_requests FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- 5. Automated Affiliate Monthly Payout Staging Batches (Admin Approval Required)
CREATE TABLE IF NOT EXISTS public.affiliate_payout_batches (
  id text PRIMARY KEY,
  period_label text NOT NULL,
  status text NOT NULL CHECK (status IN ('awaiting_approval', 'approved_disbursed')) DEFAULT 'awaiting_approval',
  total_usd numeric(10, 2) NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);

ALTER TABLE public.affiliate_payout_batches ENABLE ROW LEVEL SECURITY;

-- 6. Harden RLS policies on admin tables left locked-closed or read-only in migration 002
CREATE POLICY "Affiliates read own partner row"
  ON public.affiliate_partners FOR SELECT
  USING (lower(partner_email) = lower(coalesce(auth.jwt()->>'email', '')));

CREATE POLICY "Authenticated users submit payment checkouts via RPC/service role"
  ON public.payment_transactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);
