import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { useSupabase } from "../../../shared/supabase/context";
import { completePasswordChange } from "../../../shared/supabase/rpc";
import { button, field } from "../../../shared/ui/classes";
import { useAuth } from "../hooks/useAuth";
import { passwordSchema, type PasswordValues } from "../schemas";

const words = en.passwordChange;

/** Says what went wrong with our own words only. */
function problem(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "same_password") return words.same;
  if (code === "weak_password") return words.weak;
  return words.failed;
}

/**
 * A new account is told to replace its temporary password (FR-04). A screen
 * control only: the server does not enforce it (D-023).
 */
export function ChangePasswordForm() {
  const client = useSupabase();
  const online = useOnlineStatus();
  const { retry } = useAuth();
  const [failure, setFailure] = useState<string | null>(null);
  // Set once the password itself is changed, so that a second try only has to
  // note it.
  const [changed, setChanged] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", again: "" },
  });

  const submit = handleSubmit(async ({ password }) => {
    setFailure(null);
    let done = changed;
    try {
      if (!done) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        done = true;
        setChanged(true);
      }
      await completePasswordChange(client);
      retry();
    } catch (error) {
      setFailure(done ? words.notNoted : problem(error));
    }
  });

  const box = (name: "password" | "again", label: string) => (
    <div>
      <label htmlFor={name} className="block font-semibold">
        {label}
      </label>
      <input
        id={name}
        type="password"
        autoComplete="new-password"
        className={field}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${name}-error` : undefined}
        {...register(name)}
      />
      {errors[name] && (
        <p id={`${name}-error`} className="font-semibold text-danger">
          {errors[name].message}
        </p>
      )}
    </div>
  );

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="mt-4 flex max-w-sm flex-col gap-4"
    >
      {box("password", words.password)}
      {box("again", words.again)}
      <div role="alert">
        {failure && <p className="font-semibold text-danger">{failure}</p>}
      </div>
      {!online && <p className="font-semibold">{words.offline}</p>}
      <button
        type="submit"
        className={button}
        disabled={isSubmitting || !online}
      >
        {isSubmitting ? words.saving : words.save}
      </button>
    </form>
  );
}
