import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../config/appConfig';
import {
  DEMO_ADMIN_PROFILE,
  DEMO_LEAD_MANAGER_PROFILE,
  DEMO_PROFILE,
  DEMO_STAFF_PROFILE,
  recordDemoStaffCheckIn,
  recordDemoStaffCheckOut,
} from '../services/demoStore';
import { staffAttendanceAction } from '../services/portalService';
import { callEdgeFunction, getSupabaseClient } from '../services/supabaseClient';
import type { AuthSession, CustomerProfile } from '../types/database';

interface RegisterPayload {
  full_name: string;
  mobile: string;
  email?: string;
  address?: string;
  pin: string;
  consent_accepted: boolean;
}

interface RegisterResponse {
  status: 'approved';
  message: string;
  customer_code?: string;
}

export type LoginPortal = 'customer' | 'admin' | 'staff';

interface AuthContextValue {
  session: AuthSession | null;
  profile: CustomerProfile | null;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  isSupabaseReady: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithPin: (identifier: string, pin: string, portal?: LoginPortal) => Promise<boolean>;
  registerCustomer: (payload: RegisterPayload) => Promise<RegisterResponse | null>;
  enterDemoMode: () => void;
  enterAdminDemoMode: () => void;
  enterStaffDemoMode: () => void;
  enterLeadManagerDemoMode: () => void;
  logout: () => Promise<void>;
  updateLocalProfile: (next: CustomerProfile) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function deriveDirectFallbackPassword(identifier: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`venus-one-auth:${identifier}:${pin}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `V1#${hex.slice(0, 28)}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Auth session is strictly held in React memory (never localStorage/sessionStorage).
  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client || !session?.accessToken || !session?.refreshToken) return;
    client.auth
      .setSession({
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
      })
      .catch(() => {
        // Handled cleanly on subsequent API calls
      });
  }, [session]);

  const loginWithPin = useCallback(
    async (identifier: string, pin: string, portal: LoginPortal = 'customer'): Promise<boolean> => {
      setAuthError(null);

      if (!isSupabaseConfigured) {
        setAuthError(
          'Live authentication requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Use Preview / Demo Mode below to explore the portal.'
        );
        return false;
      }

      const res = await callEdgeFunction<{
        session: { access_token: string; refresh_token: string; expires_in: number };
        profile: CustomerProfile;
      }>('auth-login', { mobile: identifier, identifier, pin, portal });

      if (res.data?.session && res.data?.profile) {
        const supabase = getSupabaseClient();
        if (supabase) {
          await supabase.auth.setSession({
            access_token: res.data.session.access_token,
            refresh_token: res.data.session.refresh_token,
          });
        }
        setSession({
          accessToken: res.data.session.access_token,
          refreshToken: res.data.session.refresh_token,
          expiresAt: Date.now() + (res.data.session.expires_in ?? 3600) * 1000,
        });
        setProfile(res.data.profile);
        setIsDemoMode(false);
        if (res.data.profile.role === 'staff') {
          staffAttendanceAction(
            res.data.session.access_token,
            'check_in',
            'Auto login attendance'
          ).catch(() => {});
        }
        return true;
      }

      // Direct Supabase Auth fallback ONLY when auth-login Edge Function is undeployed/unreachable
      if (res.status === 0 || res.status === 404) {
        const supabase = getSupabaseClient();
        const digits = identifier.replace(/\D/g, '').slice(-10);
        if (supabase && /^[6-9]\d{9}$/.test(digits) && /^\d{6}$/.test(pin)) {
          const fallbackEmail =
            portal === 'staff'
              ? `staff.${digits}@venusone.internal`
              : `customer.${digits}@venusone.internal`;
          const fallbackPwd = await deriveDirectFallbackPassword(digits, pin);
          const { data: directData, error: directErr } = await supabase.auth.signInWithPassword({
            email: fallbackEmail,
            password: fallbackPwd,
          });

          if (!directErr && directData.session && directData.user) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', directData.user.id)
              .maybeSingle();

            if (prof) {
              const role = String(prof.role ?? 'customer');
              const roleAllowed =
                (portal === 'admin' && ['admin', 'super_admin'].includes(role)) ||
                (portal === 'staff' && ['staff', 'lead_manager'].includes(role)) ||
                (portal === 'customer' && role === 'customer');

              if (!roleAllowed) {
                await supabase.auth.signOut();
                setAuthError(`This account must sign in via the ${role} portal.`);
                return false;
              }
              if (prof.account_status === 'suspended' || prof.account_status === 'rejected') {
                await supabase.auth.signOut();
                setAuthError('This account is suspended. Please contact Super Admin.');
                return false;
              }

              setSession({
                accessToken: directData.session.access_token,
                refreshToken: directData.session.refresh_token,
                expiresAt: Date.now() + (directData.session.expires_in ?? 3600) * 1000,
              });
              setProfile(prof as CustomerProfile);
              setIsDemoMode(false);
              if (role === 'staff') {
                staffAttendanceAction(
                  directData.session.access_token,
                  'check_in',
                  'Auto login attendance'
                ).catch(() => {});
              }
              return true;
            }
          }
        }
      }

      setAuthError(
        res.error ?? 'Authentication failed. Please check your credentials and 6-digit PIN.'
      );
      return false;
    },
    []
  );

  const registerCustomer = useCallback(
    async (payload: RegisterPayload): Promise<RegisterResponse | null> => {
      setAuthError(null);

      if (!isSupabaseConfigured) {
        setAuthError(
          'Live registration requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
        );
        return null;
      }

      const res = await callEdgeFunction<RegisterResponse>('auth-register', {
        full_name: payload.full_name,
        mobile: payload.mobile,
        email: payload.email || null,
        address: payload.address || null,
        pin: payload.pin,
        consent_accepted: payload.consent_accepted,
      });

      if (res.data && !res.error) {
        return res.data;
      }

      // Direct Supabase Auth signUp fallback when auth-register Edge Function is undeployed/unreachable
      if (res.status === 0 || res.status === 404) {
        const supabase = getSupabaseClient();
        const digits = payload.mobile.replace(/\D/g, '').slice(-10);
        if (supabase && /^[6-9]\d{9}$/.test(digits) && /^\d{6}$/.test(payload.pin)) {
          const internalEmail = `customer.${digits}@venusone.internal`;
          const derivedPwd = await deriveDirectFallbackPassword(digits, payload.pin);
          const customerCode = `VON${digits.slice(-6)}`;
          const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
            email: internalEmail,
            password: derivedPwd,
            options: {
              data: {
                full_name: payload.full_name.trim(),
                mobile: `+91${digits}`,
                role: 'customer',
              },
            },
          });

          if (!signUpErr && signUpData.user) {
            await supabase.from('profiles').upsert({
              id: signUpData.user.id,
              full_name: payload.full_name.trim(),
              mobile: `+91${digits}`,
              email: payload.email?.trim() || null,
              address: payload.address?.trim() || null,
              role: 'customer',
              account_status: 'approved',
              is_active: true,
              customer_code: customerCode,
            });
            return {
              status: 'approved',
              message:
                'Your Venus One customer account is active! You can sign in immediately with your mobile number and 6-digit PIN.',
              customer_code: customerCode,
            };
          }
          if (signUpErr) {
            setAuthError(signUpErr.message);
            return null;
          }
        }
      }

      setAuthError(res.error ?? 'Registration could not be completed.');
      return null;
    },
    []
  );

  const enterDemoMode = useCallback(() => {
    setAuthError(null);
    setSession(null);
    setProfile(DEMO_PROFILE);
    setIsDemoMode(true);
  }, []);

  const enterAdminDemoMode = useCallback(() => {
    setAuthError(null);
    setSession(null);
    setProfile(DEMO_ADMIN_PROFILE);
    setIsDemoMode(true);
  }, []);

  const enterStaffDemoMode = useCallback(() => {
    setAuthError(null);
    setSession(null);
    recordDemoStaffCheckIn(DEMO_STAFF_PROFILE.id, 'Auto login attendance');
    setProfile(DEMO_STAFF_PROFILE);
    setIsDemoMode(true);
  }, []);

  const enterLeadManagerDemoMode = useCallback(() => {
    setAuthError(null);
    setSession(null);
    setProfile(DEMO_LEAD_MANAGER_PROFILE);
    setIsDemoMode(true);
  }, []);

  const logout = useCallback(async () => {
    if (profile?.role === 'staff') {
      if (isDemoMode) {
        recordDemoStaffCheckOut(profile.id);
      } else if (session?.accessToken) {
        await staffAttendanceAction(
          session.accessToken,
          'check_out',
          'Auto logout attendance'
        ).catch(() => {});
      }
    }

    const supabase = getSupabaseClient();
    if (supabase && session) {
      await supabase.auth.signOut().catch(() => {});
    }
    setSession(null);
    setProfile(null);
    setIsDemoMode(false);
    setAuthError(null);
  }, [isDemoMode, profile, session]);

  const updateLocalProfile = useCallback((next: CustomerProfile) => {
    setProfile(next);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        isAuthenticated: Boolean(profile && (isDemoMode || session?.accessToken)),
        isDemoMode,
        isSupabaseReady: isSupabaseConfigured,
        authError,
        clearAuthError,
        loginWithPin,
        registerCustomer,
        enterDemoMode,
        enterAdminDemoMode,
        enterStaffDemoMode,
        enterLeadManagerDemoMode,
        logout,
        updateLocalProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
