import {
  ChangePasswordForm,
  SignOutButton,
  useAuth,
} from "../../features/auth";
import { en } from "../../shared/i18n/en";
import { button } from "../../shared/ui/classes";
import { Page } from "../../shared/ui/Page";

/** Signed in, but row level security shows this person nothing. */
export function AccountInactivePage() {
  return (
    <Page title={en.accountInactive.title}>
      <p className="py-2">{en.accountInactive.body}</p>
      <SignOutButton />
    </Page>
  );
}

export function AccountUnavailablePage() {
  const { retry } = useAuth();

  return (
    <Page title={en.accountUnavailable.title}>
      <p className="py-2">{en.accountUnavailable.body}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={button} onClick={retry}>
          {en.accountUnavailable.retry}
        </button>
        <SignOutButton />
      </div>
    </Page>
  );
}

/** Shown in place of everything until the temporary password is replaced. */
export function PasswordChangePage() {
  return (
    <Page title={en.passwordChange.title}>
      <p className="py-2">{en.passwordChange.body}</p>
      <ChangePasswordForm />
    </Page>
  );
}
