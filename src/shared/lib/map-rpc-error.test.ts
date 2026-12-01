import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { en } from "../i18n/en";
import { mapRpcError } from "./map-rpc-error";

// Read the codes from the contract so a new code cannot be missed (TC-S-03).
function documentedCodes(): string[] {
  const doc = readFileSync("docs/API_DOCUMENTATION.md", "utf8");
  const section = doc.split("### 1.2 Error codes")[1]?.split("\n## ")[0] ?? "";
  return [...section.matchAll(/^\| `([A-Z_]+)` \|/gm)].map((match) =>
    String(match[1]),
  );
}

describe("mapRpcError", () => {
  const codes = documentedCodes();

  test("the catalogue has exactly the documented codes", () => {
    expect(codes).toHaveLength(18);
    expect(Object.keys(en.errors).sort()).toEqual([...codes].sort());
  });

  test.each(codes)("%s gives its own plain message", (code) => {
    const message = mapRpcError({
      code: "P0001",
      message: code,
      details: "internal detail text",
      hint: '{"record_id":"abc"}',
    });

    expect(message).toBe(en.errors[code as keyof typeof en.errors]);
    expect(message).not.toBe(en.genericError);
    expect(message).not.toContain(code);
    expect(message).not.toContain("internal detail text");
    expect(message).not.toContain("record_id");
  });

  test.each([
    ["an unknown code", { code: "P0001", message: "SOMETHING_NEW" }],
    [
      "a raw database message",
      {
        code: "23505",
        message: 'duplicate key value violates unique constraint "dr_sequence"',
      },
    ],
    ["a thrown Error", new TypeError("Failed to fetch")],
    ["a code inside other text", { message: "FORBIDDEN: row 42" }],
    ["an object property name", { message: "toString" }],
    ["a prototype name", { message: "__proto__" }],
    ["a non-text message", { message: 42 }],
    ["a bare string", "FORBIDDEN"],
    ["null", null],
    ["undefined", undefined],
  ])("%s gives the generic message", (_label, error) => {
    expect(mapRpcError(error)).toBe(en.genericError);
  });
});
