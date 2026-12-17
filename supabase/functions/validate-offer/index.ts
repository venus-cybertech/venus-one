import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const offerId = body.offer_id ? String(body.offer_id) : null;
    const couponCode = body.coupon_code ? String(body.coupon_code).trim().toUpperCase() : null;
    const serviceIds: string[] = Array.isArray(body.service_ids)
      ? body.service_ids.map(String)
      : body.service_id
      ? [String(body.service_id)]
      : [];

    const now = new Date();

    // Calculate authoritative base price from services table
    let originalAmount = 0;
    if (serviceIds.length > 0) {
      const { data: svcRows } = await admin
        .from('services')
        .select('id, service_fee, fee, price')
        .in('id', serviceIds);

      for (const row of svcRows ?? []) {
        originalAmount += Number(row.service_fee ?? row.fee ?? row.price ?? 0);
      }
    }

    // Validate Coupon Code
    if (couponCode) {
      const { data: coupon } = await admin
        .from('offer_coupons')
        .select('*')
        .eq('coupon_code', couponCode)
        .maybeSingle();

      if (!coupon || !coupon.is_active) {
        return new Response(JSON.stringify({ error: 'Invalid or inactive coupon code.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (new Date(coupon.start_date) > now || new Date(coupon.expiry_date) < now) {
        return new Response(JSON.stringify({ error: 'This coupon code has expired or is not active yet.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
        return new Response(JSON.stringify({ error: 'This coupon has reached its maximum usage limit.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { count: customerUses } = await admin
        .from('offer_redemptions')
        .select('id', { count: 'exact', head: true })
        .eq('coupon_id', coupon.id)
        .eq('customer_id', userData.user.id)
        .eq('status', 'applied');

      if ((customerUses ?? 0) >= (coupon.per_customer_limit ?? 1)) {
        return new Response(JSON.stringify({ error: 'You have already used this coupon code.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (coupon.customer_eligibility === 'new_customers') {
        const { count: priorApps } = await admin
          .from('applications')
          .select('id', { count: 'exact', head: true })
          .eq('customer_id', userData.user.id);
        if ((priorApps ?? 0) > 0) {
          return new Response(
            JSON.stringify({ error: 'This coupon is valid only for first-time applicants.' }),
            { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      if (originalAmount > 0 && originalAmount < Number(coupon.min_order_amount ?? 0)) {
        return new Response(
          JSON.stringify({
            error: `Minimum service value of ₹${coupon.min_order_amount} required for this coupon.`,
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let discount =
        coupon.discount_type === 'percentage'
          ? (originalAmount * Number(coupon.discount_value)) / 100
          : Number(coupon.discount_value);

      if (coupon.max_discount !== null && discount > Number(coupon.max_discount)) {
        discount = Number(coupon.max_discount);
      }
      if (originalAmount > 0 && discount > originalAmount) {
        discount = originalAmount;
      }

      const finalAmount = Math.max(0, originalAmount - discount);
      return new Response(
        JSON.stringify({
          valid: true,
          coupon_id: coupon.id,
          offer_id: coupon.offer_id,
          coupon_code: coupon.coupon_code,
          title: coupon.title,
          original_amount: originalAmount,
          discount_amount: Math.round(discount * 100) / 100,
          final_amount: Math.round(finalAmount * 100) / 100,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate Offer / Combo
    if (offerId) {
      const { data: offer } = await admin
        .from('offers')
        .select('*, offer_services(service_id, services(id, name, service_fee, fee, price))')
        .eq('id', offerId)
        .maybeSingle();

      if (!offer || offer.status !== 'published') {
        return new Response(JSON.stringify({ error: 'Offer is not currently active.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (new Date(offer.start_date) > now || new Date(offer.expiry_date) < now) {
        return new Response(JSON.stringify({ error: 'This offer has expired or has not started yet.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (offer.usage_limit !== null && offer.used_count >= offer.usage_limit) {
        return new Response(JSON.stringify({ error: 'Offer redemption limit has been reached.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const isMembersOnly =
        Boolean(offer.members_only) || Boolean((offer.eligibility_rules as Record<string, unknown> | null)?.members_only);
      if (isMembersOnly) {
        const { data: activeMem } = await admin
          .from('customer_memberships')
          .select('id, expires_at')
          .eq('customer_id', userData.user.id)
          .eq('status', 'active')
          .gte('expires_at', now.toISOString())
          .limit(1)
          .maybeSingle();

        if (!activeMem) {
          return new Response(
            JSON.stringify({
              error: 'This exclusive offer is only available for active VENUS ONE Annual Membership holders.',
            }),
            { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      const linkedServices = (offer.offer_services ?? []) as Array<{
        service_id: string;
        services: { id: string; service_fee?: number; fee?: number; price?: number } | null;
      }>;

      if (offer.offer_type === 'combo') {
        const comboTotal = linkedServices.reduce(
          (acc, s) => acc + Number(s.services?.service_fee ?? s.services?.fee ?? s.services?.price ?? 0),
          0
        );
        const comboPrice = Number(offer.combo_price ?? comboTotal);
        const discount = Math.max(0, comboTotal - comboPrice);
        return new Response(
          JSON.stringify({
            valid: true,
            offer_id: offer.id,
            title: offer.title,
            original_amount: comboTotal,
            discount_amount: Math.round(discount * 100) / 100,
            final_amount: Math.round(comboPrice * 100) / 100,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let discount =
        offer.discount_type === 'percentage'
          ? (originalAmount * Number(offer.discount_value)) / 100
          : Number(offer.discount_value);

      if (offer.max_discount !== null && discount > Number(offer.max_discount)) {
        discount = Number(offer.max_discount);
      }
      if (originalAmount > 0 && discount > originalAmount) {
        discount = originalAmount;
      }

      return new Response(
        JSON.stringify({
          valid: true,
          offer_id: offer.id,
          title: offer.title,
          original_amount: originalAmount,
          discount_amount: Math.round(discount * 100) / 100,
          final_amount: Math.max(0, Math.round((originalAmount - discount) * 100) / 100),
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Provide offer_id or coupon_code to validate.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
