import { isRole, type Role } from "./auth-context";

// The role last read for the signed-in person, so that the screens still open
// when the app is started offline (NFR-03, D-042). It only chooses what to show:
// the database enforces access. It holds an id and a role, no names.

export const KNOWN_ROLE_KEY = "caredose.knownRole";

// Counts the removals, so that a reply to a request sent before one of them
// cannot put the role back.
let removals = 0;

/** Take this before asking the server, and hand it to `rememberRole`. */
export function removalCount(): number {
  return removals;
}

export function rememberRole(
  userId: string,
  role: Role,
  askedAt: number,
): void {
  // Signed out, or told "no profile", while this answer was on its way.
  if (askedAt !== removals) return;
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
  removals += 1;
  try {
    window.localStorage.removeItem(KNOWN_ROLE_KEY);
  } catch {
    // Nothing was stored.
  }
}
