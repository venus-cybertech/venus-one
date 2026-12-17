-- =============================================================================
-- VENUS ONE: Offers, Combos, Coupons, Referrals & Payment Choice Migration
-- Target Project: bufogcathoyabdpoghbm
-- Non-destructive migration: preserves all existing tables and customer data.
-- =============================================================================

-- 1. Offers table (Featured, Festive, Combo, Service Discounts, Limited-Time)
CREATE TABLE IF NOT EXISTS public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  subtitle TEXT,
  description TEXT NOT NULL,
  offer_type TEXT NOT NULL CHECK (offer_type IN ('featured', 'festive', 'combo', 'service_discount', 'limited_time')),
  festive_tag TEXT,
  banner_url TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percentage')),
  discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  max_discount NUMERIC(12, 2),
  combo_price NUMERIC(12, 2),
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiry_date TIMESTAMPTZ NOT NULL,
  eligibility_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  terms_conditions TEXT NOT NULL DEFAULT '',
  is_featured BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'inactive')),
  usage_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Eligible Services / Combo Package Items linked to an Offer
CREATE TABLE IF NOT EXISTS public.offer_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  UNIQUE (offer_id, service_id)
);

-- 3. Coupon Codes
CREATE TABLE IF NOT EXISTS public.offer_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID REFERENCES public.offers(id) ON DELETE CASCADE,
  coupon_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('fixed', 'percentage')),
  discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value >= 0),
  max_discount NUMERIC(12, 2),
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  usage_limit INTEGER,
  per_customer_limit INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiry_date TIMESTAMPTZ NOT NULL,
  customer_eligibility TEXT NOT NULL DEFAULT 'all' CHECK (customer_eligibility IN ('all', 'new_customers', 'existing_customers')),
  terms_conditions TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Offer & Coupon Redemptions (Authoritatively written server-side)
CREATE TABLE IF NOT EXISTS public.offer_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID REFERENCES public.offers(id) ON DELETE SET NULL,
  coupon_id UUID REFERENCES public.offer_coupons(id) ON DELETE SET NULL,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_amount NUMERIC(12, 2) NOT NULL,
  discount_amount NUMERIC(12, 2) NOT NULL,
  final_amount NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'reversed')),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Referral Program Configuration & Customer Referral Tracking
CREATE TABLE IF NOT EXISTS public.referral_programs (
  id INTEGER PRIMARY KEY DEFAULT 1,
  title TEXT NOT NULL DEFAULT 'Refer & Earn with Venus One',
  description TEXT NOT NULL DEFAULT 'Share your referral code with friends and earn rewards on their first completed service.',
  reward_amount NUMERIC(12, 2) NOT NULL DEFAULT 100,
  terms_conditions TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  referral_code TEXT NOT NULL,
  referred_name TEXT,
  reward_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reward_status TEXT NOT NULL DEFAULT 'pending' CHECK (reward_status IN ('pending', 'eligible', 'credited', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Additive columns on existing applications & payments tables
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS applied_offer_id UUID REFERENCES public.offers(id),
  ADD COLUMN IF NOT EXISTS applied_coupon_id UUID REFERENCES public.offer_coupons(id),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_payable_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS applying_for TEXT NOT NULL DEFAULT 'self',
  ADD COLUMN IF NOT EXISTS applicant_relationship TEXT,
  ADD COLUMN IF NOT EXISTS payment_preference TEXT NOT NULL DEFAULT 'pay_later';

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_preference TEXT;

-- 7. Enable Row Level Security
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_referrals ENABLE ROW LEVEL SECURITY;

-- Customers can only read published, active offers (and Admins can manage all)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offers' AND policyname = 'Read published offers') THEN
    CREATE POLICY "Read published offers"
      ON public.offers FOR SELECT
      TO authenticated
      USING (
        (status = 'published' AND expiry_date >= NOW())
        OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin'))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offers' AND policyname = 'Admin manage offers') THEN
    CREATE POLICY "Admin manage offers"
      ON public.offers FOR ALL
      TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offer_services' AND policyname = 'Read offer services') THEN
    CREATE POLICY "Read offer services"
      ON public.offer_services FOR SELECT
      TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offer_services' AND policyname = 'Admin manage offer services') THEN
    CREATE POLICY "Admin manage offer services"
      ON public.offer_services FOR ALL
      TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offer_coupons' AND policyname = 'Read active coupons') THEN
    CREATE POLICY "Read active coupons"
      ON public.offer_coupons FOR SELECT
      TO authenticated
      USING (
        is_active = true
        OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin'))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offer_coupons' AND policyname = 'Admin manage coupons') THEN
    CREATE POLICY "Admin manage coupons"
      ON public.offer_coupons FOR ALL
      TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'offer_redemptions' AND policyname = 'Customer read own redemptions') THEN
    CREATE POLICY "Customer read own redemptions"
      ON public.offer_redemptions FOR SELECT
      TO authenticated
      USING (
        customer_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin'))
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'referral_programs' AND policyname = 'Read active referral program') THEN
    CREATE POLICY "Read active referral program"
      ON public.referral_programs FOR SELECT
      TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'referral_programs' AND policyname = 'Admin manage referral program') THEN
    CREATE POLICY "Admin manage referral program"
      ON public.referral_programs FOR ALL
      TO authenticated
      USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin')));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'customer_referrals' AND policyname = 'Customer read own referrals') THEN
    CREATE POLICY "Customer read own referrals"
      ON public.customer_referrals FOR SELECT
      TO authenticated
      USING (
        referrer_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin'))
      );
  END IF;
END $$;

-- 8. Storage bucket for Offer Banners (Public read, Admin-only upload/delete)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'offer-banners',
  'offer-banners',
  true,
  3145728,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admin upload offer banners') THEN
    CREATE POLICY "Admin upload offer banners"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'offer-banners'
        AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'super_admin'))
      );
  END IF;
END $$;
