import { describe, expect, test } from "vitest";
import { demoDose, DOSE_RESIDENT } from "../../test/fake-doses";
import type { BoardRow } from "./dose";
import { groupByDate, historyRows, isCorrected, wasMissed } from "./history";

const dose = (n: number, change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: `00000000-0000-4000-f000-0000000007${String(n).padStart(2, "0")}`,
    ...change,
  });

describe("historyRows", () => {
  const rows = [
    dose(1, { local_date: "2026-12-01", scheduled_at: "2026-12-01T02:30:00Z" }),
    dose(2, { local_date: "2026-12-02", scheduled_at: "2026-12-02T02:30:00Z" }),
    dose(3, { local_date: "2026-12-02", scheduled_at: "2026-12-02T14:30:00Z" }),
    dose(4, { local_date: "2026-11-20", scheduled_at: "2026-11-20T02:30:00Z" }),
    dose(5, {
      local_date: "2026-12-02",
      scheduled_at: "2026-12-02T03:30:00Z",
      resident_id: "00000000-0000-4000-c000-000000000002",
    }),
    dose(6, { local_date: "2026-12-02", effective_state: "cancelled" }),
  ];

  test("keeps one resident, inside the range, newest first", () => {
    const found = historyRows(rows, DOSE_RESIDENT, "2026-12-01", "2026-12-02");
    expect(found.map((row) => row.dose_event_id.slice(-2))).toEqual([
      "03",
      "02",
      "01",
    ]);
  });

  test("both ends of the range count", () => {
    const found = historyRows(rows, DOSE_RESIDENT, "2026-12-02", "2026-12-02");
    expect(found).toHaveLength(2);
  });

  test("an empty range gives nothing", () => {
    expect(
      historyRows(rows, DOSE_RESIDENT, "2026-12-03", "2026-12-04"),
    ).toEqual([]);
  });
});

describe("groupByDate", () => {
  test("puts doses under their date, in the order given", () => {
    const days = groupByDate([
      dose(1, { local_date: "2026-12-02" }),
      dose(2, { local_date: "2026-12-02" }),
      dose(3, { local_date: "2026-12-01" }),
    ]);
    expect(days.map((day) => [day.localDate, day.rows.length])).toEqual([
      ["2026-12-02", 2],
      ["2026-12-01", 1],
    ]);
  });
});

describe("markers", () => {
  test("a corrected record is marked, an original is not", () => {
    const recorded = { effective_state: "recorded" as const };
    expect(
      isCorrected(dose(1, { ...recorded, head_entry_type: "correction" })),
    ).toBe(true);
    expect(
      isCorrected(dose(2, { ...recorded, head_entry_type: "original" })),
    ).toBe(false);
  });

  test("was Missed: Missed now, recorded after Missed, or stamped Missed", () => {
    expect(wasMissed(dose(1, { effective_state: "missed" }))).toBe(true);
    expect(
      wasMissed(
        dose(2, { effective_state: "recorded", recorded_after_missed: true }),
      ),
    ).toBe(true);
    expect(
      wasMissed(
        dose(3, {
          effective_state: "recorded",
          missed_marked_at: "2026-12-02T05:00:00Z",
        }),
      ),
    ).toBe(true);
    expect(wasMissed(dose(4, { effective_state: "recorded" }))).toBe(false);
  });
});
