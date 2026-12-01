import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import { databaseTrim } from "../../../shared/lib/database-text";
import {
  button,
  field,
  quietButton,
  textLink,
} from "../../../shared/ui/classes";
import type { BoardRow, Outcome } from "../dose";
import {
  momentToMs,
  sheetSchema,
  whyOf,
  type SheetContext,
  type SheetValues,
} from "../sheet-schema";

const words = en.doses.sheet;

/** What one tap or one saved form asks `record_dose` to record. */
export interface Payload {
  outcome: Outcome;
  /** As typed, for Given; `null` for Skipped and Refused. */
  quantity: string | null;
  reason: string;
  /** When it happened, for a late entry; empty for one made in time. */
  happenedMs: number | null;
}

interface Props {
  row: BoardRow;
  lateEntry: boolean;
  /** The database asked for a reason, so one is needed from now on. */
  forced: boolean;
  /** Whether the dose was read again since this screen opened. */
  fresh: boolean;
  online: boolean;
  pending: boolean;
  serverNow: () => number;
  choice: { outcome: Outcome; asksQuantity: boolean } | null;
  onChoose: (choice: Props["choice"]) => void;
  onSend: (payload: Payload) => void;
}

const bigButton = `${button} min-h-14 w-full text-lg`;

/**
 * Given, Skipped or Refused, once. With nothing else to ask, one tap on Given
 * records it. Skipped, Refused, a different quantity and a late entry first ask
 * for a reason (and, for a late entry, the real time).
 */
export function RecordForm(props: Props) {
  const { row, lateEntry, forced, fresh, online, pending, choice } = props;
  const blocked = pending || !online || !fresh;

  if (choice)
    return (
      <DetailForm key={`${choice.outcome}-${choice.asksQuantity}`} {...props} />
    );

  const quick = !lateEntry && !forced;

  return (
    <div className="mt-4 flex flex-col gap-3">
      <button
        type="button"
        className={bigButton}
        disabled={blocked}
        onClick={() =>
          quick
            ? props.onSend({
                outcome: "given",
                quantity: String(row.planned_quantity),
                reason: "",
                happenedMs: null,
              })
            : props.onChoose({ outcome: "given", asksQuantity: false })
        }
      >
        {pending ? words.saving : words.given}
      </button>
      <button
        type="button"
        className={bigButton}
        disabled={blocked}
        onClick={() =>
          props.onChoose({ outcome: "skipped", asksQuantity: false })
        }
      >
        {words.skipped}
      </button>
      <button
        type="button"
        className={bigButton}
        disabled={blocked}
        onClick={() =>
          props.onChoose({ outcome: "refused", asksQuantity: false })
        }
      >
        {words.refused}
      </button>
      <button
        type="button"
        className={`${quietButton} min-h-14`}
        disabled={blocked}
        onClick={() => props.onChoose({ outcome: "given", asksQuantity: true })}
      >
        {words.differentQuantity}
      </button>
    </div>
  );
}

function DetailForm({
  row,
  lateEntry,
  forced,
  fresh,
  online,
  pending,
  serverNow,
  choice,
  onChoose,
  onSend,
}: Props) {
  const outcome = choice!.outcome;
  const asksQuantity = choice!.asksQuantity;
  const context: SheetContext = {
    outcome,
    planned: row.planned_quantity,
    asksQuantity,
    lateEntry,
    forced,
    opensAtMs: Date.parse(row.opens_at),
    nowMs: serverNow,
  };

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SheetValues>({
    resolver: zodResolver(sheetSchema(context)),
    // The planned quantity is the starting point (FR-17); the reason and the
    // time of a late entry are never filled in for the person.
    defaultValues: {
      quantity: asksQuantity ? String(row.planned_quantity) : "",
      reason: "",
      happenedAt: "",
    },
  });
  const quantity = useWatch({ control, name: "quantity" });
  const why = whyOf(context, quantity);
  const blocked = pending || !online || !fresh;

  const send = (values: SheetValues) =>
    onSend({
      outcome,
      quantity:
        outcome === "given"
          ? asksQuantity
            ? databaseTrim(values.quantity)
            : String(row.planned_quantity)
          : null,
      reason: why ? values.reason : "",
      happenedMs: lateEntry ? momentToMs(values.happenedAt) : null,
    });

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(send)(event)}
      className="mt-4 flex flex-col gap-4"
    >
      <h2 className="text-xl font-semibold">{words[outcome]}</h2>

      {asksQuantity && (
        <div>
          <label htmlFor="quantity" className="block font-semibold">
            {words.quantityLabel}
          </label>
          <input
            id="quantity"
            inputMode="decimal"
            autoComplete="off"
            className={field}
            aria-invalid={errors.quantity ? true : undefined}
            aria-describedby={errors.quantity ? "quantity-error" : undefined}
            {...register("quantity")}
          />
          {errors.quantity && (
            <p id="quantity-error" className="font-semibold text-danger">
              {errors.quantity.message}
            </p>
          )}
        </div>
      )}

      {why && (
        <div>
          <label htmlFor="reason" className="block font-semibold">
            {words.reasonLabel}
          </label>
          <p id="reason-help" className="text-sm">
            {words.why[why]}
          </p>
          <textarea
            id="reason"
            rows={3}
            autoComplete="off"
            className={`${field} py-2`}
            aria-invalid={errors.reason ? true : undefined}
            aria-describedby={
              errors.reason ? "reason-help reason-error" : "reason-help"
            }
            {...register("reason")}
          />
          {errors.reason && (
            <p id="reason-error" className="font-semibold text-danger">
              {errors.reason.message}
            </p>
          )}
        </div>
      )}

      {lateEntry && (
        <div>
          <label htmlFor="happenedAt" className="block font-semibold">
            {words.happenedLabel}
          </label>
          <p id="happened-help" className="text-sm">
            {words.happenedHelp}
          </p>
          <input
            id="happenedAt"
            type="datetime-local"
            className={field}
            aria-invalid={errors.happenedAt ? true : undefined}
            aria-describedby={
              errors.happenedAt
                ? "happened-help happened-error"
                : "happened-help"
            }
            {...register("happenedAt")}
          />
          {errors.happenedAt && (
            <p id="happened-error" className="font-semibold text-danger">
              {errors.happenedAt.message}
            </p>
          )}
        </div>
      )}

      <button type="submit" className={bigButton} disabled={blocked}>
        {pending ? words.saving : words.saveAs[outcome]}
      </button>
      <button
        type="button"
        className={`${textLink} self-start`}
        disabled={pending}
        onClick={() => onChoose(null)}
      >
        {words.change}
      </button>
    </form>
  );
}
