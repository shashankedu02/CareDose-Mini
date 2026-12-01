import { describe, expect, test, vi } from "vitest";
import { signInSchema } from "../../features/auth/schemas";
import { en } from "../i18n/en";
import { mapRpcError } from "../lib/map-rpc-error";
import { createSupabaseClient, createSupabaseFromEnv } from "./client";
import { getServerTime } from "./rpc";

describe("createSupabaseFromEnv", () => {
  test.each([
    ["no address", "", "not-a-real-key"],
    ["no key", "https://caredose-test.invalid", ""],
    ["an unusable address", "not an address", "not-a-real-key"],
  ])("%s gives no client", (_why, url, key) => {
    expect(createSupabaseFromEnv(url, key)).toBeNull();
  });

  test("an address and a key give a client", () => {
    expect(
      createSupabaseFromEnv("https://caredose-test.invalid", "not-a-real-key"),
    ).not.toBeNull();
  });
});

describe("getServerTime", () => {
  const answering = (status: number, body: unknown) =>
    createSupabaseClient("https://caredose-test.invalid", "not-a-real-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      fetch: vi.fn<typeof fetch>(() =>
        Promise.resolve(
          new Response(JSON.stringify(body), {
            status,
            headers: { "content-type": "application/json" },
          }),
        ),
      ),
    });

  test("returns what the function returned", async () => {
    const time = { now: "2026-12-01T10:00:00+00:00", timezone: "Asia/Kolkata" };

    await expect(getServerTime(answering(200, time))).resolves.toEqual(time);
  });

  test("a refusal carries the error code for mapRpcError", async () => {
    const refused = answering(400, { code: "P0001", message: "FORBIDDEN" });

    const error: unknown = await getServerTime(refused).catch(
      (e: unknown) => e,
    );

    expect(mapRpcError(error)).toBe(en.errors.FORBIDDEN);
  });

  test.each([
    ["nothing", null],
    ["no time zone", { now: "2026-12-01T10:00:00+00:00" }],
    ["a number", { now: 1, timezone: "Asia/Kolkata" }],
  ])("%s is not accepted as a server time", async (_why, body) => {
    await expect(getServerTime(answering(200, body))).rejects.toThrow(
      "Unreadable server time",
    );
  });
});

describe("signInSchema", () => {
  test("trims the email and leaves the password as typed", () => {
    expect(
      signInSchema.parse({
        email: " demo-staff@example.test ",
        password: " spaced ",
      }),
    ).toEqual({ email: "demo-staff@example.test", password: " spaced " });
  });

  test("a blank email is reported as missing, not as malformed", () => {
    const result = signInSchema.safeParse({ email: "   ", password: "x" });

    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      en.signIn.emailRequired,
    ]);
  });
});
