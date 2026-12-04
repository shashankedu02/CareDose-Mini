import { describe, expect, test, vi } from "vitest";
import {
  corsHeaders,
  createStaff,
  temporaryPassword,
  type Gateway,
} from "../../supabase/functions/admin-create-staff/handler";

// The steps of the Edge Function admin-create-staff with a pretend gateway
// (TC-A-10, the logic part). The real Auth and database were never called.

const input = {
  email: " demo-new@example.test ",
  full_name: "  DEMO New Person ",
  role: "caregiver",
};

function gateway(change: Partial<Gateway> = {}) {
  return {
    callerId: vi.fn(async () => "admin-id"),
    callerProfile: vi.fn(async () => ({ role: "admin", active: true })),
    createUser: vi.fn<Gateway["createUser"]>(async () => ({ id: "new-id" })),
    createProfile: vi.fn<Gateway["createProfile"]>(async () => ({ ok: true })),
    deleteUser: vi.fn(async () => ({ ok: true })),
    ...change,
  };
}

const run = (g: Gateway, body: unknown = input) =>
  createStaff(g, body, () => "DEMOpassword1234");

describe("who may", () => {
  test("only the app and the local server may call from a browser", () => {
    const allowed = (origin: string | null) =>
      corsHeaders(origin)["Access-Control-Allow-Origin"];
    expect(allowed("https://caredose-mini.pages.dev")).toBe(
      "https://caredose-mini.pages.dev",
    );
    expect(allowed("http://localhost:5173")).toBe("http://localhost:5173");
    expect(allowed("https://demo.example.test")).toBeUndefined();
    expect(allowed("https://x.caredose-mini.pages.dev")).toBeUndefined();
    expect(allowed(null)).toBeUndefined();
  });

  test("no good token: nothing happens", async () => {
    const g = gateway({ callerId: vi.fn(async () => null) });
    expect(await run(g)).toEqual({
      status: 401,
      body: { ok: false, code: "NOT_AUTHENTICATED" },
    });
    expect(g.createUser).not.toHaveBeenCalled();
  });

  test.each([
    ["a supervisor", { role: "supervisor", active: true }],
    ["a deactivated admin", { role: "admin", active: false }],
    ["someone with no profile", null],
  ])("%s is refused", async (_, profile) => {
    const g = gateway({ callerProfile: vi.fn(async () => profile) });
    expect((await run(g)).body).toEqual({ ok: false, code: "FORBIDDEN" });
    expect(g.createUser).not.toHaveBeenCalled();
  });
});

describe("what is accepted", () => {
  test.each([
    { ...input, email: "not-an-address" },
    { ...input, full_name: " x " },
    { ...input, role: "owner" },
    null,
  ])("bad input %j is refused before any account is made", async (body) => {
    const g = gateway();
    expect((await run(g, body)).body).toEqual({
      ok: false,
      code: "VALIDATION_FAILED",
    });
    expect(g.createUser).not.toHaveBeenCalled();
  });
});

describe("the two steps", () => {
  test("account, then profile with the admin as actor; the password once", async () => {
    const g = gateway();
    expect(await run(g)).toEqual({
      status: 200,
      body: {
        ok: true,
        user_id: "new-id",
        temporary_password: "DEMOpassword1234",
      },
    });
    expect(g.createUser).toHaveBeenCalledWith(
      "demo-new@example.test",
      "DEMOpassword1234",
    );
    expect(g.createProfile).toHaveBeenCalledWith(
      "new-id",
      "DEMO New Person",
      "caregiver",
      "admin-id",
    );
    expect(g.deleteUser).not.toHaveBeenCalled();
  });

  test("a taken email: EMAIL_EXISTS, and nothing is deleted", async () => {
    const g = gateway({
      createUser: vi.fn(async () => ({ error: "email_exists" as const })),
    });
    expect((await run(g)).body).toEqual({ ok: false, code: "EMAIL_EXISTS" });
    expect(g.createProfile).not.toHaveBeenCalled();
    expect(g.deleteUser).not.toHaveBeenCalled();
  });

  test.each([
    ["refused", vi.fn(async () => ({ ok: false }))],
    ["broken", vi.fn(async () => Promise.reject(new Error("down")))],
  ])("the profile step is %s: the account is removed", async (_, step) => {
    const g = gateway({ createProfile: step });
    expect((await run(g)).body).toEqual({
      ok: false,
      code: "STAFF_CREATE_FAILED",
    });
    expect(g.deleteUser).toHaveBeenCalledWith("new-id");
  });

  test("even a failing removal answers STAFF_CREATE_FAILED", async () => {
    const g = gateway({
      createProfile: vi.fn(async () => ({ ok: false })),
      deleteUser: vi.fn(async () => Promise.reject(new Error("down"))),
    });
    expect((await run(g)).body).toEqual({
      ok: false,
      code: "STAFF_CREATE_FAILED",
    });
  });
});

describe("the temporary password", () => {
  test("16 characters, mixed, none easy to mix up, and different each time", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 50; n += 1) {
      const password = temporaryPassword();
      expect(password).toMatch(/^[A-HJ-NP-Za-km-np-z2-9]{16}$/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/\d/);
      seen.add(password);
    }
    expect(seen.size).toBe(50);
  });
});
