-- =============================================================================
-- VENUS ONE: SINGLE Annual Membership & Token Wallet System
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive additive migration. Preserves all existing tables and data.
-- Enforces ONLY ONE membership plan (singleton id = 1), verified-payment-only
-- token credits, non-negative wallet balances, and atomic SQL transactions.
-- =============================================================================

-- 1. Single Membership Plan Configuration (STRICTLY ONE PLAN ONLY via CHECK (id = 1))
CREATE TABLE IF NOT EXISTS public.membership_plan_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  plan_name TEXT NOT NULL DEFAULT 'VENUS ONE Annual Membership',
  tagline TEXT NOT NULL DEFAULT 'All Services. One Annual Pass.',
  price NUMERIC(12, 2) NOT NULL DEFAULT 999.00 CHECK (price > 0),
  validity_days INTEGER NOT NULL DEFAULT 365 CHECK (validity_days >= 1 AND validity_days <= 3650),
  token_credit_amount NUMERIC(12, 2) NOT NULL DEFAULT 999.00 CHECK (token_credit_amount >= 0),
  service_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 10.00 CHECK (service_discount_percent >= 0 AND service_discount_percent <= 100),
  exclude_govt_fees BOOLEAN NOT NULL DEFAULT true,
  priority_support_enabled BOOLEAN NOT NULL DEFAULT true,
  priority_support_note TEXT NOT NULL DEFAULT 'Priority Call Desk & WhatsApp queue on +91 93565 42082',
  benefits JSONB NOT NULL DEFAULT '[
    "₹999 Token Wallet credit added upon verified ₹999 membership payment",
    "Additional 10% discount on eligible Venus service charges (Govt & 3rd-party fees excluded)",
    "Access to exclusive member-only combo and festive offers",
    "Priority Call Desk & WhatsApp customer support"
  ]'::jsonb,
  terms_conditions TEXT NOT NULL DEFAULT 'Single annual membership valid for 365 days from payment verification. Tokens (₹999) are credited strictly after verified payment, are redeemable only on eligible Venus service payments, are non-withdrawable as cash, and wallet balance can never be negative. 10% member discount applies only to eligible Venus service charges while membership is active and excludes government fees and third-party charges.',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.membership_plan_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 2. Customer Memberships (All tied strictly to plan_id = 1)
CREATE TABLE IF NOT EXISTS public.customer_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  membership_number TEXT NOT NULL UNIQUE,
  plan_id INTEGER NOT NULL DEFAULT 1 REFERENCES public.membership_plan_config(id) CHECK (plan_id = 1),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'active', 'expired', 'cancelled')),
  purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 999.00 CHECK (purchase_price >= 0),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 10.00 CHECK (discount_percent >= 0 AND discount_percent <= 100),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  renewed_from_id UUID REFERENCES public.customer_memberships(id) ON DELETE SET NULL,
  priority_support BOOLEAN NOT NULL DEFAULT true,
  activated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_memberships_customer
  ON public.customer_memberships (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_memberships_status_expiry
  ON public.customer_memberships (status, expires_at);

-- 3. Membership Payments & Renewal History
CREATE TABLE IF NOT EXISTS public.membership_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  membership_id UUID NOT NULL REFERENCES public.customer_memberships(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payment_type TEXT NOT NULL DEFAULT 'purchase' CHECK (payment_type IN ('purchase', 'renewal')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_mode TEXT NOT NULL DEFAULT 'online' CHECK (payment_mode IN ('online', 'upi', 'cash')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'verified', 'failed', 'refunded')),
  transaction_reference TEXT,
  upi_reference TEXT,
  tokens_credited NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tokens_credited >= 0),
  verified_by UUID REFERENCES auth.users(id),
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_membership_payments_customer
  ON public.membership_payments (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_membership_payments_status
  ON public.membership_payments (payment_status, created_at DESC);

-- 4. Membership Token Wallets (Non-withdrawable, non-negative service-credit balance)
CREATE TABLE IF NOT EXISTS public.membership_wallets (
  customer_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token_balance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (token_balance >= 0),
  total_credited NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_credited >= 0),
  total_debited NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_debited >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Immutable Wallet Transaction Ledger (No cash withdrawal allowed)
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  membership_id UUID REFERENCES public.customer_memberships(id) ON DELETE SET NULL,
  membership_payment_id UUID REFERENCES public.membership_payments(id) ON DELETE SET NULL,
  application_id UUID REFERENCES public.applications(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('credit', 'debit', 'adjustment')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  balance_before NUMERIC(12, 2) NOT NULL CHECK (balance_before >= 0),
  balance_after NUMERIC(12, 2) NOT NULL CHECK (balance_after >= 0),
  description TEXT NOT NULL,
  reference_code TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_customer
  ON public.wallet_transactions (customer_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_transactions_unique_payment_credit
  ON public.wallet_transactions (membership_payment_id)
  WHERE membership_payment_id IS NOT NULL AND transaction_type = 'credit';

-- 6. Additive Columns on Existing Tables (Non-destructive)
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS membership_discount_eligible BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS token_redemption_eligible BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.offers
  ADD COLUMN IF NOT EXISTS members_only BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS membership_id UUID REFERENCES public.customer_memberships(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS membership_discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (membership_discount_amount >= 0),
  ADD COLUMN IF NOT EXISTS tokens_used NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tokens_used >= 0);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS tokens_used NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tokens_used >= 0);

-- 7. Atomic Database Transaction Functions (SECURITY DEFINER + Row Locks)

-- 7a. Verify Membership Payment & Atomically Activate 365-Day Membership + Credit ₹999 Tokens
CREATE OR REPLACE FUNCTION public.verify_membership_payment_tx(
  p_payment_id UUID,
  p_verifier_id UUID,
  p_txn_ref TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay public.membership_payments%ROWTYPE;
  v_mem public.customer_memberships%ROWTYPE;
  v_plan public.membership_plan_config%ROWTYPE;
  v_existing_active public.customer_memberships%ROWTYPE;
  v_wallet public.membership_wallets%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_starts_at TIMESTAMPTZ;
  v_expires_at TIMESTAMPTZ;
  v_credit NUMERIC(12, 2);
  v_bal_before NUMERIC(12, 2);
  v_bal_after NUMERIC(12, 2);
BEGIN
  -- Lock payment row to make verification strictly idempotent and race-safe
  SELECT * INTO v_pay
  FROM public.membership_payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Membership payment record not found.';
  END IF;

  IF v_pay.payment_status = 'verified' THEN
    RAISE EXCEPTION 'This membership payment has already been verified and tokens credited.';
  END IF;

  IF v_pay.payment_status = 'refunded' THEN
    RAISE EXCEPTION 'Refunded payments cannot be verified.';
  END IF;

  SELECT * INTO v_mem
  FROM public.customer_memberships
  WHERE id = v_pay.membership_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Linked membership record not found.';
  END IF;

  SELECT * INTO v_plan
  FROM public.membership_plan_config
  WHERE id = 1;

  v_credit := COALESCE(v_plan.token_credit_amount, 999.00);

  -- Check if customer already has another unexpired active membership to stack/extend validity cleanly
  SELECT * INTO v_existing_active
  FROM public.customer_memberships
  WHERE customer_id = v_pay.customer_id
    AND id <> v_mem.id
    AND status = 'active'
    AND expires_at > v_now
  ORDER BY expires_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    v_starts_at := v_existing_active.expires_at;
    UPDATE public.customer_memberships
    SET status = 'expired', updated_at = v_now
    WHERE id = v_existing_active.id;
  ELSE
    v_starts_at := v_now;
  END IF;

  v_expires_at := v_starts_at + (COALESCE(v_plan.validity_days, 365) || ' days')::interval;

  -- Update payment to verified
  UPDATE public.membership_payments
  SET payment_status = 'verified',
      transaction_reference = COALESCE(NULLIF(TRIM(p_txn_ref), ''), transaction_reference, upi_reference, 'MEM-' || SUBSTRING(id::text, 1, 8)),
      tokens_credited = v_credit,
      verified_by = p_verifier_id,
      verified_at = v_now,
      notes = COALESCE(NULLIF(TRIM(p_notes), ''), notes)
  WHERE id = p_payment_id;

  -- Activate membership
  UPDATE public.customer_memberships
  SET status = 'active',
      discount_percent = COALESCE(v_plan.service_discount_percent, 10.00),
      starts_at = COALESCE(v_existing_active.starts_at, v_now),
      expires_at = v_expires_at,
      priority_support = COALESCE(v_plan.priority_support_enabled, true),
      activated_by = p_verifier_id,
      updated_at = v_now
  WHERE id = v_mem.id
  RETURNING * INTO v_mem;

  -- Upsert & lock customer token wallet
  INSERT INTO public.membership_wallets (customer_id, token_balance, total_credited, total_debited, updated_at)
  VALUES (v_pay.customer_id, 0, 0, 0, v_now)
  ON CONFLICT (customer_id) DO NOTHING;

  SELECT * INTO v_wallet
  FROM public.membership_wallets
  WHERE customer_id = v_pay.customer_id
  FOR UPDATE;

  v_bal_before := COALESCE(v_wallet.token_balance, 0);
  v_bal_after := v_bal_before + v_credit;

  UPDATE public.membership_wallets
  SET token_balance = v_bal_after,
      total_credited = COALESCE(total_credited, 0) + v_credit,
      updated_at = v_now
  WHERE customer_id = v_pay.customer_id;

  -- Write immutable credit ledger record
  IF v_credit > 0 THEN
    INSERT INTO public.wallet_transactions (
      customer_id,
      membership_id,
      membership_payment_id,
      transaction_type,
      amount,
      balance_before,
      balance_after,
      description,
      reference_code,
      created_by
    ) VALUES (
      v_pay.customer_id,
      v_mem.id,
      v_pay.id,
      'credit',
      v_credit,
      v_bal_before,
      v_bal_after,
      'VENUS ONE Annual Membership verified credit (' || v_mem.membership_number || ')',
      COALESCE(NULLIF(TRIM(p_txn_ref), ''), v_mem.membership_number),
      p_verifier_id
    );
  END IF;

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    is_read
  ) VALUES (
    v_pay.customer_id,
    'payment_update',
    'Annual Membership Activated + ₹' || TRIM(TO_CHAR(v_credit, '999990')) || ' Tokens Credited',
    'Your VENUS ONE Annual Membership (' || v_mem.membership_number || ') is active until ' || TO_CHAR(v_expires_at, 'DD Mon YYYY') || '. ₹' || TRIM(TO_CHAR(v_credit, '999990')) || ' has been credited to your Token Wallet.',
    false
  );

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    p_verifier_id,
    'membership_payment_verified_and_credited',
    'customer_memberships',
    v_mem.id,
    jsonb_build_object(
      'payment_id', v_pay.id,
      'customer_id', v_pay.customer_id,
      'tokens_credited', v_credit,
      'expires_at', v_expires_at
    )
  );

  RETURN jsonb_build_object(
    'membership_id', v_mem.id,
    'membership_number', v_mem.membership_number,
    'status', v_mem.status,
    'expires_at', v_mem.expires_at,
    'tokens_credited', v_credit,
    'token_balance', v_bal_after
  );
END;
$$;

-- 7b. Atomic Token Wallet Debit (Row-Locked, Zero Negative Balance Guarantee)
CREATE OR REPLACE FUNCTION public.debit_membership_wallet_tx(
  p_customer_id UUID,
  p_amount NUMERIC,
  p_application_id UUID,
  p_membership_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT 'Service fee payment via Token Wallet',
  p_reference_code TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_wallet public.membership_wallets%ROWTYPE;
  v_bal_before NUMERIC(12, 2);
  v_bal_after NUMERIC(12, 2);
  v_debit NUMERIC(12, 2);
BEGIN
  v_debit := ROUND(COALESCE(p_amount, 0), 2);
  IF v_debit <= 0 THEN
    RAISE EXCEPTION 'Token debit amount must be greater than zero.';
  END IF;

  SELECT * INTO v_wallet
  FROM public.membership_wallets
  WHERE customer_id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No token wallet found for customer.';
  END IF;

  v_bal_before := COALESCE(v_wallet.token_balance, 0);
  IF v_bal_before < v_debit THEN
    RAISE EXCEPTION 'Insufficient token wallet balance. Available: ₹%, Requested: ₹%', v_bal_before, v_debit;
  END IF;

  v_bal_after := ROUND(v_bal_before - v_debit, 2);
  IF v_bal_after < 0 THEN
    RAISE EXCEPTION 'Negative token wallet balance is prohibited.';
  END IF;

  UPDATE public.membership_wallets
  SET token_balance = v_bal_after,
      total_debited = COALESCE(total_debited, 0) + v_debit,
      updated_at = NOW()
  WHERE customer_id = p_customer_id;

  INSERT INTO public.wallet_transactions (
    customer_id,
    membership_id,
    application_id,
    transaction_type,
    amount,
    balance_before,
    balance_after,
    description,
    reference_code,
    created_by
  ) VALUES (
    p_customer_id,
    p_membership_id,
    p_application_id,
    'debit',
    v_debit,
    v_bal_before,
    v_bal_after,
    COALESCE(NULLIF(TRIM(p_description), ''), 'Service fee payment via Token Wallet'),
    p_reference_code,
    COALESCE(p_actor_id, p_customer_id)
  );

  RETURN jsonb_build_object(
    'debited', v_debit,
    'balance_before', v_bal_before,
    'balance_after', v_bal_after
  );
END;
$$;

-- Restrict direct RPC execution from anonymous/public roles (Edge Functions invoke via service_role)
REVOKE ALL ON FUNCTION public.verify_membership_payment_tx(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.debit_membership_wallet_tx(UUID, NUMERIC, UUID, UUID, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_membership_payment_tx(UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.debit_membership_wallet_tx(UUID, NUMERIC, UUID, UUID, TEXT, TEXT, UUID) TO service_role;

-- 8. Row Level Security (Strict Customer Isolation + Read-Only Wallets from Client)
ALTER TABLE public.membership_plan_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

-- Explicitly prevent direct client mutations on wallet balances & transaction ledger
REVOKE INSERT, UPDATE, DELETE ON public.membership_wallets FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.wallet_transactions FROM anon, authenticated;

DO $$
BEGIN
  -- Plan Config: Everyone authenticated or anon can read active single plan; only Admin manages
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'membership_plan_config' AND policyname = 'Read annual membership plan') THEN
    CREATE POLICY "Read annual membership plan"
      ON public.membership_plan_config FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'membership_plan_config' AND policyname = 'Admin manage annual membership plan') THEN
    CREATE POLICY "Admin manage annual membership plan"
      ON public.membership_plan_config FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  -- Customer Memberships: Customers read own; Admin manages all
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'customer_memberships' AND policyname = 'Customer read own memberships') THEN
    CREATE POLICY "Customer read own memberships"
      ON public.customer_memberships FOR SELECT
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'customer_memberships' AND policyname = 'Admin manage all memberships') THEN
    CREATE POLICY "Admin manage all memberships"
      ON public.customer_memberships FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  -- Membership Payments: Customers read own; Admin manages all
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'membership_payments' AND policyname = 'Customer read own membership payments') THEN
    CREATE POLICY "Customer read own membership payments"
      ON public.membership_payments FOR SELECT
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'membership_payments' AND policyname = 'Admin manage all membership payments') THEN
    CREATE POLICY "Admin manage all membership payments"
      ON public.membership_payments FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;

  -- Membership Wallets: Customers read own ONLY; Admin reads all (all writes via SECURITY DEFINER RPC)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'membership_wallets' AND policyname = 'Customer read own wallet') THEN
    CREATE POLICY "Customer read own wallet"
      ON public.membership_wallets FOR SELECT
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'membership_wallets' AND policyname = 'Admin read all wallets') THEN
    CREATE POLICY "Admin read all wallets"
      ON public.membership_wallets FOR SELECT
      TO authenticated
      USING (public.is_venus_admin());
  END IF;

  -- Wallet Transactions: Customers read own ONLY; Admin reads all
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'wallet_transactions' AND policyname = 'Customer read own wallet transactions') THEN
    CREATE POLICY "Customer read own wallet transactions"
      ON public.wallet_transactions FOR SELECT
      TO authenticated
      USING (customer_id = auth.uid());
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'wallet_transactions' AND policyname = 'Admin read all wallet transactions') THEN
    CREATE POLICY "Admin read all wallet transactions"
      ON public.wallet_transactions FOR SELECT
      TO authenticated
      USING (public.is_venus_admin());
  END IF;
END $$;
