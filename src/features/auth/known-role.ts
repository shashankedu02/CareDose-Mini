import { isRole, type Role } from "./auth-context";

// The role last read for the signed-in person, so that the screens still open
// when the app is started offline (NFR-03, D-042). It only chooses what to show:
// the database enforces access. It holds an id and a role, no names.

export const KNOWN_ROLE_KEY = "caredose.knownRole";

export function rememberRole(userId: string, role: Role): void {
  try {
    window.localStorage.setItem(
      KNOWN_ROLE_KEY,
      JSON.stringify({ userId, role }),
    );
  } catch {
    // Without storage the app only loses the offline start.
  }
}

export function readKnownRole(userId: string): Role | null {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(KNOWN_ROLE_KEY) ?? "null",
    ) as { userId?: unknown; role?: unknown } | null;
    return stored?.userId === userId && isRole(stored.role)
      ? stored.role
      : null;
  } catch {
    return null;
  }
}

export function forgetRole(): void {
  try {
    window.localStorage.removeItem(KNOWN_ROLE_KEY);
  } catch {
    // Nothing was stored.
  }
}
