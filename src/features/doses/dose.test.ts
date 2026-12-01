import { describe, expect, test } from "vitest";
import { demoDose } from "../../test/fake-doses";
import {
  accessFor,
  groupToday,
  isVoided,
  noticeOf,
  quantityDiffers,
  reasonWhy,
  statusOf,
  storableQuantity,
  type BoardRow,
  type EffectiveState,
} from "./dose";
import { momentToMs, sheetSchema, type SheetContext } from "./sheet-schema";

const TODAY = "2026-12-02";
const id = (n: number) => `00000000-0000-4000-f000-00000000000${n}`;
const row = (n: number, change: Partial<BoardRow> = {}) =>
  demoDose({ dose_event_id: id(n), ...change });

describe("the status a row shows", () => {
  test.each<[EffectiveState, string]>([
    ["scheduled", "scheduled"],
    ["due", "due"],
    ["overdue", "overdue"],
    ["missed", "missed"],
    ["cancelled", "cancelled"],
  ])("%s by time shows %s", (state, status) => {
    expect(statusOf(row(1, { effective_state: state }))).toBe(status);
  });

  test.each(["given", "skipped", "refused"] as const)(
    "a recorded dose shows its outcome, %s",
    (outcome) => {
      expect(statusOf(row(1, { effective_state: "recorded", outcome }))).toBe(
        outcome,
      );
    },
  );

  test("a voided dose shows the state by time, not a record", () => {
    const voided = row(1, {
      effective_state: "overdue",
      head_entry_type: "void",
      has_voided_record: true,
    });
    expect(statusOf(voided)).toBe("overdue");
    expect(isVoided(voided)).toBe(true);
    expect(isVoided(row(2, { effective_state: "overdue" }))).toBe(false);
  });
});

describe("the stopped notice", () => {
  const stopped = (date: string | null, status = "stopped" as const) =>
    row(1, {
      prescription_status: status,
      prescription_stop_effective_on: date,
    });

  test("none for an active prescription", () => {
    expect(noticeOf(row(1), TODAY)).toBeNull();
  });

  test("once the stop date has arrived, today or earlier, it says stopped", () => {
    expect(noticeOf(stopped(TODAY), TODAY)).toEqual({
      kind: "stopped",
      date: TODAY,
    });
    expect(noticeOf(stopped("2026-12-01"), TODAY)).toEqual({
      kind: "stopped",
      date: "2026-12-01",
    });
  });

  test("before the stop date it says when it will stop", () => {
    expect(noticeOf(stopped("2026-12-03"), TODAY)).toEqual({
      kind: "will-stop",
      date: "2026-12-03",
    });
  });
});

describe("Today", () => {
  const at = (hours: number, minutes = 0, date = TODAY) =>
    `${date}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00Z`;

  test("rounds by time, the one needing action first, residents inside", () => {
    const lists = groupToday(
      [
        row(1, {
          slot_label: "Evening",
          scheduled_at: at(14, 30),
          effective_state: "scheduled",
        }),
        row(2, {
          slot_label: "Morning",
          scheduled_at: at(2, 30),
          effective_state: "recorded",
          outcome: "given",
        }),
        row(3, {
          slot_label: "Noon",
          scheduled_at: at(7, 30),
          effective_state: "due",
          display_name: "DEMO Zed",
          resident_id: "z",
        }),
        row(4, {
          slot_label: "Noon",
          scheduled_at: at(7, 30),
          effective_state: "overdue",
          display_name: "DEMO Asha",
          resident_id: "a",
        }),
        row(5, {
          slot_label: "Noon",
          scheduled_at: at(7, 30),
          effective_state: "scheduled",
          display_name: "DEMO Asha",
          resident_id: "a",
          medicine_name: "DEMO B",
        }),
      ],
      TODAY,
    );

    expect(lists.earlier).toEqual([]);
    expect(lists.rounds.map((round) => round.label)).toEqual([
      "Noon", // has an Overdue dose
      "Evening", // not yet due
      "Morning", // all done
    ]);
    const noon = lists.rounds[0]!;
    expect(noon.residents.map((resident) => resident.name)).toEqual([
      "DEMO Asha", // Overdue first, although Zed is due
      "DEMO Zed",
    ]);
    expect(noon.residents[0]!.rows.map((r) => r.effective_state)).toEqual([
      "overdue",
      "scheduled",
    ]);
  });

  test("Overdue and Missed doses of an earlier date go to Earlier, oldest first", () => {
    const lists = groupToday(
      [
        row(1, {
          local_date: "2026-12-01",
          scheduled_at: at(14, 30, "2026-12-01"),
          slot_label: "Evening",
          effective_state: "missed",
        }),
        row(2, {
          local_date: "2026-12-01",
          scheduled_at: at(16, 0, "2026-12-01"),
          slot_label: "Night",
          effective_state: "overdue",
        }),
        row(3, { effective_state: "overdue" }),
      ],
      TODAY,
    );

    expect(lists.earlier.map((round) => round.label)).toEqual([
      "Evening",
      "Night",
    ]);
    // Today's own Overdue dose stays in today's rounds.
    expect(lists.rounds.map((round) => round.localDate)).toEqual([TODAY]);
  });

  test("a dose of another date that is open for recording stays in the rounds", () => {
    const lists = groupToday(
      [
        row(1, {
          local_date: "2026-12-01",
          scheduled_at: at(18, 25, "2026-12-01"),
          effective_state: "due",
        }),
        row(2, {
          local_date: "2026-12-03",
          scheduled_at: at(18, 35),
          effective_state: "due",
        }),
      ],
      TODAY,
    );

    expect(lists.earlier).toEqual([]);
    expect(lists.rounds.map((round) => round.localDate)).toEqual([
      "2026-12-01",
      "2026-12-03",
    ]);
  });

  test("a cancelled dose is hidden", () => {
    const lists = groupToday([row(1, { effective_state: "cancelled" })], TODAY);
    expect(lists).toEqual({ earlier: [], rounds: [] });
  });

  test("nothing in, nothing out", () => {
    expect(groupToday([], TODAY)).toEqual({ earlier: [], rounds: [] });
  });
});

describe("who may record, by what the dose is", () => {
  const access = (state: EffectiveState, role: "caregiver" | "supervisor") =>
    accessFor(row(1, { effective_state: state }), role);

  test.each(["caregiver", "supervisor"] as const)(
    "%s: due and overdue",
    (role) => {
      expect(access("due", role)).toEqual({ kind: "open", lateEntry: false });
      expect(access("overdue", role)).toEqual({
        kind: "open",
        lateEntry: false,
      });
    },
  );

  test.each(["caregiver", "supervisor"] as const)(
    "%s: not yet due, recorded, cancelled",
    (role) => {
      expect(access("scheduled", role)).toEqual({
        kind: "closed",
        why: "not-open",
      });
      expect(access("recorded", role)).toEqual({
        kind: "closed",
        why: "recorded",
      });
      expect(access("cancelled", role)).toEqual({
        kind: "closed",
        why: "cancelled",
      });
    },
  );

  test("Missed: a caregiver is refused, a supervisor makes a late entry", () => {
    expect(access("missed", "caregiver")).toEqual({
      kind: "closed",
      why: "missed",
    });
    expect(access("missed", "supervisor")).toEqual({
      kind: "open",
      lateEntry: true,
    });
  });

  test("a voided dose is closed for both, whatever the time says", () => {
    for (const role of ["caregiver", "supervisor"] as const) {
      for (const state of ["due", "overdue", "missed"] as const) {
        expect(
          accessFor(
            row(1, { effective_state: state, head_entry_type: "void" }),
            role,
          ),
        ).toEqual({ kind: "closed", why: "voided" });
      }
    }
  });

  test("a stopped prescription's kept dose can still be recorded (D-060)", () => {
    const kept = row(1, {
      effective_state: "due",
      prescription_status: "stopped",
      prescription_stop_effective_on: TODAY,
    });
    expect(accessFor(kept, "caregiver")).toEqual({
      kind: "open",
      lateEntry: false,
    });
  });
});

describe("when a reason is needed", () => {
  const base = {
    outcome: "given" as const,
    planned: 1,
    quantity: "1",
    lateEntry: false,
    forced: false,
  };

  test("not for Given with the planned quantity, in time", () => {
    expect(reasonWhy(base)).toBeNull();
    expect(reasonWhy({ ...base, quantity: "1.00" })).toBeNull();
  });

  test("always for Skipped and Refused", () => {
    expect(reasonWhy({ ...base, outcome: "skipped" })).toBe("skipped");
    expect(reasonWhy({ ...base, outcome: "refused" })).toBe("refused");
  });

  test("for a different quantity", () => {
    expect(reasonWhy({ ...base, quantity: "0.5" })).toBe("quantity");
    expect(reasonWhy({ ...base, quantity: "2" })).toBe("quantity");
  });

  test("for a late entry, and when the database asked", () => {
    expect(reasonWhy({ ...base, lateEntry: true })).toBe("late");
    expect(reasonWhy({ ...base, forced: true })).toBe("asked");
  });

  test("a quantity nobody could store is not called different", () => {
    expect(quantityDiffers("0.333", 1)).toBe(false);
    expect(storableQuantity("0.333")).toBe(false);
    expect(storableQuantity("1000")).toBe(false);
    expect(storableQuantity("0")).toBe(false);
    expect(storableQuantity(" 2.5 ")).toBe(true);
  });
});

describe("the sheet's form rules", () => {
  const NOW = Date.parse("2026-12-02T03:00:00Z");
  const context = (change: Partial<SheetContext> = {}): SheetContext => ({
    outcome: "given",
    planned: 1,
    asksQuantity: false,
    lateEntry: false,
    forced: false,
    opensAtMs: Date.parse("2026-12-02T01:30:00Z"),
    nowMs: () => NOW,
    ...change,
  });
  const values = (change: Record<string, string> = {}) => ({
    quantity: "1",
    reason: "",
    happenedAt: "",
    ...change,
  });
  const problems = (ctx: SheetContext, input: Record<string, string>) => {
    const result = sheetSchema(ctx).safeParse(values(input));
    return result.success
      ? {}
      : Object.fromEntries(
          result.error.issues.map((issue) => [
            String(issue.path[0]),
            issue.message,
          ]),
        );
  };

  test("Given with the planned quantity needs nothing", () => {
    expect(problems(context(), {})).toEqual({});
  });

  test("Skipped and Refused need a reason of 3 to 500 characters", () => {
    for (const outcome of ["skipped", "refused"] as const) {
      const ctx = context({ outcome });
      expect(problems(ctx, {}).reason).toBeDefined();
      expect(problems(ctx, { reason: "  " }).reason).toBeDefined();
      expect(problems(ctx, { reason: "ab" }).reason).toBeDefined();
      expect(problems(ctx, { reason: "abc" })).toEqual({});
      expect(problems(ctx, { reason: "x".repeat(500) })).toEqual({});
      expect(problems(ctx, { reason: "x".repeat(501) }).reason).toBeDefined();
    }
  });

  test("a different quantity needs a reason; the same one does not", () => {
    const ctx = context({ asksQuantity: true });
    expect(problems(ctx, { quantity: "1" })).toEqual({});
    expect(problems(ctx, { quantity: "0.5" }).reason).toBeDefined();
    expect(problems(ctx, { quantity: "0.5", reason: "DEMO half" })).toEqual({});
  });

  test("a quantity that cannot be stored is refused, not rounded", () => {
    const ctx = context({ asksQuantity: true });
    for (const quantity of ["", "0", "-1", "1000", "0.333", "abc"]) {
      expect(
        problems(ctx, { quantity, reason: "DEMO reason" }).quantity,
      ).toBeDefined();
    }
  });

  test("a late entry needs a reason and a real time in range", () => {
    const ctx = context({ lateEntry: true });
    expect(problems(ctx, {})).toMatchObject({
      reason: expect.any(String),
      happenedAt: expect.any(String),
    });
    const fine = { reason: "DEMO late", happenedAt: "2026-12-02T08:00" };
    expect(problems(ctx, fine)).toEqual({});
    // 03:00 UTC is 8:30 AM in India.
    expect(
      problems(ctx, { ...fine, happenedAt: "2026-12-02T08:31" }).happenedAt,
    ).toBeDefined();
    // Opened at 01:30 UTC, which is 7:00 AM in India.
    expect(
      problems(ctx, { ...fine, happenedAt: "2026-12-02T06:59" }).happenedAt,
    ).toBeDefined();
    expect(problems(ctx, { ...fine, happenedAt: "2026-12-02T07:00" })).toEqual(
      {},
    );
  });

  test("a time typed in India is read as India", () => {
    expect(momentToMs("2026-12-02T08:30")).toBe(NOW);
    expect(momentToMs("")).toBeNull();
    expect(momentToMs("2026-12-02")).toBeNull();
  });
});
