import { describe, expect, test } from "vitest";
import { en } from "../../shared/i18n/en";
import { demoDose, demoEntry } from "../../test/fake-doses";
import {
  chainOf,
  correctionProblem,
  entrySchema,
  hasChain,
  removalSchema,
} from "./chain";
import { recordedAfterMissed } from "./dose";
import { handoverKind } from "./handover";

const NOW = Date.parse("2026-12-04T06:00:00Z");
const schema = entrySchema({
  opensAtMs: Date.parse("2026-12-04T01:30:00Z"),
  nowMs: () => NOW,
});
const good = {
  outcome: "given",
  quantity: "1",
  // India time: 08:00 is 02:30 UTC.
  happenedAt: "2026-12-04T08:00",
  reason: "DEMO wrong quantity",
};
const messages = (values: Record<string, string>) =>
  schema
    .safeParse({ ...good, ...values })
    .error?.issues.map((i) => i.message) ?? [];

describe("the correction form", () => {
  test("a complete entry is accepted", () => {
    expect(messages({})).toEqual([]);
    expect(messages({ outcome: "skipped", quantity: "" })).toEqual([]);
  });

  test("nothing chosen asks for everything at once", () => {
    expect(
      messages({ outcome: "", quantity: "", happenedAt: "", reason: "" }),
    ).toEqual([
      en.doses.correction.invalid.outcome,
      en.doses.sheet.invalid.happenedMissing,
      en.doses.sheet.invalid.reasonMissing,
    ]);
  });

  test("a reason is always needed, also for Given as planned", () => {
    expect(messages({ reason: "  " })).toEqual([
      en.doses.sheet.invalid.reasonMissing,
    ]);
    expect(messages({ reason: "ab" })).toEqual([
      en.doses.sheet.invalid.reasonLength,
    ]);
  });

  test("Given needs a quantity that can be stored without rounding", () => {
    for (const quantity of ["", "0", "1.234", "1000"]) {
      expect(messages({ quantity })).toEqual([en.doses.sheet.invalid.quantity]);
    }
  });

  test("the time is neither ahead nor before recording opened", () => {
    expect(messages({ happenedAt: "2026-12-04T23:00" })).toEqual([
      en.doses.sheet.invalid.happenedFuture,
    ]);
    expect(messages({ happenedAt: "2026-12-04T06:00" })).toEqual([
      en.doses.sheet.invalid.happenedBefore,
    ]);
  });

  test("a removal needs a reason", () => {
    expect(removalSchema.safeParse({ reason: " " }).success).toBe(false);
    expect(removalSchema.safeParse({ reason: "DEMO mistake" }).success).toBe(
      true,
    );
  });
});

describe("the chain", () => {
  test("one dose's entries, the first one first", () => {
    const rows = [
      demoEntry({ record_id: "b", dose_event_id: "x", sequence_no: 2 }),
      demoEntry({ record_id: "z", dose_event_id: "y" }),
      demoEntry({ record_id: "a", dose_event_id: "x", sequence_no: 1 }),
    ];
    expect(chainOf(rows, "x").map((row) => row.record_id)).toEqual(["a", "b"]);
  });

  test("only a corrected or removed record has more to show", () => {
    const dose = (change: object) =>
      demoDose({ dose_event_id: "x", ...change });
    expect(hasChain(dose({ head_entry_type: "original" }))).toBe(false);
    expect(hasChain(dose({ head_entry_type: null }))).toBe(false);
    expect(hasChain(dose({ head_entry_type: "correction" }))).toBe(true);
    expect(hasChain(dose({ head_entry_type: "void" }))).toBe(true);
  });

  test("a corrected late entry still counts as recorded after Missed (D-077)", () => {
    const row = demoDose({
      dose_event_id: "x",
      effective_state: "recorded",
      outcome: "given",
      head_entry_type: "correction",
      recorded_after_missed: false,
      missed_marked_at: "2026-12-04T04:30:00Z",
      scheduled_at: "2026-12-04T02:30:00Z",
      opens_at: "2026-12-04T01:30:00Z",
    });
    expect(recordedAfterMissed(row)).toBe(true);
    expect(handoverKind(row, NOW)).toBe("afterMissed");
  });
});

describe("why a change failed", () => {
  const words = en.doses.correction.problem;

  test("a changed record: nothing was saved", () => {
    expect(correctionProblem({ message: "STALE_RECORD" })).toBe(words.stale);
  });

  test("anything unknown: it may or may not be saved, and no raw text", () => {
    expect(correctionProblem({ message: "internal words" })).toBe(words.unsure);
    expect(correctionProblem(new TypeError("offline"))).toBe(words.unsure);
  });
});
