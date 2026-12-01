// Just enough of `v_dose_board` and `record_dose` for the screens. It is not the
// database: the real rules are tested by pgTAP. Every name, medicine and value
// is made up.
import type { BoardRow } from "../features/doses/dose";

export const DOSE_RESIDENT = "00000000-0000-4000-c000-000000000001";

export const demoDose = (
  change: Partial<BoardRow> & { dose_event_id: string },
): BoardRow => ({
  local_date: "2026-12-02",
  scheduled_at: "2026-12-02T02:30:00Z",
  opens_at: "2026-12-02T01:30:00Z",
  round_slot_id: "00000000-0000-4000-c000-000000000101",
  slot_label: "Morning (DEMO)",
  resident_id: DOSE_RESIDENT,
  display_name: "DEMO Resident Bala",
  room: "12",
  allergy_note: "DEMO note: peanuts",
  prescription_id: "00000000-0000-4000-d000-000000000101",
  prescription_status: "active",
  prescription_stop_effective_on: null,
  medicine_name: "DEMO Medicine A",
  strength_text: null,
  instruction_note: null,
  planned_quantity: 1,
  dose_unit: "tablet",
  effective_state: "due",
  head_record_id: null,
  head_entry_type: null,
  has_voided_record: false,
  outcome: null,
  quantity_given: null,
  quantity_differs: null,
  recorded_by_name: null,
  recorded_at: null,
  recorded_after_missed: null,
  missed_marked_at: null,
  ...change,
});

type Args = Record<string, unknown>;

/** The records made, by idempotency key: the key's record and its content. */
export type RecordStore = Map<string, { id: string; hash: string }>;

/** What `record_dose` did, for a test to read. */
export interface FakeRecordCall {
  args: Args;
  replayed: boolean;
}

/**
 * `record_dose`: records the dose, or says why not with the database's code. A
 * repeated key with the same content returns the first result; with other
 * content it is a conflict. It does not judge reasons or times.
 */
export function recordFakeDose(
  rows: BoardRow[],
  keys: RecordStore,
  args: Args,
  staffName: string,
): { ok: true; record_id: string; replayed: boolean } | { code: string } {
  const key = String(args.p_idempotency_key);
  const hash = JSON.stringify([
    args.p_dose_event_id,
    args.p_outcome,
    args.p_quantity_given,
    args.p_reason,
    args.p_reported_at,
  ]);
  const known = keys.get(key);
  if (known) {
    return known.hash === hash
      ? { ok: true, record_id: known.id, replayed: true }
      : { code: "IDEMPOTENCY_CONFLICT" };
  }

  const row = rows.find((item) => item.dose_event_id === args.p_dose_event_id);
  if (!row) return { code: "NOT_FOUND" };
  if (row.effective_state === "cancelled") return { code: "STALE_EVENT" };
  if (row.effective_state === "recorded") {
    return { code: "DOSE_ALREADY_RECORDED" };
  }

  const id = `00000000-0000-4000-e000-${String(keys.size + 1).padStart(12, "0")}`;
  const quantity =
    args.p_quantity_given === null ? null : Number(args.p_quantity_given);
  Object.assign(row, {
    effective_state: "recorded",
    outcome: args.p_outcome,
    quantity_given: quantity,
    quantity_differs: quantity !== null && quantity !== row.planned_quantity,
    recorded_by_name: staffName,
    recorded_at: "2026-12-02T03:00:00Z",
    recorded_after_missed: row.effective_state === "missed",
    head_record_id: id,
    head_entry_type: "original",
  });
  keys.set(key, { id, hash });
  return { ok: true, record_id: id, replayed: false };
}
