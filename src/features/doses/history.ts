import type { BoardRow } from "./dose";

// One resident's history (SC-05, FR-24) is built from rows of `v_dose_board`.
// The views `v_dose_history` and `v_dose_record_chain` are not built yet, and
// nothing can add a correction until T-027, so each dose shows the record
// that stands now (D-073). Nothing here sets a state.

/** Doses of one resident whose local date is inside the range, newest first. */
export function historyRows(
  rows: BoardRow[],
  residentId: string,
  from: string,
  to: string,
): BoardRow[] {
  const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return rows
    .filter(
      (row) =>
        row.resident_id === residentId &&
        row.effective_state !== "cancelled" &&
        row.local_date >= from &&
        row.local_date <= to,
    )
    .sort(
      (a, b) =>
        byText(b.scheduled_at, a.scheduled_at) ||
        byText(a.medicine_name, b.medicine_name) ||
        byText(a.dose_event_id, b.dose_event_id),
    );
}

export interface HistoryDay {
  localDate: string;
  rows: BoardRow[];
}

/** Rows (already newest first) grouped under their date. */
export function groupByDate(rows: BoardRow[]): HistoryDay[] {
  const days: HistoryDay[] = [];
  for (const row of rows) {
    const last = days[days.length - 1];
    if (last && last.localDate === row.local_date) last.rows.push(row);
    else days.push({ localDate: row.local_date, rows: [row] });
  }
  return days;
}

/** Whether the record that stands now is a correction of an earlier one. */
export const isCorrected = (row: BoardRow) =>
  row.effective_state === "recorded" && row.head_entry_type === "correction";

/** Whether the dose was Missed at some time, whatever happened after. */
export const wasMissed = (row: BoardRow) =>
  row.effective_state === "missed" ||
  Boolean(row.recorded_after_missed) ||
  row.missed_marked_at !== null;
