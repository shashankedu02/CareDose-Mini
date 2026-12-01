import { describe, expect, test } from "vitest";
import { en } from "../../shared/i18n/en";
import { residentSchema } from "./schemas";

// The form's rule must match the database's (API_DOCUMENTATION 3.1, D-039):
// 2 to 100 characters after trimming spaces, tabs and line breaks.
describe("resident name rule (TC-R-03)", () => {
  const parse = (displayName: string) =>
    residentSchema.safeParse({ displayName, room: "", allergyNote: "" });

  test.each([
    ["2 characters", "Al"],
    ["100 characters", "A".repeat(100)],
    ["100 characters inside spaces and breaks", ` \t${"A".repeat(100)}\r\n `],
    // Two UTF-16 units each; Postgres counts 100 characters.
    ["100 characters outside the basic plane", "𠮷".repeat(100)],
    // The database does not trim a no-break space, so it counts.
    ["a letter and a no-break space", "A "],
  ])("accepts %s", (_what, name) => {
    expect(parse(name).success).toBe(true);
  });

  test.each([
    ["1 character", "A"],
    ["101 characters", "A".repeat(101)],
    ["1 character inside spaces and breaks", " \t\r\nA\n "],
    ["only spaces", "     "],
    ["one character outside the basic plane", "𠮷"],
  ])("refuses %s", (_what, name) => {
    expect(parse(name).error?.issues.map((issue) => issue.message)).toEqual([
      en.residents.nameLength,
    ]);
  });

  test("values are passed on exactly as typed", () => {
    const typed = {
      displayName: "  DEMO Name ",
      room: " 4 ",
      allergyNote: " DEMO\nnote ",
    };

    expect(residentSchema.parse(typed)).toEqual(typed);
  });
});
