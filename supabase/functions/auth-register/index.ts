import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PBKDF2_ITERATIONS = 210_000;

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

async function hashPin(pin: string, saltBytes: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toBase64(new Uint8Array(derivedBits));
}

async function deriveAuthPassword(userId: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(userId));
  return toBase64(new Uint8Array(sig)) + '!V1';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authPepper = Deno.env.get('VENUS_AUTH_PEPPER') ?? serviceRoleKey;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const fullName = String(body.full_name ?? '').trim();
    const mobileDigits = String(body.mobile ?? '').replace(/\D/g, '').slice(-10);
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const pin = String(body.pin ?? '').trim();
    const consentAccepted = Boolean(body.consent_accepted);

    if (fullName.length < 2 || fullName.length > 100) {
      return new Response(
        JSON.stringify({ error: 'Please enter your full name (2–100 characters).' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
      return new Response(
        JSON.stringify({ error: 'Please enter a valid 10-digit Indian mobile number.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!/^\d{6}$/.test(pin)) {
      return new Response(
        JSON.stringify({ error: 'PIN must be exactly 6 digits.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!consentAccepted) {
      return new Response(
        JSON.stringify({ error: 'You must accept the Terms & Conditions and Privacy Policy.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const mobileE164 = `+91${mobileDigits}`;

    const { data: existingCred } = await admin
      .from('customer_pin_credentials')
      .select('user_id')
      .eq('mobile_e164', mobileE164)
      .maybeSingle();

    if (existingCred) {
      return new Response(
        JSON.stringify({ error: 'An account with this mobile number already exists.' }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const internalEmail = `customer.${mobileDigits}@venusone.internal`;
    const initialPassword = toBase64(crypto.getRandomValues(new Uint8Array(32)));

    const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
      email: internalEmail,
      password: initialPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        mobile: mobileE164,
        role: 'customer',
      },
    });

    if (userErr || !createdUser.user) {
      return new Response(
        JSON.stringify({ error: userErr?.message ?? 'Failed to register customer account.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = createdUser.user.id;
    const derivedPassword = await deriveAuthPassword(userId, authPepper);
    await admin.auth.admin.updateUserById(userId, { password: derivedPassword });

    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const pinHash = await hashPin(pin, saltBytes);
    const pinSalt = toBase64(saltBytes);

    const { error: credErr } = await admin.from('customer_pin_credentials').insert({
      user_id: userId,
      mobile_e164: mobileE164,
      pin_hash: pinHash,
      pin_salt: pinSalt,
    });

    if (credErr) {
      await admin.auth.admin.deleteUser(userId);
      return new Response(
        JSON.stringify({ error: 'Could not store security credentials. Please contact support.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Automatic customer activation: no Admin approval required for customer accounts.
    // Role is strictly enforced server-side as 'customer'.
    const customerCode = `VON${mobileDigits.slice(-6)}`;
    const { error: profileErr } = await admin.from('profiles').upsert({
      id: userId,
      full_name: fullName,
      mobile: mobileE164,
      email,
      role: 'customer',
      account_status: 'approved',
      is_active: true,
      customer_code: customerCode,
    });

    if (profileErr) {
      return new Response(
        JSON.stringify({
          error: `Account created, but profile initialization failed: ${profileErr.message}`,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await admin.from('audit_logs').insert({
      actor_id: userId,
      action: 'customer_registered_auto_activated',
      entity_type: 'profiles',
      entity_id: userId,
      metadata: { mobile_masked: `+91******${mobileDigits.slice(-4)}` },
    });

    return new Response(
      JSON.stringify({
        status: 'approved',
        message:
          'Your Venus One customer account is active! You can sign in immediately with your mobile number and 6-digit PIN.',
        customer_code: customerCode,
      }),
      { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
