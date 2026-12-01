import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";

/** Where the session is kept on this device, so it survives a reload (FR-01). */
export const AUTH_STORAGE_KEY = "caredose.auth";

export function createSupabaseClient(
  url: string,
  anonKey: string,
  options: {
    auth?: SupabaseClientOptions<"public">["auth"];
    fetch?: typeof fetch;
  } = {},
): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      storageKey: AUTH_STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      // Sign-in is email and password only; nothing arrives in the address.
      detectSessionInUrl: false,
      ...options.auth,
    },
    global: options.fetch ? { fetch: options.fetch } : {},
  });
}

/**
 * The app's client from the two browser-safe variables (CONFIGURATION section 1),
 * or `null` when they are missing or unusable, so the app can say so.
 */
export function createSupabaseFromEnv(
  url: string | undefined = import.meta.env.VITE_SUPABASE_URL,
  anonKey: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY,
): SupabaseClient | null {
  if (!url || !anonKey) return null;
  try {
    return createSupabaseClient(url, anonKey);
  } catch {
    return null;
  }
}
