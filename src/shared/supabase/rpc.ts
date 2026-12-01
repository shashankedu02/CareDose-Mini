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

export interface ResidentFields {
  displayName: string;
  room: string;
  allergyNote: string;
}

function residentId(data: unknown): string {
  const id = (data as { resident_id?: unknown } | null)?.resident_id;
  if (typeof id !== "string") throw new Error("Unreadable result");
  return id;
}

// The database trims the name and room and turns blanks into null (D-039), so
// the fields are sent as typed.
export async function createResident(
  client: SupabaseClient,
  fields: ResidentFields,
): Promise<string> {
  const { data, error } = await client.rpc("create_resident", {
    p_display_name: fields.displayName,
    p_room: fields.room,
    p_allergy_note: fields.allergyNote,
  });
  if (error) throw error;
  return residentId(data);
}

/** Replaces every field, so the caller must pass all of them as they should be. */
export async function updateResident(
  client: SupabaseClient,
  id: string,
  fields: ResidentFields,
  active: boolean,
): Promise<string> {
  const { data, error } = await client.rpc("update_resident", {
    p_resident_id: id,
    p_display_name: fields.displayName,
    p_room: fields.room,
    p_allergy_note: fields.allergyNote,
    p_active: active,
  });
  if (error) throw error;
  return residentId(data);
}
