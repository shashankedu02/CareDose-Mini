import type { SupabaseClient } from "@supabase/supabase-js";
import type { ServerTime } from "../lib/server-time";

// Wrappers for database functions. Writes go through here too, never through
// table calls (DIRECTORY_STRUCTURE rule 3).

function isServerTime(value: unknown): value is ServerTime {
  const time = value as Partial<ServerTime> | null | undefined;
  return typeof time?.now === "string" && typeof time.timezone === "string";
}

export async function getServerTime(
  client: SupabaseClient,
): Promise<ServerTime> {
  const { data, error } = await client.rpc("get_server_time");
  if (error) throw error;
  if (!isServerTime(data)) throw new Error("Unreadable server time");
  return data;
}
