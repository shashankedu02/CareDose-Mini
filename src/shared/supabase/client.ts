import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from "@supabase/supabase-js";

/** Where the session is kept on this device, so it survives a reload (FR-01). */
export const AUTH_STORAGE_KEY = "caredose.auth";

// A reply with one of these statuses may not have a body.
const bodiless = [101, 103, 204, 205, 304];

/**
 * The query library reports status 0 both when nothing came back and when a
 * reply broke off part way. Only the first is "offline" (D-042), so each reply is
 * read to the end here, and a broken one becomes a 502 Bad Gateway.
 */
function wholeReplies(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await send(input, init);
    try {
      const body = await response.arrayBuffer();
      return new Response(bodiless.includes(response.status) ? null : body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } catch {
      return new Response(null, { status: 502 });
    }
  };
}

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
    global: {
      fetch: wholeReplies(
        options.fetch ?? ((input, init) => fetch(input, init)),
      ),
    },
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
