import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG, isSupabaseConfigured } from '../config/appConfig';

// Memory-only storage adapter so auth tokens are never persisted in localStorage/sessionStorage.
const memoryMap = new Map<string, string>();
const memoryStorage = {
  getItem: (key: string) => memoryMap.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryMap.set(key, value);
  },
  removeItem: (key: string) => {
    memoryMap.delete(key);
  },
};

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }
  if (!clientInstance) {
    clientInstance = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storage: memoryStorage,
      },
    });
  }
  return clientInstance;
}

export async function callEdgeFunction<TResponse>(
  functionName: string,
  payload: Record<string, unknown>,
  accessToken?: string
): Promise<{ data: TResponse | null; error: string | null; status: number }> {
  if (!isSupabaseConfigured) {
    return {
      data: null,
      error:
        'Supabase connection is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable live backend operations.',
      status: 0,
    };
  }

  try {
    const url = `${APP_CONFIG.supabaseUrl}/functions/v1/${functionName}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: APP_CONFIG.supabaseAnonKey,
    };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (json && typeof json.error === 'string' && json.error) ||
        (res.status === 404
          ? `Edge Function "${functionName}" is not deployed on Supabase project.`
          : `Request failed with status ${res.status}.`);
      return { data: null, error: msg, status: res.status };
    }

    return { data: json as TResponse, error: null, status: res.status };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Network error';
    const friendly =
      rawMsg === 'Failed to fetch'
        ? `Unable to reach backend Edge Function "${functionName}". Ensure Supabase Edge Functions are deployed and accessible.`
        : `Network error contacting backend: ${rawMsg}`;
    return {
      data: null,
      error: friendly,
      status: 0,
    };
  }
}
