import { Link, Navigate } from "react-router";
import { SignInForm, useAuth } from "../../features/auth";
import { en } from "../../shared/i18n/en";
import { homePath } from "../screens";
import { card, textLink } from "../../shared/ui/classes";
import { Page } from "../../shared/ui/Page";

export function SignInPage() {
  const { auth, configured } = useAuth();
  if (auth.status === "signed-in") {
    return <Navigate to={homePath(auth.role)} replace />;
  }

  return (
    <div className={`${card} mx-auto mt-6 w-full max-w-sm`}>
      <Page title={en.signIn.title}>
        <p className="mt-1 text-muted">{en.signInLead}</p>
        {configured ? (
          <SignInForm />
        ) : (
          <p className="py-2">{en.signIn.notConfigured}</p>
        )}
        <p className="mt-3">
          <Link to="/" className={textLink}>
            {en.about}
          </Link>
        </p>
      </Page>
    </div>
  );
}
