import { expect, test } from "vitest";
import { en } from "./en";

// TESTING_STRATEGY section 4, plus "patient" and "normal" from CODING_STANDARDS section 3.
const forbidden = [
  /\bsafe(ly)?\b/i,
  /\bgenuine\b/i,
  /\bauthentic\b/i,
  /\bverified\b/i,
  /\bapproved\b/i,
  /\brecommended dose\b/i,
  /diagnos/i,
  /\bprescribe/i,
  /\bshould take\b/i,
  /\bnormal\b/i,
  /\bpatient/i,
];

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Object.values(value as Record<string, unknown>).flatMap(strings);
}

test("user text has no forbidden words", () => {
  const hits = strings(en).filter((text) =>
    forbidden.some((word) => word.test(text)),
  );

  expect(hits).toEqual([]);
});
