import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext } from "react";

/** `null` means the app has no backend settings. */
export const SupabaseContext = createContext<SupabaseClient | null>(null);
