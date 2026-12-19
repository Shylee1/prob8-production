-- Prob8 Migration 007: §8.1 Billing Lifecycle Persistence Columns
-- Ensures dunning retries, billing interval, Refer-3 paid referral count,
-- and offboarding cancel reason survive restarts and multi-Lambda cold starts.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS billing_interval TEXT NOT NULL DEFAULT 'monthly'
    CHECK (billing_interval IN ('monthly', 'annual')),
  ADD COLUMN IF NOT EXISTS paid_referrals_count INTEGER NOT NULL DEFAULT 0
    CHECK (paid_referrals_count >= 0),
  ADD COLUMN IF NOT EXISTS dunning_attempts INTEGER NOT NULL DEFAULT 0
    CHECK (dunning_attempts >= 0),
  ADD COLUMN IF NOT EXISTS dunning_next_retry_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_dunning_retry
  ON public.profiles (billing_status, dunning_next_retry_at)
  WHERE billing_status = 'past_due';
