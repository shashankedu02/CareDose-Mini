// The steps of admin-create-staff (API_DOCUMENTATION 5.1, D-023, D-037, D-081),
// without anything of the runtime, so that they can be tested. index.ts gives it
// the real clients. Nothing here is logged: not the body, not the password.

export interface Gateway {
  /** The signed-in caller's id, or `null` when the token is not good. */
  callerId(): Promise<string | null>;
  /** The caller's own profile, read with the caller's own login (D-037). */
  callerProfile(id: string): Promise<{ role: string; active: boolean } | null>;
  /** Makes the sign-in account, with the service role. */
  createUser(
    email: string,
    password: string,
  ): Promise<{ id: string } | { error: "email_exists" | "failed" }>;
  /** The one database function, with the service role. */
  createProfile(
    userId: string,
    fullName: string,
    role: string,
    actorId: string,
  ): Promise<{ ok: boolean }>;
  /** Removes the sign-in account just made. */
  deleteUser(id: string): Promise<{ ok: boolean }>;
}

export interface Reply {
  status: number;
  body:
    | { ok: true; user_id: string; temporary_password: string }
    | { ok: false; code: string };
}

// The only web pages that may call this from a browser (D-084): the deployed app
// and the local development server.
const ORIGINS = ["https://caredose-mini.pages.dev", "http://localhost:5173"];

/** The browser access headers for a request that came from `origin`. */
export function corsHeaders(origin: string | null): Record<string, string> {
  return {
    ...(origin !== null && ORIGINS.includes(origin)
      ? { "Access-Control-Allow-Origin": origin }
      : {}),
    // The answer differs by origin, so no cache may share it between them.
    Vary: "Origin",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

const ROLES = ["caregiver", "supervisor", "admin"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const refuse = (status: number, code: string): Reply => ({
  status,
  body: { ok: false, code },
});

// Without letters and digits that are easy to mix up when read aloud or typed.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** A random password of 16 characters with a capital, a small letter and a digit. */
export function temporaryPassword(
  random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array = (bytes) =>
    crypto.getRandomValues(bytes),
): string {
  // Bytes at or above this would make the first letters more likely.
  const limit = 256 - (256 % ALPHABET.length);
  for (;;) {
    let password = "";
    while (password.length < 16) {
      for (const byte of random(new Uint8Array(32))) {
        if (byte < limit && password.length < 16) {
          password += ALPHABET[byte % ALPHABET.length];
        }
      }
    }
    if (
      /[A-Z]/.test(password) &&
      /[a-z]/.test(password) &&
      /\d/.test(password)
    ) {
      return password;
    }
  }
}

export async function createStaff(
  gateway: Gateway,
  input: unknown,
  makePassword: () => string = temporaryPassword,
): Promise<Reply> {
  const caller = await gateway.callerId();
  if (!caller) return refuse(401, "NOT_AUTHENTICATED");
  const profile = await gateway.callerProfile(caller);
  if (!profile || !profile.active || profile.role !== "admin") {
    return refuse(403, "FORBIDDEN");
  }

  const body = (input ?? {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const fullName =
    typeof body.full_name === "string"
      ? body.full_name.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "")
      : "";
  const role = typeof body.role === "string" ? body.role : "";
  const length = [...fullName].length;
  if (
    !EMAIL.test(email) ||
    email.length > 254 ||
    length < 2 ||
    length > 100 ||
    !ROLES.includes(role)
  ) {
    return refuse(400, "VALIDATION_FAILED");
  }

  const password = makePassword();
  const user = await gateway.createUser(email, password);
  if ("error" in user) {
    return user.error === "email_exists"
      ? refuse(409, "EMAIL_EXISTS")
      : refuse(500, "STAFF_CREATE_FAILED");
  }

  // Compensation: no sign-in account is left without a profile.
  const undo = async () => {
    await gateway.deleteUser(user.id).catch(() => ({ ok: false }));
    return refuse(500, "STAFF_CREATE_FAILED");
  };
  try {
    const saved = await gateway.createProfile(user.id, fullName, role, caller);
    if (!saved.ok) return await undo();
  } catch {
    return await undo();
  }

  return {
    status: 200,
    body: { ok: true, user_id: user.id, temporary_password: password },
  };
}
