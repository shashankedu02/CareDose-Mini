import type { ReactNode } from "react";
import { useAuth } from "../features/auth";
import { en } from "../shared/i18n/en";
import {
  AccountInactivePage,
  AccountUnavailablePage,
  PasswordChangePage,
} from "./pages/AccountPages";

/**
 * Holds every address back until it is known who is signed in, and replaces it
 * for a signed-in person who cannot use the app.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const { auth } = useAuth();

  if (auth.status === "loading") return <p role="status">{en.loading}</p>;
  if (auth.status === "inactive") return <AccountInactivePage />;
  if (auth.status === "unavailable") return <AccountUnavailablePage />;
  if (auth.status === "signed-in" && auth.mustChangePassword) {
    return <PasswordChangePage />;
  }
  return children;
}
