import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PBKDF2_ITERATIONS = 210_000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

function fromBase64(str: string): Uint8Array {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyPin(pin: string, saltBase64: string, expectedHashBase64: string): Promise<boolean> {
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
      salt: fromBase64(saltBase64),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return constantTimeEqual(new Uint8Array(derivedBits), fromBase64(expectedHashBase64));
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
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authPepper = Deno.env.get('VENUS_AUTH_PEPPER') ?? serviceRoleKey;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const rawIdentifier = String(body.mobile ?? body.identifier ?? '').trim();
    const mobileDigits = rawIdentifier.replace(/\D/g, '').slice(-10);
    const pin = String(body.pin ?? '').trim();
    const portal = body.portal === 'admin' ? 'admin' : body.portal === 'staff' ? 'staff' : 'customer';

    if (!/^\d{6}$/.test(pin)) {
      return new Response(
        JSON.stringify({ error: 'Enter a valid 6-digit security PIN.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let cred: Record<string, any> | null = null;
    let resolvedMobileDigits = mobileDigits;

    // Support Staff ID (e.g. STF-1001) lookup on Staff Portal, or 10-digit mobile on all portals
    if (portal === 'staff' && !/^[6-9]\d{9}$/.test(mobileDigits) && rawIdentifier.length >= 3) {
      const { data: staffProfile } = await admin
        .from('profiles')
        .select('id, mobile')
        .ilike('staff_code', rawIdentifier)
        .maybeSingle();

      if (staffProfile) {
        resolvedMobileDigits = String(staffProfile.mobile ?? '').replace(/\D/g, '').slice(-10);
        const { data: staffCred } = await admin
          .from('customer_pin_credentials')
          .select('*')
          .eq('user_id', staffProfile.id)
          .maybeSingle();
        cred = staffCred;
      }
    } else {
      if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
        return new Response(
          JSON.stringify({ error: 'Enter a valid 10-digit mobile number and 6-digit PIN.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const mobileE164 = `+91${mobileDigits}`;
      const { data: mobileCred } = await admin
        .from('customer_pin_credentials')
        .select('*')
        .eq('mobile_e164', mobileE164)
        .maybeSingle();
      cred = mobileCred;
    }

    if (!cred) {
      return new Response(
        JSON.stringify({ error: 'Invalid credentials or PIN.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (cred.locked_until && new Date(cred.locked_until).getTime() > Date.now()) {
      const minutesLeft = Math.ceil((new Date(cred.locked_until).getTime() - Date.now()) / 60000);
      return new Response(
        JSON.stringify({
          error: `Too many failed attempts. Account temporarily locked for ${minutesLeft} minute(s).`,
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const isPinValid = await verifyPin(pin, cred.pin_salt, cred.pin_hash);

    if (!isPinValid) {
      const nextAttempts = (cred.failed_attempts ?? 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
        : null;

      await admin
        .from('customer_pin_credentials')
        .update({
          failed_attempts: shouldLock ? 0 : nextAttempts,
          locked_until: lockedUntil,
          last_failed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', cred.user_id);

      return new Response(
        JSON.stringify({
          error: shouldLock
            ? `Too many incorrect PIN attempts. Locked for ${LOCKOUT_MINUTES} minutes.`
            : `Invalid credentials or PIN. ${MAX_FAILED_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
        }),
        { status: shouldLock ? 429 : 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: profile, error: profileErr } = await admin
      .from('profiles')
      .select('*')
      .eq('id', cred.user_id)
      .maybeSingle();

    if (profileErr || !profile) {
      return new Response(
        JSON.stringify({ error: 'Account profile could not be loaded.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const role = String(profile.role ?? 'customer');
    if (portal === 'admin') {
      if (!['admin', 'super_admin'].includes(role)) {
        return new Response(
          JSON.stringify({
            error: 'Access denied. Only authorized Super Admin accounts can sign in here.',
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    } else if (portal === 'staff') {
      if (role !== 'staff' && role !== 'lead_manager') {
        return new Response(
          JSON.stringify({
            error: 'Access denied. Only active Staff or Lead Manager accounts can sign in here.',
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    } else if (role !== 'customer') {
      return new Response(
        JSON.stringify({
          error:
            role === 'staff' || role === 'lead_manager'
              ? 'Staff & Lead Manager accounts must sign in through the Staff Login page.'
              : 'Admin accounts must sign in through the Super Admin Login page.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Customer registration is automatic; only explicitly suspended/rejected accounts are blocked.
    const isBlocked =
      profile.account_status === 'rejected' ||
      profile.account_status === 'suspended' ||
      profile.is_active === false;

    if (isBlocked && role !== 'customer') {
      return new Response(
        JSON.stringify({
          error: 'Your account is currently inactive or suspended. Please contact Super Admin.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (
      role === 'customer' &&
      (profile.account_status === 'rejected' || profile.account_status === 'suspended')
    ) {
      return new Response(
        JSON.stringify({
          error: 'Your customer account is currently suspended. Please contact Venus Support.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await admin
      .from('customer_pin_credentials')
      .update({
        failed_attempts: 0,
        locked_until: null,
        last_login_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', cred.user_id);

    const { data: authUser } = await admin.auth.admin.getUserById(cred.user_id);
    const internalEmail =
      authUser.user?.email ?? `customer.${resolvedMobileDigits}@venusone.internal`;
    const derivedPassword = await deriveAuthPassword(cred.user_id, authPepper);

    const anonClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: sessionData, error: signInErr } = await anonClient.auth.signInWithPassword({
      email: internalEmail,
      password: derivedPassword,
    });

    if (signInErr || !sessionData.session) {
      return new Response(
        JSON.stringify({ error: signInErr?.message ?? 'Unable to establish secure session.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await admin.from('audit_logs').insert({
      actor_id: cred.user_id,
      action: `${portal}_login_success`,
      entity_type: 'profiles',
      entity_id: cred.user_id,
      metadata: {
        mobile_masked: resolvedMobileDigits
          ? `+91******${resolvedMobileDigits.slice(-4)}`
          : 'staff_code',
        portal,
      },
    });

    return new Response(
      JSON.stringify({
        session: {
          access_token: sessionData.session.access_token,
          refresh_token: sessionData.session.refresh_token,
          expires_in: sessionData.session.expires_in,
        },
        profile,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
