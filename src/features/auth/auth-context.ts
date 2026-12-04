import { createContext } from "react";

export const roles = ["caregiver", "supervisor", "admin"] as const;

export type Role = (typeof roles)[number];

export function isRole(value: unknown): value is Role {
  return roles.includes(value as Role);
}

export type AuthState =
  /** Reading the stored session or the staff profile. */
  | { status: "loading" }
  | { status: "signed-out" }
  | {
      status: "signed-in";
      role: Role;
      userId: string;
      /** Still on the temporary password (FR-04). A screen control only. */
      mustChangePassword: boolean;
    }
  /** Signed in, but not active staff: deactivated, or never set up. */
  | { status: "inactive" }
  /** Signed in, but the staff profile could not be read. */
  | { status: "unavailable" };

export interface AuthContextValue {
  auth: AuthState;
  /** False when the app has no backend settings, so nobody can sign in. */
  configured: boolean;
  /** Rejects with the sign-in error; show it through `mapRpcError`. */
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Reads the staff profile again. */
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
