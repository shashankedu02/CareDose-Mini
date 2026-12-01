import { Navigate } from "react-router";
import { useAuth } from "../features/auth";
import { homePath } from "./screens";

export function HomeRedirect() {
  const { auth } = useAuth();
  const to = auth.status === "signed-in" ? homePath(auth.role) : "/sign-in";

  return <Navigate to={to} replace />;
}
