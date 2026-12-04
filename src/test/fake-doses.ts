// Just enough of `v_dose_board` and `record_dose` for the screens. It is not the
// database: the real rules are tested by pgTAP. Every name, medicine and value
// is made up.
import type { ChainRow } from "../features/doses/chain";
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

/** One entry of `v_dose_record_chain`. */
export const demoEntry = (
  change: Partial<ChainRow> & { record_id: string; dose_event_id: string },
): ChainRow => ({
  sequence_no: 1,
  entry_type: "original",
  outcome: "given",
  quantity_given: 1,
  reason: null,
  reported_at: "2026-12-02T02:35:00Z",
  recorded_at: "2026-12-02T02:36:00Z",
  recorded_by_name: "DEMO Caregiver",
  recorded_after_missed: false,
  ...change,
});

/**
 * `correct_dose_record` or, with no `p_outcome`, `void_dose_record`: adds an
 * entry to the chain, once for each key, if the expected record still stands.
 * It does not judge reasons or times.
 */
export function changeFakeRecord(
  rows: BoardRow[],
  chain: ChainRow[],
  keys: RecordStore,
  args: Args,
  staffName: string,
): { ok: true; record_id: string; replayed: boolean } | { code: string } {
  const key = String(args.p_idempotency_key);
  const hash = JSON.stringify({ ...args, p_idempotency_key: undefined });
  const known = keys.get(key);
  if (known) {
    return known.hash === hash
      ? { ok: true, record_id: known.id, replayed: true }
      : { code: "IDEMPOTENCY_CONFLICT" };
  }
  const row = rows.find((item) => item.dose_event_id === args.p_dose_event_id);
  if (!row) return { code: "NOT_FOUND" };
  if (row.head_record_id !== args.p_expected_head_id) {
    return { code: "STALE_RECORD" };
  }

  const removal = !("p_outcome" in args);
  const id = `00000000-0000-4000-e000-${String(900 + keys.size).padStart(12, "0")}`;
  const outcome = removal ? null : (args.p_outcome as ChainRow["outcome"]);
  const quantity =
    removal || args.p_quantity_given === null
      ? null
      : Number(args.p_quantity_given);
  chain.push(
    demoEntry({
      record_id: id,
      dose_event_id: row.dose_event_id,
      sequence_no:
        chain.filter((item) => item.dose_event_id === row.dose_event_id)
          .length + 1,
      entry_type: removal ? "void" : "correction",
      outcome,
      quantity_given: quantity,
      reason: String(args.p_reason),
      reported_at: removal ? null : String(args.p_reported_at),
      recorded_by_name: staffName,
    }),
  );
  Object.assign(row, {
    effective_state: removal ? "overdue" : "recorded",
    head_record_id: id,
    head_entry_type: removal ? "void" : "correction",
    has_voided_record: row.has_voided_record || removal,
    outcome,
    quantity_given: quantity,
    quantity_differs: quantity !== null && quantity !== row.planned_quantity,
    recorded_by_name: removal ? null : staffName,
    recorded_at: removal ? null : "2026-12-02T04:00:00Z",
    recorded_after_missed: removal ? null : false,
  });
  keys.set(key, { id, hash });
  return { ok: true, record_id: id, replayed: false };
}
