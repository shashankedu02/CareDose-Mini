import { Navigate } from "react-router";
import { SignInForm, useAuth } from "../../features/auth";
import { en } from "../../shared/i18n/en";
import { homePath } from "../screens";
import { card } from "../../shared/ui/classes";
import { Page } from "../../shared/ui/Page";

export function SignInPage() {
  const { auth, configured } = useAuth();
  if (auth.status === "signed-in") {
    return <Navigate to={homePath(auth.role)} replace />;
  }

  return (
    <div className={`${card} mx-auto mt-6 w-full max-w-sm`}>
      <Page title={en.signIn.title}>
        {configured ? (
          <SignInForm />
        ) : (
          <p className="py-2">{en.signIn.notConfigured}</p>
        )}
      </Page>
    </div>
  );
}
