import { Navigate } from "react-router";
import { useAuth } from "../features/auth";
import { en } from "../shared/i18n/en";
import { LandingPage } from "./pages/LandingPage";
import { homePath } from "./screens";

/**
 * The address "/": the public page for a visitor, the first screen for staff.
 * A deactivated or unreadable account goes to sign-in, where AccountGate says so.
 */
export function HomeRedirect() {
  const { auth } = useAuth();

  if (auth.status === "loading") return <p role="status">{en.loading}</p>;
  if (auth.status === "signed-out") return <LandingPage />;
  const to = auth.status === "signed-in" ? homePath(auth.role) : "/sign-in";
  return <Navigate to={to} replace />;
}
