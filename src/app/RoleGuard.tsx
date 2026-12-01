import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useAuth, type Role } from "../features/auth";
import { NotAllowedPage } from "./pages/NotAllowedPage";
import { homePath, START_PATH } from "./screens";

interface Props {
  path: string;
  roles: readonly Role[];
  children: ReactNode;
}

// This only decides what to show. The database enforces access (SECURITY section 1).
export function RoleGuard({ path, roles, children }: Props) {
  const { auth } = useAuth();

  // AccountGate has already handled loading, deactivated and unreadable accounts.
  if (auth.status !== "signed-in") return <Navigate to="/sign-in" replace />;
  if (roles.includes(auth.role)) return children;
  // Nobody chose this address: it is where the installed app opens. A role that
  // cannot use it, the admin, starts on its own first screen instead (D-043).
  return path === START_PATH ? (
    <Navigate to={homePath(auth.role)} replace />
  ) : (
    <NotAllowedPage />
  );
}
