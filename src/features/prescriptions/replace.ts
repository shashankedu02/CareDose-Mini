import type { Prescription } from "./prescription";

// What the replacement screen needs to say before a prescription is replaced
// (D-019, D-025, D-054, D-075). The database decides what is cancelled; this
// only shows the supervisor the same rule beforehand.

/** A dose of the old prescription, from a row of `v_dose_board`. */
export interface OldDose {
  dose_event_id: string;
  prescription_id: string;
  local_date: string;
  scheduled_at: string;
  slot_label: string;
  planned_quantity: number;
  dose_unit: string;
  effective_state:
    "scheduled" | "due" | "overdue" | "missed" | "recorded" | "cancelled";
  head_record_id: string | null;
  has_voided_record: boolean;
  outcome: "given" | "skipped" | "refused" | null;
}

export const OLD_DOSE_COLUMNS =
  "dose_event_id, prescription_id, local_date, scheduled_at, slot_label, " +
  "planned_quantity, dose_unit, effective_state, head_record_id, " +
  "has_voided_record, outcome";

/**
 * Whether a replacement would cancel this dose: never recorded, never voided,
 * not yet Overdue or Missed, and its time still ahead (D-025, D-059).
 */
export const willBeCancelled = (dose: OldDose, nowMs: number) =>
  (dose.effective_state === "scheduled" || dose.effective_state === "due") &&
  dose.head_record_id === null &&
  !dose.has_voided_record &&
  Date.parse(dose.scheduled_at) > nowMs;

/** The old prescription's doses from the first new date, in two groups. */
export function groupOldDoses(
  doses: OldDose[],
  prescriptionId: string,
  from: string,
  nowMs: number,
) {
  const mine = doses
    .filter(
      (dose) =>
        dose.prescription_id === prescriptionId &&
        dose.local_date >= from &&
        dose.effective_state !== "cancelled",
    )
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  return {
    cancelled: mine.filter((dose) => willBeCancelled(dose, nowMs)),
    stays: mine.filter((dose) => !willBeCancelled(dose, nowMs)),
  };
}

/**
 * Whether a replacement can be offered: still running, or with a stop that is
 * ahead, and not replaced before (D-049, D-054).
 */
export const canReplace = (
  prescription: Prescription,
  all: Prescription[],
  today: string,
) =>
  (prescription.status === "active" ||
    (prescription.stop_effective_on ?? "") > today) &&
  !all.some((other) => other.replaces_prescription_id === prescription.id);

/**
 * The latest date on which an earlier prescription in the chain stops, or
 * `null` when the chain has none. A replacement cannot start before it (D-054).
 */
export function earlierStopOf(
  prescription: Prescription,
  all: Prescription[],
): string | null {
  let latest: string | null = null;
  const seen = new Set<string>();
  let id = prescription.replaces_prescription_id;
  while (id && !seen.has(id)) {
    seen.add(id);
    const earlier = all.find((item) => item.id === id);
    const stop = earlier?.stop_effective_on ?? null;
    if (stop && (!latest || stop > latest)) latest = stop;
    id = earlier?.replaces_prescription_id ?? null;
  }
  return latest;
}
