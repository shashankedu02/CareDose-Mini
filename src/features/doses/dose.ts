import { databaseTrim } from "../../shared/lib/database-text";

// What the Today screen and the record sheet know about a dose. All of it comes
// from a row of `v_dose_board` (DATABASE_SCHEMA section 6). Nothing here sets a
// state: Overdue and Missed come from the clock in the database.

export type EffectiveState =
  "scheduled" | "due" | "overdue" | "missed" | "recorded" | "cancelled";

export type Outcome = "given" | "skipped" | "refused";

export interface BoardRow {
  dose_event_id: string;
  local_date: string;
  scheduled_at: string;
  opens_at: string;
  round_slot_id: string;
  slot_label: string;
  resident_id: string;
  display_name: string;
  room: string | null;
  allergy_note: string | null;
  prescription_id: string;
  prescription_status: "active" | "stopped";
  prescription_stop_effective_on: string | null;
  medicine_name: string;
  strength_text: string | null;
  instruction_note: string | null;
  planned_quantity: number;
  dose_unit: string;
  effective_state: EffectiveState;
  head_record_id: string | null;
  head_entry_type: "original" | "correction" | "void" | null;
  has_voided_record: boolean;
  outcome: Outcome | null;
  quantity_given: number | null;
  quantity_differs: boolean | null;
  recorded_by_name: string | null;
  recorded_at: string | null;
  recorded_after_missed: boolean | null;
  missed_marked_at: string | null;
}

export const BOARD_COLUMNS =
  "dose_event_id, local_date, scheduled_at, opens_at, round_slot_id, " +
  "slot_label, resident_id, display_name, room, allergy_note, prescription_id, " +
  "prescription_status, prescription_stop_effective_on, medicine_name, " +
  "strength_text, instruction_note, planned_quantity, dose_unit, " +
  "effective_state, head_record_id, head_entry_type, has_voided_record, " +
  "outcome, quantity_given, quantity_differs, recorded_by_name, recorded_at, " +
  "recorded_after_missed, missed_marked_at";

export const doseBoardKey = ["dose-board"] as const;

// ---------------------------------------------------------------------------
// What a row shows as its status.
// ---------------------------------------------------------------------------

export type Status =
  | "scheduled"
  | "due"
  | "overdue"
  | "missed"
  | "given"
  | "skipped"
  | "refused"
  | "recorded"
  | "cancelled";

/** The status in words: the outcome once recorded, otherwise the state by time. */
export function statusOf(row: BoardRow): Status {
  if (row.effective_state === "recorded") return row.outcome ?? "recorded";
  return row.effective_state;
}

/**
 * Whether a recorded dose was recorded after being Missed. A correction of a
 * late entry is not itself late, so the dose's Missed mark counts too (D-077).
 */
export const recordedAfterMissed = (row: BoardRow) =>
  row.effective_state === "recorded" &&
  (row.recorded_after_missed === true || row.missed_marked_at !== null);

/** Whether a record was removed and the dose is waiting for a supervisor. */
export const isVoided = (row: BoardRow) =>
  row.effective_state !== "recorded" &&
  row.effective_state !== "cancelled" &&
  row.head_entry_type === "void";

// ---------------------------------------------------------------------------
// The stopped notice (D-060, D-068 d).
// ---------------------------------------------------------------------------

export type Notice =
  { kind: "stopped"; date: string } | { kind: "will-stop"; date: string };

/**
 * Once the stop date has arrived, every dose of the prescription says it is
 * stopped. Before that, a small line says when it will stop.
 */
export function noticeOf(row: BoardRow, today: string): Notice | null {
  const date = row.prescription_stop_effective_on;
  if (row.prescription_status !== "stopped" || !date) return null;
  return date <= today
    ? { kind: "stopped", date }
    : { kind: "will-stop", date };
}

// ---------------------------------------------------------------------------
// Today: rounds, residents inside them, and "Earlier".
// ---------------------------------------------------------------------------

export interface ResidentDoses {
  residentId: string;
  name: string;
  room: string | null;
  rows: BoardRow[];
}

export interface Round {
  key: string;
  localDate: string;
  scheduledAt: string;
  label: string;
  residents: ResidentDoses[];
}

// Needing action first: Overdue, then Due, then Missed (a supervisor may still
// enter it), then not yet due, then done.
export const RANK_OF_STATE: Record<EffectiveState, number> = {
  overdue: 0,
  due: 1,
  missed: 2,
  scheduled: 3,
  recorded: 4,
  cancelled: 5,
};

const rankOf = (row: BoardRow) => RANK_OF_STATE[row.effective_state];

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function buildRounds(
  rows: BoardRow[],
  order: (a: Round, b: Round, rank: (round: Round) => number) => number,
): Round[] {
  const rounds = new Map<string, Round>();
  for (const row of rows) {
    const key = `${row.local_date}|${row.scheduled_at}|${row.slot_label}`;
    let round = rounds.get(key);
    if (!round) {
      round = {
        key,
        localDate: row.local_date,
        scheduledAt: row.scheduled_at,
        label: row.slot_label,
        residents: [],
      };
      rounds.set(key, round);
    }
    let resident = round.residents.find(
      (r) => r.residentId === row.resident_id,
    );
    if (!resident) {
      resident = {
        residentId: row.resident_id,
        name: row.display_name,
        room: row.room,
        rows: [],
      };
      round.residents.push(resident);
    }
    resident.rows.push(row);
  }

  const best = (rowsOf: BoardRow[]) => Math.min(...rowsOf.map(rankOf));
  const roundRank = (round: Round) =>
    Math.min(...round.residents.map((r) => best(r.rows)));

  const result = [...rounds.values()];
  for (const round of result) {
    for (const resident of round.residents) {
      resident.rows.sort(
        (a, b) =>
          rankOf(a) - rankOf(b) ||
          byText(a.medicine_name, b.medicine_name) ||
          byText(a.dose_event_id, b.dose_event_id),
      );
    }
    round.residents.sort(
      (a, b) =>
        best(a.rows) - best(b.rows) ||
        byText(a.name, b.name) ||
        byText(a.residentId, b.residentId),
    );
  }
  return result.sort((a, b) => order(a, b, roundRank));
}

export interface TodayLists {
  /** Unrecorded Overdue and Missed doses of an earlier date (last 24 hours). */
  earlier: Round[];
  /** Today's doses, and any other dose open for recording. */
  rounds: Round[];
}

/**
 * Splits the rows of `v_dose_board` for the Today screen (FR-22, AC-M07-1).
 * Overdue or Missed doses of another date go to "Earlier", oldest first; the
 * rest go to rounds, the round that needs action first.
 */
export function groupToday(rows: BoardRow[], today: string): TodayLists {
  // The view leaves cancelled doses out; one that got here is hidden too.
  rows = rows.filter((row) => row.effective_state !== "cancelled");
  const isEarlier = (row: BoardRow) =>
    row.local_date !== today &&
    (row.effective_state === "overdue" || row.effective_state === "missed");

  return {
    earlier: buildRounds(
      rows.filter(isEarlier),
      (a, b) => byText(a.scheduledAt, b.scheduledAt) || byText(a.key, b.key),
    ),
    rounds: buildRounds(
      rows.filter((row) => !isEarlier(row)),
      (a, b, rank) =>
        rank(a) - rank(b) ||
        byText(a.scheduledAt, b.scheduledAt) ||
        byText(a.key, b.key),
    ),
  };
}

// ---------------------------------------------------------------------------
// The record sheet's rules (API_DOCUMENTATION 1.2, DATABASE_SCHEMA 5.2).
// The database decides; this only says what to offer and what to ask for.
// ---------------------------------------------------------------------------

export type Role = "caregiver" | "supervisor";

export type Access =
  | { kind: "open"; lateEntry: boolean }
  | {
      kind: "closed";
      why: "not-open" | "missed" | "recorded" | "voided" | "cancelled";
    };

export function accessFor(row: BoardRow, role: Role): Access {
  if (row.effective_state === "recorded") {
    return { kind: "closed", why: "recorded" };
  }
  if (row.effective_state === "cancelled") {
    return { kind: "closed", why: "cancelled" };
  }
  if (row.effective_state === "scheduled") {
    return { kind: "closed", why: "not-open" };
  }
  // Entering it again is for a supervisor, with a function that comes in T-027.
  if (isVoided(row)) return { kind: "closed", why: "voided" };
  if (row.effective_state === "missed") {
    return role === "supervisor"
      ? { kind: "open", lateEntry: true }
      : { kind: "closed", why: "missed" };
  }
  return { kind: "open", lateEntry: false };
}

/** A quantity as the database can store it, with nothing rounded. */
export function storableQuantity(value: string): boolean {
  const typed = databaseTrim(value);
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(typed)) return false;
  return Number(typed) > 0 && Number(typed) <= 999;
}

export interface ReasonContext {
  outcome: Outcome;
  planned: number;
  /** The quantity as typed, for Given. */
  quantity: string;
  lateEntry: boolean;
  /** The database asked for a reason, so one is needed whatever the rules say. */
  forced: boolean;
}

/** Whether the quantity given is not the planned one. */
export const quantityDiffers = (quantity: string, planned: number) =>
  storableQuantity(quantity) && Number(databaseTrim(quantity)) !== planned;

export type WhyReason = "skipped" | "refused" | "quantity" | "late" | "asked";

/** Why a reason is needed, or `null` when none is (FR-15, FR-17, FR-19). */
export function reasonWhy(context: ReasonContext): WhyReason | null {
  if (context.outcome === "skipped") return "skipped";
  if (context.outcome === "refused") return "refused";
  if (context.lateEntry) return "late";
  if (quantityDiffers(context.quantity, context.planned)) return "quantity";
  return context.forced ? "asked" : null;
}
