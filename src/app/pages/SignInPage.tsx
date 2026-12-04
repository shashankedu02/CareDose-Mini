import { Link, Navigate } from "react-router";
import { SignInForm, useAuth } from "../../features/auth";
import { en } from "../../shared/i18n/en";
import { homePath } from "../screens";
import { textLink } from "../../shared/ui/classes";
import { Page } from "../../shared/ui/Page";
import "./landing.css";

export function SignInPage() {
  const { auth, configured } = useAuth();
  if (auth.status === "signed-in") {
    return <Navigate to={homePath(auth.role)} replace />;
  }

  const side = en.signInSide;
  // The shell draws the green ground behind this page (Layout).
  return (
    <div className="grid w-full gap-8 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-14">
      {/* Not a heading: the page's one heading is "Sign in", on the card. */}
      <div className="lp-float text-white">
        <p className="text-3xl leading-tight font-bold tracking-tight text-balance md:text-5xl">
          {side.headline}
        </p>
        <p className="mt-3 text-lg text-mint">{side.line}</p>
      </div>
      <div className="mx-auto w-full max-w-sm">
        <div className="si-fade rounded-2xl bg-surface p-6 text-ink shadow-2xl">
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
        <p className="mt-4 text-center text-sm text-white">{side.note}</p>
      </div>
    </div>
  );
}
