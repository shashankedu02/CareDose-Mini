import type { InputHTMLAttributes } from "react";
import { field } from "../../../shared/ui/classes";

/** A labelled box with its help and its error. */
export function TextField({
  id,
  label,
  help,
  error,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  help?: string;
  error: string | undefined;
}) {
  const described = [help && `${id}-help`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      {help && (
        <p id={`${id}-help`} className="text-sm">
          {help}
        </p>
      )}
      <input
        id={id}
        autoComplete="off"
        className={field}
        aria-invalid={error ? true : undefined}
        aria-describedby={described || undefined}
        {...input}
      />
      {error && (
        <p id={`${id}-error`} className="font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
