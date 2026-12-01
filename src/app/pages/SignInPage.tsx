import { Navigate } from "react-router";
import { useAuth } from "../../features/auth";
import { en } from "../../shared/i18n/en";
import { homePath } from "../screens";
import { Page } from "./Page";

// T-011 replaces this with the sign-in form (SC-01).
export function SignInPage() {
  const { auth } = useAuth();
  if (auth.status === "signed-in") {
    return <Navigate to={homePath(auth.role)} replace />;
  }

  return (
    <Page title={en.signIn.title}>
      <p className="py-2">{en.signIn.unavailable}</p>
    </Page>
  );
}
