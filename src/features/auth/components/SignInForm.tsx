import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import { mapRpcError } from "../../../shared/lib/map-rpc-error";
import { button, field } from "../../../shared/ui/classes";
import { useAuth } from "../hooks/useAuth";
import { signInSchema, type SignInValues } from "../schemas";

interface FieldProps {
  id: keyof SignInValues;
  label: string;
  error: string | undefined;
}

function describedBy({ id, error }: FieldProps) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  } as const;
}

function FieldError({ id, error }: FieldProps) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="font-semibold text-danger">
      {error}
    </p>
  );
}

/** SC-01. The route changes by itself once the person is signed in. */
export function SignInForm() {
  const { signIn } = useAuth();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = handleSubmit(async ({ email, password }) => {
    setFailure(null);
    try {
      await signIn(email, password);
    } catch (error) {
      setFailure(mapRpcError(error));
    }
  });

  const email = {
    id: "email",
    label: en.signIn.email,
    error: errors.email?.message,
  } as const;
  const password = {
    id: "password",
    label: en.signIn.password,
    error: errors.password?.message,
  } as const;

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="mt-4 flex max-w-sm flex-col gap-4"
    >
      <div>
        <label htmlFor={email.id} className="block font-semibold">
          {email.label}
        </label>
        <input
          id={email.id}
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          className={field}
          {...describedBy(email)}
          {...register("email")}
        />
        <FieldError {...email} />
      </div>

      <div>
        <label htmlFor={password.id} className="block font-semibold">
          {password.label}
        </label>
        <input
          id={password.id}
          type="password"
          autoComplete="current-password"
          className={field}
          {...describedBy(password)}
          {...register("password")}
        />
        <FieldError {...password} />
      </div>

      <div role="alert">
        {failure && <p className="font-semibold text-danger">{failure}</p>}
      </div>

      <button type="submit" disabled={isSubmitting} className={button}>
        {isSubmitting ? en.signIn.submitting : en.signIn.submit}
      </button>
    </form>
  );
}
