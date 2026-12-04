/** A row of `prescriptions` (DATABASE_SCHEMA 3.5), as the screens use it. */
export interface Prescription {
  id: string;
  resident_id: string;
  medicine_name: string;
  strength_text: string | null;
  dose_quantity: number;
  dose_unit: Unit;
  instruction_note: string | null;
  doctor_name: string;
  prescribed_on: string;
  start_date: string;
  end_date: string | null;
  status: "active" | "stopped";
  stop_effective_on: string | null;
  stop_reason: string | null;
  awaiting_confirmation_since: string | null;
  /** The prescription this one replaced, if it is a replacement. */
  replaces_prescription_id: string | null;
  prescription_slots: { round_slot_id: string }[];
}

export const UNITS = [
  "tablet",
  "capsule",
  "ml",
  "drops",
  "puff",
  "sachet",
  "other",
] as const;

export type Unit = (typeof UNITS)[number];

export const PRESCRIPTION_COLUMNS =
  "id, resident_id, medicine_name, strength_text, dose_quantity, dose_unit, " +
  "instruction_note, doctor_name, prescribed_on, start_date, end_date, " +
  "status, stop_effective_on, stop_reason, awaiting_confirmation_since, " +
  "replaces_prescription_id, " +
  "prescription_slots(round_slot_id)";

export interface RoundSlot {
  id: string;
  label: string;
  slot_time: string;
  active: boolean;
}

export const prescriptionsKey = ["prescriptions"] as const;

/**
 * Whether a stop can still be entered: for an active one, or to bring a stop
 * that is still ahead to an earlier date (D-054).
 */
export const canStop = (prescription: Prescription, today: string) =>
  prescription.status === "active" ||
  (prescription.stop_effective_on ?? "") > today;

/**
 * Waiting for a supervisor after a reactivation, so no new dose is created
 * (D-065). An old mark means nothing once the prescription has stopped or ended.
 */
export const isAwaitingConfirmation = (
  {
    awaiting_confirmation_since,
    stop_effective_on,
    end_date,
  }: Pick<
    Prescription,
    "awaiting_confirmation_since" | "stop_effective_on" | "end_date"
  >,
  today: string,
) =>
  awaiting_confirmation_since !== null &&
  (stop_effective_on === null || stop_effective_on > today) &&
  (end_date === null || end_date >= today);
