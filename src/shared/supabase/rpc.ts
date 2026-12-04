import type { SupabaseClient } from "@supabase/supabase-js";
import { databaseTrim } from "../lib/database-text";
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

export interface PrescriptionFields {
  medicineName: string;
  strengthText: string;
  /** As typed. It is sent as text so that no digit is changed on the way. */
  quantity: string;
  unit: string;
  instructionNote: string;
  doctorName: string;
  prescribedOn: string;
  startDate: string;
  /** Empty when there is no end date. */
  endDate: string;
  slotIds: string[];
}

function prescriptionId(data: unknown): string {
  const id = (data as { prescription_id?: unknown } | null)?.prescription_id;
  if (typeof id !== "string") throw new Error("Unreadable result");
  return id;
}

// The database trims the texts and turns blanks into null (D-048). The key is
// made once per opened form, so a repeated send cannot add a second one.
export async function createPrescription(
  client: SupabaseClient,
  residentId: string,
  fields: PrescriptionFields,
  idempotencyKey: string,
  /** The prescription this one replaces (T-038). */
  replacesId: string | null = null,
): Promise<string> {
  const { data, error } = await client.rpc("create_prescription", {
    p_resident_id: residentId,
    p_medicine_name: fields.medicineName,
    p_strength_text: fields.strengthText,
    p_dose_quantity: databaseTrim(fields.quantity),
    p_dose_unit: fields.unit,
    p_instruction_note: fields.instructionNote,
    p_doctor_name: fields.doctorName,
    p_prescribed_on: fields.prescribedOn,
    p_start_date: fields.startDate,
    p_end_date: fields.endDate || null,
    p_slot_ids: fields.slotIds,
    p_replaces_id: replacesId,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  return prescriptionId(data);
}

export async function stopPrescription(
  client: SupabaseClient,
  id: string,
  effectiveOn: string,
  reason: string,
): Promise<string> {
  const { data, error } = await client.rpc("stop_prescription", {
    p_prescription_id: id,
    p_effective_on: effectiveOn,
    p_reason: reason,
  });
  if (error) throw error;
  return prescriptionId(data);
}

/** Lets doses be created again for one waiting prescription (D-065). */
export async function confirmPrescription(
  client: SupabaseClient,
  id: string,
): Promise<string> {
  const { data, error } = await client.rpc("confirm_prescription", {
    p_prescription_id: id,
  });
  if (error) throw error;
  return prescriptionId(data);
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

export interface RecordFields {
  doseEventId: string;
  outcome: "given" | "skipped" | "refused";
  /** As typed, for Given; `null` for Skipped and Refused. */
  quantity: string | null;
  /** Empty when none was needed. */
  reason: string;
  /** When it happened, as an ISO time. */
  reportedAt: string;
  /** The phone's clock at the tap, for finding faults only. */
  clientRecordedAt: string;
  /** One for each attempt, reused when the same attempt is sent again. */
  idempotencyKey: string;
}

/** Records one dose; the database decides who may and when (D-057, D-070). */
export async function recordDose(
  client: SupabaseClient,
  fields: RecordFields,
): Promise<string> {
  const { data, error } = await client.rpc("record_dose", {
    p_dose_event_id: fields.doseEventId,
    p_outcome: fields.outcome,
    // Sent as typed: the database refuses what it cannot store, never rounds.
    p_quantity_given: fields.quantity,
    p_reason: databaseTrim(fields.reason) || null,
    p_reported_at: fields.reportedAt,
    p_client_recorded_at: fields.clientRecordedAt,
    p_idempotency_key: fields.idempotencyKey,
  });
  if (error) throw error;
  const id = (data as { record_id?: unknown } | null)?.record_id;
  if (typeof id !== "string") throw new Error("Unreadable result");
  return id;
}

export interface CorrectionFields {
  doseEventId: string;
  /** The record that was on screen; another one gives `STALE_RECORD`. */
  expectedHeadId: string;
  outcome: "given" | "skipped" | "refused";
  /** As typed, for Given; `null` for Skipped and Refused. */
  quantity: string | null;
  reason: string;
  /** When it happened, as an ISO time. */
  reportedAt: string;
  idempotencyKey: string;
}

function recordId(data: unknown): string {
  const id = (data as { record_id?: unknown } | null)?.record_id;
  if (typeof id !== "string") throw new Error("Unreadable result");
  return id;
}

/** Adds a correction, or enters a dose again after a removal (D-077). */
export async function correctDoseRecord(
  client: SupabaseClient,
  fields: CorrectionFields,
): Promise<string> {
  const { data, error } = await client.rpc("correct_dose_record", {
    p_dose_event_id: fields.doseEventId,
    p_expected_head_id: fields.expectedHeadId,
    p_outcome: fields.outcome,
    p_quantity_given: fields.quantity,
    p_reason: databaseTrim(fields.reason),
    p_reported_at: fields.reportedAt,
    p_idempotency_key: fields.idempotencyKey,
  });
  if (error) throw error;
  return recordId(data);
}

export interface RemovalFields {
  doseEventId: string;
  expectedHeadId: string;
  reason: string;
  idempotencyKey: string;
}

/** Removes the standing record; every entry is kept (D-077). */
export async function voidDoseRecord(
  client: SupabaseClient,
  fields: RemovalFields,
): Promise<string> {
  const { data, error } = await client.rpc("void_dose_record", {
    p_dose_event_id: fields.doseEventId,
    p_expected_head_id: fields.expectedHeadId,
    p_reason: databaseTrim(fields.reason),
    p_idempotency_key: fields.idempotencyKey,
  });
  if (error) throw error;
  return recordId(data);
}

export interface RoundTimeFields {
  label: string;
  /** "08:00", meant in India. */
  time: string;
  order: number;
}

export async function createRoundTime(
  client: SupabaseClient,
  fields: RoundTimeFields,
): Promise<void> {
  const { error } = await client.rpc("create_round_slot", {
    p_label: fields.label,
    p_slot_time: fields.time,
    p_sort_order: fields.order,
  });
  if (error) throw error;
}

/** Replaces every field. A new time or "off" applies from tomorrow (D-018). */
export async function updateRoundTime(
  client: SupabaseClient,
  id: string,
  fields: RoundTimeFields & { active: boolean },
): Promise<void> {
  const { error } = await client.rpc("update_round_slot", {
    p_slot_id: id,
    p_label: fields.label,
    p_slot_time: fields.time,
    p_sort_order: fields.order,
    p_active: fields.active,
  });
  if (error) throw error;
}

export interface SettingsFields {
  homeName: string;
  isDemo: boolean;
  early: number;
  notify: number;
  overdue: number;
  missed: number;
  lateLimit: number;
  horizon: number;
}

export async function updateSettings(
  client: SupabaseClient,
  fields: SettingsFields,
): Promise<void> {
  const { error } = await client.rpc("update_settings", {
    p_home_name: fields.homeName,
    p_early_record_minutes: fields.early,
    p_notify_before_minutes: fields.notify,
    p_overdue_after_minutes: fields.overdue,
    p_missed_after_minutes: fields.missed,
    p_late_entry_limit_hours: fields.lateLimit,
    p_event_horizon_hours: fields.horizon,
    p_is_demo: fields.isDemo,
  });
  if (error) throw error;
}

export interface NewStaff {
  fullName: string;
  email: string;
  role: string;
}

/**
 * Adds a staff member through the one Edge Function (API_DOCUMENTATION 5.1).
 * Its error code is put in `message`, as a database function would.
 */
export async function createStaff(
  client: SupabaseClient,
  fields: NewStaff,
): Promise<{ temporaryPassword: string }> {
  const { data, error } = await client.functions.invoke("admin-create-staff", {
    body: {
      email: fields.email,
      full_name: fields.fullName,
      role: fields.role,
    },
  });
  if (error) {
    const response = (error as { context?: unknown }).context;
    if (response instanceof Response) {
      const reply = (await response.json().catch(() => null)) as {
        code?: unknown;
      } | null;
      if (typeof reply?.code === "string") throw { message: reply.code };
    }
    throw error;
  }
  const password = (data as { temporary_password?: unknown } | null)
    ?.temporary_password;
  if (typeof password !== "string") throw new Error("Unreadable result");
  return { temporaryPassword: password };
}

export async function setStaffActive(
  client: SupabaseClient,
  id: string,
  active: boolean,
): Promise<void> {
  const { error } = await client.rpc("set_staff_active", {
    p_staff_id: id,
    p_active: active,
  });
  if (error) throw error;
}

export async function completePasswordChange(
  client: SupabaseClient,
): Promise<void> {
  const { error } = await client.rpc("complete_password_change");
  if (error) throw error;
}
