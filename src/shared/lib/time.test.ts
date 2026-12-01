import { describe, expect, test } from "vitest";
import { formatTime } from "./time";

describe("formatTime (TC-S-04)", () => {
  test.each([
    // India is UTC+05:30, so Indian midnight falls on the previous UTC day.
    ["midnight", "2026-12-16T18:30:00Z", "12:00 AM"],
    ["one minute before midnight", "2026-12-16T18:29:00Z", "11:59 PM"],
    ["just after midnight", "2026-12-16T18:31:00Z", "12:01 AM"],
    ["noon", "2026-12-17T06:30:00Z", "12:00 PM"],
    ["one minute before noon", "2026-12-17T06:29:00Z", "11:59 AM"],
    ["after noon", "2026-12-17T07:30:00Z", "1:00 PM"],
    ["a morning round", "2026-12-17T02:30:00Z", "8:00 AM"],
    ["UTC midnight", "2026-12-17T00:00:00Z", "5:30 AM"],
    ["just before UTC midnight", "2026-12-16T23:59:00Z", "5:29 AM"],
    ["a string with an Indian offset", "2026-12-17T20:00:00+05:30", "8:00 PM"],
  ])("%s", (_label, value, expected) => {
    expect(formatTime(value)).toBe(expected);
  });

  test("accepts a Date", () => {
    expect(formatTime(new Date(Date.UTC(2026, 11, 17, 2, 30)))).toBe("8:00 AM");
  });

  test("rejects an invalid value", () => {
    expect(() => formatTime("not a time")).toThrow(RangeError);
  });
});
