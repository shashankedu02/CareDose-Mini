import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext } from "react";

/** `null` means the app has no backend settings. */
export const SupabaseContext = createContext<SupabaseClient | null>(null);

/** For screens behind sign-in, which only exist when there is a backend. */
export function useSupabase(): SupabaseClient {
  const client = useContext(SupabaseContext);
  if (!client) throw new Error("useSupabase needs backend settings");
  return client;
}
