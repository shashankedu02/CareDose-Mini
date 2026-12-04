import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import {
  button,
  field,
  quietButton,
  textLink,
} from "../../../shared/ui/classes";
import {
  correctionProblem,
  entrySchema,
  removalSchema,
  type EntryValues,
  type RemovalValues,
} from "../chain";
import { isVoided, type BoardRow, type Outcome } from "../dose";
import { useCorrectRecord, useRemoveRecord } from "../hooks/useCorrection";
import { momentToMs } from "../sheet-schema";

const words = en.doses.correction;
const bigButton = `${button} min-h-14 w-full text-lg`;

type Mode = "correct" | "remove";

interface Props {
  row: BoardRow;
  online: boolean;
  serverNow: () => number;
}

/**
 * What a supervisor can do to a record: correct it, remove it, or, after a
 * removal, enter the dose again (FR-20, D-077, D-078). Every one needs a
 * reason, and the earlier entries stay.
 */
export function CorrectionPanel({ row, online, serverNow }: Props) {
  // The record that was on screen when the form opened: if someone else changes
  // it meanwhile, nothing is saved over their change.
  const [open, setOpen] = useState<{ mode: Mode; head: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const voided = isVoided(row);
  const head = row.head_record_id;

  if (!head) return null;
  const changed = open !== null && open.head !== head;

  const close = (message: string | null) => {
    setOpen(null);
    setDone(message);
  };

  return (
    <section aria-labelledby="correction-heading" className="mt-4">
      <h2 id="correction-heading" className="text-xl font-semibold">
        {words.title}
      </h2>
      <p>{words.help}</p>
      {done && (
        <p role="status" className="mt-2 font-bold">
          {done}
        </p>
      )}
      {!online && <p className="mt-2 font-bold">{en.doses.sheet.offline}</p>}
      {changed && (
        <p role="alert" className="mt-2 font-bold">
          {words.changedWhileOpen}
        </p>
      )}
      {!open && (
        <div className="mt-3 flex flex-col gap-3">
          <button
            type="button"
            className={bigButton}
            disabled={!online}
            onClick={() => {
              setDone(null);
              setOpen({ mode: "correct", head });
            }}
          >
            {voided ? words.enterAgain : words.correct}
          </button>
          {!voided && (
            <button
              type="button"
              className={`${quietButton} min-h-14`}
              disabled={!online}
              onClick={() => {
                setDone(null);
                setOpen({ mode: "remove", head });
              }}
            >
              {words.remove}
            </button>
          )}
        </div>
      )}
      {open?.mode === "correct" && (
        <EntryForm
          key={open.head}
          row={row}
          head={open.head}
          reentry={voided}
          blocked={!online || changed}
          serverNow={serverNow}
          onSaved={() =>
            close(voided ? words.savedAgain : words.savedCorrection)
          }
          onCancel={() => close(null)}
        />
      )}
      {open?.mode === "remove" && (
        <RemovalForm
          key={open.head}
          doseEventId={row.dose_event_id}
          head={open.head}
          blocked={!online || changed}
          onSaved={() => close(words.savedRemoval)}
          onCancel={() => close(null)}
        />
      )}
    </section>
  );
}

/** One key for one attempt; anything changed makes a new one. */
function useAttemptKey() {
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  return (content: unknown) => {
    const signature = JSON.stringify(content);
    if (attempt.current?.signature !== signature) {
      attempt.current = { signature, key: crypto.randomUUID() };
    }
    return attempt.current.key;
  };
}

function ReasonBox({
  error,
  help,
  props,
}: {
  error: string | undefined;
  help: string;
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement>;
}) {
  return (
    <div>
      <label htmlFor="correction-reason" className="block font-semibold">
        {en.doses.sheet.reasonLabel}
      </label>
      <p id="correction-reason-help" className="text-sm">
        {help}
      </p>
      <textarea
        id="correction-reason"
        rows={3}
        autoComplete="off"
        className={`${field} py-2`}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error
            ? "correction-reason-help correction-reason-error"
            : "correction-reason-help"
        }
        {...props}
      />
      {error && (
        <p id="correction-reason-error" className="font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Failure({ error }: { error: unknown }) {
  return (
    <div role="alert">
      {error ? <p className="font-bold">{correctionProblem(error)}</p> : null}
    </div>
  );
}

function EntryForm({
  row,
  head,
  reentry,
  blocked,
  serverNow,
  onSaved,
  onCancel,
}: {
  row: BoardRow;
  head: string;
  reentry: boolean;
  blocked: boolean;
  serverNow: () => number;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const save = useCorrectRecord();
  const keyFor = useAttemptKey();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<EntryValues>({
    resolver: zodResolver(
      entrySchema({ opensAtMs: Date.parse(row.opens_at), nowMs: serverNow }),
    ),
    // Nothing is filled in: the supervisor says what really happened.
    defaultValues: { outcome: "", quantity: "", happenedAt: "", reason: "" },
  });
  const outcome = useWatch({ control, name: "outcome" });
  const unit =
    (en.prescriptions.units as Record<string, string>)[row.dose_unit] ??
    row.dose_unit;

  const send = (values: EntryValues) => {
    if (blocked || !navigator.onLine) return;
    const content = {
      doseEventId: row.dose_event_id,
      expectedHeadId: head,
      outcome: values.outcome as Outcome,
      quantity: values.outcome === "given" ? values.quantity.trim() : null,
      reason: values.reason,
      reportedAt: new Date(momentToMs(values.happenedAt)!).toISOString(),
    };
    save.mutate(
      { ...content, idempotencyKey: keyFor(content) },
      { onSuccess: onSaved },
    );
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(send)(event)}
      className="mt-3 flex flex-col gap-4"
    >
      <h3 className="text-lg font-bold">
        {reentry ? words.enterAgain : words.correct}
      </h3>
      <p>{en.doses.sheet.sentence}</p>
      <fieldset aria-describedby={errors.outcome ? "outcome-error" : undefined}>
        <legend className="font-semibold">{words.what}</legend>
        {(["given", "skipped", "refused"] as const).map((value) => (
          <label key={value} className="flex min-h-12 items-center gap-3">
            <input
              type="radio"
              value={value}
              className="size-6 accent-accent"
              {...register("outcome")}
            />
            {en.doses.status[value]}
          </label>
        ))}
        {errors.outcome && (
          <p id="outcome-error" className="font-semibold text-danger">
            {errors.outcome.message}
          </p>
        )}
      </fieldset>
      {outcome === "given" && (
        <div>
          <label htmlFor="correction-quantity" className="block font-semibold">
            {`${en.doses.sheet.quantityLabel} (${unit})`}
          </label>
          <p id="correction-quantity-help" className="text-sm">
            {words.planned.replace(
              "<quantity>",
              `${row.planned_quantity} ${unit}`,
            )}
          </p>
          <input
            id="correction-quantity"
            inputMode="decimal"
            autoComplete="off"
            className={field}
            aria-invalid={errors.quantity ? true : undefined}
            aria-describedby={
              errors.quantity
                ? "correction-quantity-help correction-quantity-error"
                : "correction-quantity-help"
            }
            {...register("quantity")}
          />
          {errors.quantity && (
            <p
              id="correction-quantity-error"
              className="font-semibold text-danger"
            >
              {errors.quantity.message}
            </p>
          )}
        </div>
      )}
      <div>
        <label htmlFor="correction-when" className="block font-semibold">
          {en.doses.sheet.happenedLabel}
        </label>
        <p id="correction-when-help" className="text-sm">
          {en.doses.sheet.happenedHelp}
        </p>
        <input
          id="correction-when"
          type="datetime-local"
          className={field}
          aria-invalid={errors.happenedAt ? true : undefined}
          aria-describedby={
            errors.happenedAt
              ? "correction-when-help correction-when-error"
              : "correction-when-help"
          }
          {...register("happenedAt")}
        />
        {errors.happenedAt && (
          <p id="correction-when-error" className="font-semibold text-danger">
            {errors.happenedAt.message}
          </p>
        )}
      </div>
      <ReasonBox
        error={errors.reason?.message}
        help={reentry ? words.whyAgain : words.whyCorrect}
        props={register("reason")}
      />
      <Failure error={save.error} />
      <button
        type="submit"
        className={bigButton}
        disabled={blocked || save.isPending}
      >
        {save.isPending
          ? en.doses.sheet.saving
          : reentry
            ? words.saveAgain
            : words.saveCorrection}
      </button>
      <button
        type="button"
        className={`${textLink} self-start`}
        disabled={save.isPending}
        onClick={onCancel}
      >
        {words.cancel}
      </button>
    </form>
  );
}

function RemovalForm({
  doseEventId,
  head,
  blocked,
  onSaved,
  onCancel,
}: {
  doseEventId: string;
  head: string;
  blocked: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const remove = useRemoveRecord();
  const keyFor = useAttemptKey();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RemovalValues>({
    resolver: zodResolver(removalSchema),
    defaultValues: { reason: "" },
  });

  const send = (values: RemovalValues) => {
    if (blocked || !navigator.onLine) return;
    const content = {
      doseEventId,
      expectedHeadId: head,
      reason: values.reason,
    };
    remove.mutate(
      { ...content, idempotencyKey: keyFor(content) },
      { onSuccess: onSaved },
    );
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(send)(event)}
      className="mt-3 flex flex-col gap-4"
    >
      <h3 className="text-lg font-bold">{words.remove}</h3>
      <p className="font-semibold">{words.removeEffect}</p>
      <ReasonBox
        error={errors.reason?.message}
        help={words.whyRemove}
        props={register("reason")}
      />
      <Failure error={remove.error} />
      <button
        type="submit"
        className={bigButton}
        disabled={blocked || remove.isPending}
      >
        {remove.isPending ? en.doses.sheet.saving : words.yesRemove}
      </button>
      <button
        type="button"
        className={`${textLink} self-start`}
        disabled={remove.isPending}
        onClick={onCancel}
      >
        {words.cancel}
      </button>
    </form>
  );
}
