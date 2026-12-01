import type { AuthState, Role } from "./auth-context";

// TEMPORARY: stands in for sign-in until T-011, which must delete this file.
// It only chooses which empty screens to show. It protects nothing.

export type StubRole = Role | "signed-out";

export const STUB_ROLE_KEY = "caredose.stubRole";

const roles: readonly string[] = ["caregiver", "supervisor", "admin"];

export function stubAuthState(role: StubRole): AuthState {
  return role === "signed-out"
    ? { status: "signed-out" }
    : { status: "signed-in", role };
}

export function readStubRole(): StubRole {
  try {
    const stored = window.localStorage.getItem(STUB_ROLE_KEY);
    return stored && roles.includes(stored) ? (stored as Role) : "signed-out";
  } catch {
    return "signed-out";
  }
}
