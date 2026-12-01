import type { SupabaseClient } from "@supabase/supabase-js";

/** A row of `residents` (DATABASE_SCHEMA 3.4), as the screens use it. */
export interface Resident {
  id: string;
  display_name: string;
  room: string | null;
  allergy_note: string | null;
  active: boolean;
}

export const RESIDENT_COLUMNS = "id, display_name, room, allergy_note, active";

export const residentsKey = ["residents"] as const;

/** The row as it is on the server now. */
export async function readResident(
  client: SupabaseClient,
  id: string,
): Promise<Resident> {
  const { data, error } = await client
    .from("residents")
    .select(RESIDENT_COLUMNS)
    .eq("id", id)
    .retry(false)
    .maybeSingle<Resident>();
  if (error) throw error;
  // The same shape as a database function's error, for `mapRpcError`.
  if (!data) throw { message: "NOT_FOUND" };
  return data;
}
