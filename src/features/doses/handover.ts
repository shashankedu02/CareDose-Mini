import { RANK_OF_STATE, recordedAfterMissed, type BoardRow } from "./dose";

// The Handover list (SC-07, FR-23) is built from rows of `v_dose_board`. The
// database view `v_handover` of DATABASE_SCHEMA section 6 is not built yet, so
// the screen asks `v_dose_board` for the same rows (D-072). Nothing here sets a
// state: Overdue and Missed come from the clock in the database.

const HOUR = 60 * 60 * 1000;

export type HandoverKind = "needs" | "afterMissed" | "differs";

/** Whether the dose is in the last 24 hours and its recording has opened. */
export function inWindow(row: BoardRow, nowMs: number): boolean {
  return (
    Date.parse(row.opens_at) <= nowMs &&
    Date.parse(row.scheduled_at) >= nowMs - 24 * HOUR
  );
}

/**
 * Which part of the list a dose belongs to, or `null` when it is not listed.
 * FR-23: due, Overdue and Missed doses with no valid record, and doses
 * recorded after being Missed. A dose recorded with a different quantity is
 * listed too, at the owner's request (D-072).
 */
export function handoverKind(
  row: BoardRow,
  nowMs: number,
): HandoverKind | null {
  if (!inWindow(row, nowMs)) return null;
  const state = row.effective_state;
  if (state === "due" || state === "overdue" || state === "missed") {
    return "needs";
  }
  if (state === "recorded") {
    if (recordedAfterMissed(row)) return "afterMissed";
    if (row.quantity_differs) return "differs";
  }
  return null;
}

export interface HandoverLists {
  needs: BoardRow[];
  afterMissed: BoardRow[];
  differs: BoardRow[];
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The oldest dose first within a part, so the longest wait is at the top. */
const oldestFirst = (a: BoardRow, b: BoardRow) =>
  byText(a.scheduled_at, b.scheduled_at) ||
  byText(a.display_name, b.display_name) ||
  byText(a.medicine_name, b.medicine_name) ||
  byText(a.dose_event_id, b.dose_event_id);

export function groupHandover(rows: BoardRow[], nowMs: number): HandoverLists {
  const lists: HandoverLists = { needs: [], afterMissed: [], differs: [] };
  for (const row of rows) {
    const kind = handoverKind(row, nowMs);
    if (kind) lists[kind].push(row);
  }
  // Overdue first, then Due, then Missed; the same order as Today.
  lists.needs.sort(
    (a, b) =>
      RANK_OF_STATE[a.effective_state] - RANK_OF_STATE[b.effective_state] ||
      oldestFirst(a, b),
  );
  lists.afterMissed.sort(oldestFirst);
  lists.differs.sort(oldestFirst);
  return lists;
}
