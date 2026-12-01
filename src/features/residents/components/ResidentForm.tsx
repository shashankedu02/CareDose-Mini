import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { button, field, textLink } from "../../../shared/ui/classes";
import type { ResidentEdit } from "../hooks/useSaveResident";
import { residentSchema, type ResidentValues } from "../schemas";
import { SaveFailure } from "./SaveFailure";

interface Props {
  initial: ResidentValues;
  /** The error of the last attempt, if it failed. */
  error: unknown;
  /** Called with the typed values and which of them were changed. */
  onSave: (edit: ResidentEdit) => Promise<void>;
  cancelTo: string;
}

export function ResidentForm({ initial, error, onSave, cancelTo }: Props) {
  const online = useOnlineStatus();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<ResidentValues>({
    resolver: zodResolver(residentSchema),
    defaultValues: initial,
  });
  const nameError = errors.displayName?.message;
  // Read here so the form keeps track of it.
  const changed = {
    displayName: Boolean(dirtyFields.displayName),
    room: Boolean(dirtyFields.room),
    allergyNote: Boolean(dirtyFields.allergyNote),
  };

  const submit = handleSubmit(async (fields) => {
    if (!navigator.onLine) return;
    // A failure is shown from `error`; the form keeps what was typed.
    await onSave({ fields, changed }).catch(() => {});
  });

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="mt-4 flex max-w-sm flex-col gap-4"
    >
      <div>
        <label htmlFor="displayName" className="block font-semibold">
          {en.residents.name}
        </label>
        <input
          id="displayName"
          type="text"
          autoComplete="off"
          className={field}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? "displayName-error" : undefined}
          {...register("displayName")}
        />
        {nameError && (
          <p id="displayName-error" className="font-semibold text-danger">
            {nameError}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="room" className="block font-semibold">
          {en.residents.roomOptional}
        </label>
        <input
          id="room"
          type="text"
          autoComplete="off"
          className={field}
          {...register("room")}
        />
      </div>

      <div>
        <label htmlFor="allergyNote" className="block font-semibold">
          {en.residents.allergyNoteOptional}
        </label>
        <p id="allergyNote-help" className="text-sm">
          {en.residents.allergyNoteHelp}
        </p>
        <textarea
          id="allergyNote"
          rows={4}
          autoComplete="off"
          className={`${field} py-2`}
          aria-describedby="allergyNote-help"
          {...register("allergyNote")}
        />
      </div>

      <SaveFailure error={error} />
      {!online && <p className="font-semibold">{en.residents.offlineSave}</p>}

      <button
        type="submit"
        disabled={isSubmitting || !online}
        className={button}
      >
        {isSubmitting ? en.residents.saving : en.residents.save}
      </button>
      <Link to={cancelTo} className={`${textLink} self-start`}>
        {en.residents.cancel}
      </Link>
    </form>
  );
}
