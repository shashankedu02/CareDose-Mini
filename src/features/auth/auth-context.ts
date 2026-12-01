import { createContext } from "react";

export type Role = "caregiver" | "supervisor" | "admin";

export type AuthState =
  { status: "signed-out" } | { status: "signed-in"; role: Role };

/** What the app needs to know about the person. T-011 supplies the real one. */
export interface AuthContextValue {
  auth: AuthState;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
