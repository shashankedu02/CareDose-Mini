import { describe, expect, test } from "vitest";
import { demoDose } from "../../test/fake-doses";
import { groupHandover, handoverKind } from "./handover";
import type { BoardRow } from "./dose";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const HOUR = 3_600_000;
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();

const dose = (n: number, change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: `00000000-0000-4000-f000-0000000004${String(n).padStart(2, "0")}`,
    scheduled_at: at(-1),
    opens_at: at(-2),
    ...change,
  });

describe("which doses are on the handover list", () => {
  test("due, Overdue and Missed doses with no record are listed", () => {
    for (const state of ["due", "overdue", "missed"] as const) {
      expect(handoverKind(dose(1, { effective_state: state }), NOW)).toBe(
        "needs",
      );
    }
  });

  test("a due dose before its scheduled time is listed once recording is open", () => {
    const early = dose(1, {
      effective_state: "due",
      scheduled_at: at(0.5),
      opens_at: at(-0.5),
    });
    expect(handoverKind(early, NOW)).toBe("needs");
  });

  test("a dose whose recording has not opened is not listed", () => {
    const notOpen = dose(1, {
      effective_state: "scheduled",
      scheduled_at: at(2),
      opens_at: at(1),
    });
    expect(handoverKind(notOpen, NOW)).toBeNull();
    // Whatever the state says, the window decides first.
    expect(
      handoverKind({ ...notOpen, effective_state: "due" }, NOW),
    ).toBeNull();
  });

  test("the window is the last 24 hours, to the second", () => {
    const edge = (hours: number) =>
      dose(1, {
        effective_state: "missed",
        scheduled_at: at(hours),
        opens_at: at(hours - 1),
      });
    expect(handoverKind(edge(-24), NOW)).toBe("needs");
    expect(handoverKind(edge(-24 - 1 / 3600), NOW)).toBeNull();
  });

  test("a dose recorded after it was Missed is listed", () => {
    const row = dose(1, {
      effective_state: "recorded",
      outcome: "given",
      recorded_after_missed: true,
    });
    expect(handoverKind(row, NOW)).toBe("afterMissed");
  });

  test("a dose recorded with a different quantity is listed (D-072)", () => {
    const row = dose(1, {
      effective_state: "recorded",
      outcome: "given",
      quantity_differs: true,
    });
    expect(handoverKind(row, NOW)).toBe("differs");
  });

  test("a dose recorded the usual way, and a cancelled one, are not listed", () => {
    expect(
      handoverKind(
        dose(1, {
          effective_state: "recorded",
          outcome: "given",
          recorded_after_missed: false,
          quantity_differs: false,
        }),
        NOW,
      ),
    ).toBeNull();
    expect(
      handoverKind(dose(2, { effective_state: "cancelled" }), NOW),
    ).toBeNull();
  });

  test("a dose whose record was removed is listed as not recorded", () => {
    const row = dose(1, {
      effective_state: "overdue",
      head_entry_type: "void",
      has_voided_record: true,
    });
    expect(handoverKind(row, NOW)).toBe("needs");
  });

  test("a dose after Missed and with a different quantity is listed once", () => {
    const row = dose(1, {
      effective_state: "recorded",
      outcome: "given",
      recorded_after_missed: true,
      quantity_differs: true,
    });
    const lists = groupHandover([row], NOW);
    expect(lists.afterMissed).toHaveLength(1);
    expect(lists.differs).toHaveLength(0);
  });
});

describe("the order of the handover list", () => {
  test("Overdue, then Due, then Missed; the oldest first inside each", () => {
    const lists = groupHandover(
      [
        dose(1, {
          effective_state: "missed",
          scheduled_at: at(-5),
          opens_at: at(-6),
        }),
        dose(2, { effective_state: "due", scheduled_at: at(-0.2) }),
        dose(3, { effective_state: "overdue", scheduled_at: at(-1) }),
        dose(4, { effective_state: "overdue", scheduled_at: at(-2) }),
      ],
      NOW,
    );
    expect(lists.needs.map((row) => row.effective_state)).toEqual([
      "overdue",
      "overdue",
      "due",
      "missed",
    ]);
    expect(lists.needs[0]?.scheduled_at).toBe(at(-2));
  });
});
