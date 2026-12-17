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

    // Enforce Admin authorization
    const { data: profile } = await admin
      .from('profiles')
      .select('role')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (!profile || !['admin', 'super_admin'].includes(String(profile.role))) {
      return new Response(JSON.stringify({ error: 'Forbidden: Admin access required.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const action = String(body.action ?? '');

    if (action === 'upsert_offer') {
      const offerPayload = body.offer ?? {};
      const serviceIds: string[] = Array.isArray(body.service_ids) ? body.service_ids.map(String) : [];

      const membersOnly = Boolean(
        offerPayload.members_only || offerPayload.eligibility_rules?.members_only
      );
      const record = {
        id: offerPayload.id || undefined,
        title: String(offerPayload.title ?? '').trim(),
        subtitle: offerPayload.subtitle ? String(offerPayload.subtitle) : null,
        description: String(offerPayload.description ?? ''),
        offer_type: String(offerPayload.offer_type ?? 'service_discount'),
        festive_tag: offerPayload.festive_tag ? String(offerPayload.festive_tag) : null,
        banner_url: offerPayload.banner_url ? String(offerPayload.banner_url) : null,
        discount_type: String(offerPayload.discount_type ?? 'fixed'),
        discount_value: Number(offerPayload.discount_value ?? 0),
        max_discount: offerPayload.max_discount ? Number(offerPayload.max_discount) : null,
        combo_price: offerPayload.combo_price ? Number(offerPayload.combo_price) : null,
        min_order_amount: Number(offerPayload.min_order_amount ?? 0),
        start_date: offerPayload.start_date,
        expiry_date: offerPayload.expiry_date,
        eligibility_rules: { ...(offerPayload.eligibility_rules ?? {}), members_only: membersOnly },
        members_only: membersOnly,
        terms_conditions: String(offerPayload.terms_conditions ?? ''),
        is_featured: Boolean(offerPayload.is_featured),
        status: String(offerPayload.status ?? 'draft'),
        usage_limit: offerPayload.usage_limit ? Number(offerPayload.usage_limit) : null,
        created_by: userData.user.id,
        updated_at: new Date().toISOString(),
      };

      const { data: savedOffer, error: saveErr } = await admin
        .from('offers')
        .upsert(record)
        .select('*')
        .single();

      if (saveErr || !savedOffer) {
        return new Response(JSON.stringify({ error: saveErr?.message ?? 'Save failed' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await admin.from('offer_services').delete().eq('offer_id', savedOffer.id);
      if (serviceIds.length > 0) {
        await admin.from('offer_services').insert(
          serviceIds.map((sid) => ({ offer_id: savedOffer.id, service_id: sid }))
        );
      }

      return new Response(JSON.stringify({ offer: savedOffer }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'set_offer_status') {
      const { error } = await admin
        .from('offers')
        .update({ status: String(body.status), updated_at: new Date().toISOString() })
        .eq('id', String(body.offer_id));
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete_offer') {
      const { error } = await admin.from('offers').delete().eq('id', String(body.offer_id));
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'upsert_coupon') {
      const c = body.coupon ?? {};
      const { data, error } = await admin
        .from('offer_coupons')
        .upsert({
          id: c.id || undefined,
          offer_id: c.offer_id || null,
          coupon_code: String(c.coupon_code ?? '').trim().toUpperCase(),
          title: String(c.title ?? ''),
          description: c.description ? String(c.description) : null,
          discount_type: String(c.discount_type ?? 'fixed'),
          discount_value: Number(c.discount_value ?? 0),
          max_discount: c.max_discount ? Number(c.max_discount) : null,
          min_order_amount: Number(c.min_order_amount ?? 0),
          usage_limit: c.usage_limit ? Number(c.usage_limit) : null,
          per_customer_limit: Number(c.per_customer_limit ?? 1),
          start_date: c.start_date,
          expiry_date: c.expiry_date,
          customer_eligibility: String(c.customer_eligibility ?? 'all'),
          terms_conditions: String(c.terms_conditions ?? ''),
          is_active: c.is_active !== false,
        })
        .select('*')
        .single();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ coupon: data }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'upsert_referral_program') {
      const r = body.referral ?? {};
      const { data, error } = await admin
        .from('referral_programs')
        .upsert({
          id: 1,
          title: String(r.title ?? 'Refer & Earn'),
          description: String(r.description ?? ''),
          reward_amount: Number(r.reward_amount ?? 0),
          terms_conditions: String(r.terms_conditions ?? ''),
          is_active: r.is_active !== false,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ referral_program: data }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'get_reports') {
      const [offersRes, redemptionsRes, appsRes] = await Promise.all([
        admin.from('offers').select('*').order('created_at', { ascending: false }),
        admin.from('offer_redemptions').select('*').order('redeemed_at', { ascending: false }).limit(100),
        admin.from('applications').select('id, applied_offer_id, discount_amount, final_payable_amount').not('applied_offer_id', 'is', null),
      ]);

      return new Response(
        JSON.stringify({
          offers: offersRes.data ?? [],
          redemptions: redemptionsRes.data ?? [],
          applications_with_offers: appsRes.data ?? [],
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Unknown admin action.' }), {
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
