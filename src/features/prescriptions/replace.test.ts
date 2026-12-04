import { describe, expect, test } from "vitest";
import { demoPrescription } from "../../test/fake-prescriptions";
import type { Prescription } from "./prescription";
import {
  canReplace,
  earlierStopOf,
  groupOldDoses,
  willBeCancelled,
  type OldDose,
} from "./replace";
import { replaceProblem } from "./replace-problem";
import { en } from "../../shared/i18n/en";

const NOW = Date.parse("2026-12-04T03:00:00Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const dose = (change: Partial<OldDose> = {}): OldDose => ({
  dose_event_id: "e1",
  prescription_id: "rx",
  local_date: "2026-12-04",
  scheduled_at: at(60),
  slot_label: "Morning (DEMO)",
  planned_quantity: 1,
  dose_unit: "tablet",
  effective_state: "scheduled",
  head_record_id: null,
  has_voided_record: false,
  outcome: null,
  ...change,
});

describe("what a replacement does to an old dose (D-025)", () => {
  test("an unrecorded dose whose time is ahead is cancelled", () => {
    expect(willBeCancelled(dose(), NOW)).toBe(true);
    // Recording is open, but the time is still ahead.
    expect(
      willBeCancelled(
        dose({ effective_state: "due", scheduled_at: at(30) }),
        NOW,
      ),
    ).toBe(true);
  });

  test("a due dose whose time has passed stays, also at the exact time", () => {
    for (const minutes of [-10, 0]) {
      expect(
        willBeCancelled(
          dose({ effective_state: "due", scheduled_at: at(minutes) }),
          NOW,
        ),
      ).toBe(false);
    }
  });

  test("Overdue, Missed, recorded and voided doses stay", () => {
    for (const change of [
      { effective_state: "overdue" as const },
      { effective_state: "missed" as const },
      { effective_state: "recorded" as const, head_record_id: "r" },
      // Voided: never cancelled, whatever its time.
      { head_record_id: "v", has_voided_record: true },
    ]) {
      expect(willBeCancelled(dose(change), NOW)).toBe(false);
    }
  });

  test("only this prescription, from the first new date, and not cancelled ones", () => {
    const groups = groupOldDoses(
      [
        dose({ dose_event_id: "keep" }),
        dose({ dose_event_id: "before", local_date: "2026-12-03" }),
        dose({ dose_event_id: "other", prescription_id: "another" }),
        dose({ dose_event_id: "gone", effective_state: "cancelled" }),
        dose({
          dose_event_id: "late",
          effective_state: "overdue",
          scheduled_at: at(-45),
        }),
      ],
      "rx",
      "2026-12-04",
      NOW,
    );
    expect(groups.cancelled.map((item) => item.dose_event_id)).toEqual([
      "keep",
    ]);
    expect(groups.stays.map((item) => item.dose_event_id)).toEqual(["late"]);
  });
});

describe("which prescriptions can be replaced (D-049, D-054)", () => {
  const rx = (id: string, change: Partial<Prescription> = {}) =>
    ({
      ...demoPrescription({ id, resident_id: "r" }),
      ...change,
    }) as Prescription;
  const today = "2026-12-04";

  test("an active one, and one whose stop is still ahead", () => {
    expect(canReplace(rx("a"), [], today)).toBe(true);
    const ahead = rx("a", {
      status: "stopped",
      stop_effective_on: "2026-12-09",
    });
    expect(canReplace(ahead, [ahead], today)).toBe(true);
  });

  test("not once the stop date has arrived", () => {
    const stopped = rx("a", { status: "stopped", stop_effective_on: today });
    expect(canReplace(stopped, [stopped], today)).toBe(false);
  });

  test("not one that already has a replacement", () => {
    const old = rx("a", { status: "stopped", stop_effective_on: "2026-12-09" });
    const next = rx("b", { replaces_prescription_id: "a" });
    expect(canReplace(old, [old, next], today)).toBe(false);
  });

  test("the latest stop of the earlier ones in the chain", () => {
    const a = rx("a", { stop_effective_on: "2026-12-20" });
    const b = rx("b", {
      replaces_prescription_id: "a",
      stop_effective_on: "2026-12-10",
    });
    const c = rx("c", { replaces_prescription_id: "b" });
    expect(earlierStopOf(c, [a, b, c])).toBe("2026-12-20");
    expect(earlierStopOf(a, [a, b, c])).toBeNull();
  });
});

describe("why a replacement failed, in words (D-075)", () => {
  const words = en.prescriptions;

  test("no longer active: say so and ask the supervisor", () => {
    expect(replaceProblem({ message: "PRESCRIPTION_INACTIVE" })).toBe(
      words.replace.inactive,
    );
  });

  test("a refused field is named with our label; the database text is not shown", () => {
    const text = replaceProblem({
      message: "VALIDATION_FAILED",
      details: "p_start_date: internal words",
    });
    expect(text).toContain(words.startDate);
    expect(text).not.toContain("internal");
    expect(text).not.toContain("p_start_date");
  });

  test("an unnamed field or an odd name gives the general message", () => {
    for (const details of ["internal words", "constructor: x", undefined]) {
      expect(replaceProblem({ message: "VALIDATION_FAILED", details })).toBe(
        `${words.replace.refused} ${en.errors.VALIDATION_FAILED}`,
      );
    }
  });

  test("an unknown failure: the general message, and look before trying again", () => {
    expect(replaceProblem({ message: "SOMETHING raw" })).toBe(
      `${en.genericError} ${words.checkBeforeRetry}`,
    );
  });
});
