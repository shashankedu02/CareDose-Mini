import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { en } from "../../shared/i18n/en";
import {
  prescriptionSchema,
  stopSchema,
  type PrescriptionValues,
} from "./schemas";

// The form's rules must match the database's (API_DOCUMENTATION 3.1, D-048,
// D-054, D-055). TC-P-02, form part. The values are made up.

const text = en.prescriptions.invalid;

// 12:30 AM on 1 Dec in India, still 30 Nov in UTC.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-30T19:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const valid: PrescriptionValues = {
  medicineName: "DEMO Medicine",
  strengthText: "",
  quantity: "1",
  unit: "tablet",
  instructionNote: "",
  doctorName: "DEMO Doctor",
  prescribedOn: "2026-12-01",
  startDate: "2026-12-01",
  endDate: "",
  slotIds: ["a"],
};

const problems = (change: Partial<PrescriptionValues>) =>
  (
    prescriptionSchema.safeParse({ ...valid, ...change }).error?.issues ?? []
  ).map((issue) => `${issue.path.join(".")}: ${issue.message}`);

describe("adding", () => {
  test("a complete entry is accepted as typed", () => {
    const typed = {
      ...valid,
      medicineName: "  DEMO Medicine ",
      quantity: "0.5",
    };

    expect(prescriptionSchema.parse(typed)).toEqual(typed);
  });

  test.each(["1", "0.01", "0.5", "2.50", "999", "999.00", " 1 "])(
    "quantity %s is accepted",
    (quantity) => expect(problems({ quantity })).toEqual([]),
  );

  test.each([
    "",
    "0",
    "0.00",
    "-1",
    "999.01",
    "1000",
    "0.333",
    "1.000",
    "1.0000000000000001",
    ".5",
    "1,5",
    "1e2",
    "one",
  ])("quantity %j is refused, never rounded", (quantity) => {
    expect(problems({ quantity })).toEqual([`quantity: ${text.quantity}`]);
  });

  test.each([
    [{ medicineName: " a " }, `medicineName: ${text.medicine}`],
    [{ medicineName: "a".repeat(101) }, `medicineName: ${text.medicine}`],
    [{ doctorName: "a" }, `doctorName: ${text.doctor}`],
    [{ strengthText: "a".repeat(101) }, `strengthText: ${text.strength}`],
    [
      { instructionNote: "a".repeat(501) },
      `instructionNote: ${text.noteLength}`,
    ],
    [{ unit: "" }, `unit: ${text.unit}`],
    [{ unit: "other" }, `instructionNote: ${text.noteRequired}`],
    [
      { unit: "other", instructionNote: " \n " },
      `instructionNote: ${text.noteRequired}`,
    ],
    [{ prescribedOn: "" }, `prescribedOn: ${text.notedMissing}`],
    [{ prescribedOn: "2026-12-02" }, `prescribedOn: ${text.notedFuture}`],
    [{ startDate: "" }, `startDate: ${text.startMissing}`],
    [
      { startDate: "2026-12-05", endDate: "2026-12-04" },
      `endDate: ${text.endBeforeStart}`,
    ],
    [
      { startDate: "2026-11-01", endDate: "2026-11-30" },
      `endDate: ${text.endBeforeToday}`,
    ],
    [{ slotIds: [] }, `slotIds: ${text.times}`],
  ])("%j is refused", (change, message) => {
    expect(problems(change)).toEqual([message]);
  });

  test("the date in India decides, not the date in UTC", () => {
    expect(problems({ prescribedOn: "2026-12-01" })).toEqual([]);
    expect(
      problems({ startDate: "2026-11-01", endDate: "2026-12-01" }),
    ).toEqual([]);
  });

  test("a past start before the note's date is accepted (D-048)", () => {
    expect(problems({ startDate: "2026-11-01" })).toEqual([]);
  });

  test("every problem shows at once", () => {
    expect(problems({ medicineName: "", unit: "other" })).toHaveLength(2);
  });
});

describe("stopping", () => {
  const stop = (current: string | null, effectiveOn: string, reason: string) =>
    (
      stopSchema(current).safeParse({ effectiveOn, reason }).error?.issues ?? []
    ).map((issue) => issue.message);

  test("today or later, with a reason of 3 to 500 characters", () => {
    expect(stop(null, "2026-12-01", "abc")).toEqual([]);
    expect(stop(null, "2027-01-01", "a".repeat(500))).toEqual([]);
  });

  test.each([
    ["", "abc", [text.stopDateMissing]],
    ["2026-11-30", "abc", [text.stopDatePast]],
    ["2026-12-01", "  ab ", [text.reason]],
    ["2026-12-01", "", [text.reason]],
    ["2026-12-01", "a".repeat(501), [text.reason]],
  ])("date %j with reason %j is refused", (date, reason, expected) => {
    expect(stop(null, date, reason)).toEqual(expected);
  });

  test("a waiting stop only moves earlier (D-054)", () => {
    expect(stop("2026-12-10", "2026-12-09", "abc")).toEqual([]);
    expect(stop("2026-12-10", "2026-12-10", "abc")).toEqual([
      text.stopDateLater,
    ]);
    expect(stop("2026-12-10", "2026-12-11", "abc")).toEqual([
      text.stopDateLater,
    ]);
  });
});
