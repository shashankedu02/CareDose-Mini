import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useAuth, type Role } from "../features/auth";
import { NotAllowedPage } from "./pages/NotAllowedPage";

interface Props {
  roles: readonly Role[];
  children: ReactNode;
}

// This only decides what to show. The database enforces access (SECURITY section 1).
export function RoleGuard({ roles, children }: Props) {
  const { auth } = useAuth();

  if (auth.status === "signed-out") return <Navigate to="/sign-in" replace />;
  return roles.includes(auth.role) ? children : <NotAllowedPage />;
}
