import { useState } from "react";
import { en } from "../../../shared/i18n/en";
import { ghostButton } from "../../../shared/ui/classes";
import { useAuth } from "../hooks/useAuth";

export function SignOutButton() {
  const { signOut } = useAuth();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      className={ghostButton}
      onClick={() => {
        setPending(true);
        // The screen changes as soon as the stored session is gone.
        void signOut().finally(() => setPending(false));
      }}
    >
      {en.signOut}
    </button>
  );
}
