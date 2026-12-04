// Just enough of `prescriptions`, `round_slots` and their two functions for the
// screens. It is not the database: the real rules are tested by pgTAP. Every
// name, medicine and value is made up.
import type { ResidentRow } from "./fake-residents";

export interface SlotRow {
  id: string;
  label: string;
  slot_time: string;
  sort_order: number;
  active: boolean;
}

export interface PrescriptionRow {
  id: string;
  resident_id: string;
  medicine_name: string;
  strength_text: string | null;
  dose_quantity: number;
  dose_unit: string;
  instruction_note: string | null;
  doctor_name: string;
  prescribed_on: string;
  start_date: string;
  end_date: string | null;
  status: "active" | "stopped";
  stop_effective_on: string | null;
  stop_reason: string | null;
  awaiting_confirmation_since: string | null;
  replaces_prescription_id: string | null;
  prescription_slots: { round_slot_id: string }[];
}

export const MORNING = "00000000-0000-4000-c000-000000000101";
export const EVENING = "00000000-0000-4000-c000-000000000103";
export const OFF_SLOT = "00000000-0000-4000-c000-000000000104";

export const demoSlots = (): SlotRow[] => [
  {
    id: MORNING,
    label: "Morning (DEMO)",
    slot_time: "08:00:00",
    sort_order: 1,
    active: true,
  },
  {
    id: EVENING,
    label: "Evening (DEMO)",
    slot_time: "20:00:00",
    sort_order: 2,
    active: true,
  },
  {
    id: OFF_SLOT,
    label: "Old (DEMO)",
    slot_time: "11:00:00",
    sort_order: 3,
    active: false,
  },
];

export const demoPrescription = (
  change: Partial<PrescriptionRow> & { id: string; resident_id: string },
): PrescriptionRow => ({
  medicine_name: "DEMO Medicine A",
  strength_text: null,
  dose_quantity: 1,
  dose_unit: "tablet",
  instruction_note: null,
  doctor_name: "DEMO Doctor",
  prescribed_on: "2026-01-05",
  start_date: "2026-01-06",
  end_date: null,
  status: "active",
  stop_effective_on: null,
  stop_reason: null,
  awaiting_confirmation_since: null,
  replaces_prescription_id: null,
  prescription_slots: [{ round_slot_id: MORNING }],
  ...change,
});

/**
 * `GET /rest/v1/prescriptions`: one resident's, by medicine name, or the ones
 * waiting for confirmation of every active resident, each with its resident.
 */
export function selectPrescriptions(
  rows: PrescriptionRow[],
  query: URLSearchParams,
  residents: ResidentRow[] = [],
) {
  const sorted = [...rows].sort((a, b) =>
    a.medicine_name.localeCompare(b.medicine_name),
  );
  if (query.get("awaiting_confirmation_since") === "not.is.null") {
    return sorted.flatMap((row) => {
      const resident = residents.find((item) => item.id === row.resident_id);
      return row.awaiting_confirmation_since && resident?.active
        ? [
            {
              ...row,
              residents: {
                display_name: resident.display_name,
                active: resident.active,
              },
            },
          ]
        : [];
    });
  }
  const resident = query.get("resident_id")?.replace(/^eq\./, "");
  return sorted.filter((row) => row.resident_id === resident);
}

type Args = Record<string, unknown>;

const text = (value: unknown) => String(value ?? "");
const optional = (value: unknown) =>
  text(value).replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "") || null;

/** The ids already made, by idempotency key. */
export type KeyStore = Map<string, string>;

/** `create_prescription`; returns the id. A repeated key adds nothing. */
export function createFakePrescription(
  rows: PrescriptionRow[],
  keys: KeyStore,
  args: Args,
): string {
  const key = text(args.p_idempotency_key);
  const known = keys.get(key);
  if (known) return known;
  const id = `00000000-0000-4000-d000-${String(rows.length + 1).padStart(12, "0")}`;
  rows.push(
    demoPrescription({
      id,
      resident_id: text(args.p_resident_id),
      medicine_name: text(optional(args.p_medicine_name)),
      strength_text: optional(args.p_strength_text),
      dose_quantity: Number(args.p_dose_quantity),
      dose_unit: text(args.p_dose_unit),
      instruction_note: optional(args.p_instruction_note),
      doctor_name: text(optional(args.p_doctor_name)),
      prescribed_on: text(args.p_prescribed_on),
      start_date: text(args.p_start_date),
      end_date: args.p_end_date === null ? null : text(args.p_end_date),
      prescription_slots: (args.p_slot_ids as string[]).map((slot) => ({
        round_slot_id: slot,
      })),
    }),
  );
  if (args.p_replaces_id) {
    const old = rows.find((item) => item.id === args.p_replaces_id)!;
    Object.assign(old, {
      status: "stopped",
      stop_effective_on: text(args.p_start_date),
      stop_reason: "Replaced by a new prescription",
    });
    rows.at(-1)!.replaces_prescription_id = old.id;
  }
  keys.set(key, id);
  return id;
}

/** `stop_prescription`; returns the id. */
export function stopFakePrescription(
  rows: PrescriptionRow[],
  args: Args,
): string {
  const row = rows.find((item) => item.id === args.p_prescription_id)!;
  Object.assign(row, {
    status: "stopped",
    stop_effective_on: text(args.p_effective_on),
    stop_reason: optional(args.p_reason),
  });
  return row.id;
}

/** What `update_resident` does to prescriptions when it deactivates (D-065). */
export function holdFakePrescriptions(
  rows: PrescriptionRow[],
  residentId: unknown,
) {
  for (const row of rows) {
    if (row.resident_id === residentId && row.status === "active") {
      row.awaiting_confirmation_since ??= "2026-01-10T00:00:00Z";
    }
  }
}

/** `confirm_prescription`; returns the id. */
export function confirmFakePrescription(
  rows: PrescriptionRow[],
  args: Args,
): string {
  const row = rows.find((item) => item.id === args.p_prescription_id)!;
  row.awaiting_confirmation_since = null;
  return row.id;
}
