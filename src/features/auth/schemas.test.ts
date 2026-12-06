import { expect, test } from "vitest";
import { passwordSchema } from "./schemas";

test("a new password needs at least 10 characters, matching the Supabase Auth policy", () => {
  expect(passwordSchema.safeParse({ password: "Abcdef123", again: "Abcdef123" }).success).toBe(false);
  expect(passwordSchema.safeParse({ password: "Abcdef1234", again: "Abcdef1234" }).success).toBe(true);
  expect(passwordSchema.safeParse({ password: "Abcdef1234", again: "Abcdef12345" }).success).toBe(false);
});
