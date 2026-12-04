import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import { formatSlotTime } from "../../../shared/lib/time";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import {
  sectionTitle,
  button,
  card,
  cardList,
  quietButton,
} from "../../../shared/ui/classes";
import {
  useAddRoundTime,
  useChangeRoundTime,
  useRoundTimes,
  type RoundTimeRow,
} from "../hooks/useSettings";
import { adminProblem } from "../problem";
import { roundTimeSchema, type RoundTimeValues } from "../schemas";
import { TextField } from "./fields";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Clock } from "lucide-react";

const words = en.admin.slots;

function Failure({ error }: { error: unknown }) {
  return (
    <div role="alert">
      {error ? (
        <p className="font-semibold text-danger">{adminProblem(error)}</p>
      ) : null}
    </div>
  );
}

function RoundTimeForm({
  idPrefix,
  initial,
  canSwitch,
  saving,
  error,
  submit,
  onSubmit,
  onCancel,
}: {
  idPrefix: string;
  initial: RoundTimeValues;
  /** Whether "In use" can be changed: not while adding. */
  canSwitch: boolean;
  saving: boolean;
  error: unknown;
  submit: string;
  onSubmit: (values: RoundTimeValues) => void;
  onCancel: () => void;
}) {
  const online = useOnlineStatus();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RoundTimeValues>({
    resolver: zodResolver(roundTimeSchema),
    defaultValues: initial,
  });

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="mt-3 flex flex-col gap-3"
    >
      <TextField
        id={`${idPrefix}-label`}
        label={words.label}
        error={errors.label?.message}
        {...register("label")}
      />
      <TextField
        id={`${idPrefix}-time`}
        label={words.time}
        type="time"
        error={errors.time?.message}
        {...register("time")}
      />
      <TextField
        id={`${idPrefix}-order`}
        label={words.order}
        help={words.orderHelp}
        inputMode="numeric"
        error={errors.order?.message}
        {...register("order")}
      />
      {canSwitch && (
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            className="size-6 accent-accent"
            {...register("active")}
          />
          {words.inUse}
        </label>
      )}
      <Failure error={error} />
      {!online && <p className="font-semibold">{en.admin.offline}</p>}
      <button type="submit" className={button} disabled={saving || !online}>
        {saving ? en.admin.saving : submit}
      </button>
      <button
        type="button"
        className={quietButton}
        disabled={saving}
        onClick={onCancel}
      >
        {en.admin.cancel}
      </button>
    </form>
  );
}

function Item({ slot }: { slot: RoundTimeRow }) {
  const change = useChangeRoundTime(slot.id);
  const online = useOnlineStatus();
  const [editing, setEditing] = useState(false);
  /** Entries waiting for "yes", because doses are affected. */
  const [asking, setAsking] = useState<RoundTimeValues | null>(null);
  const time = slot.slot_time.slice(0, 5);

  const close = () => {
    change.reset();
    setEditing(false);
    setAsking(null);
  };
  const save = (values: RoundTimeValues) =>
    change.mutate(
      {
        label: values.label,
        time: values.time,
        order: Number(values.order),
        active: values.active,
      },
      { onSuccess: close },
    );

  return (
    <li className={card}>
      <h3 className="font-bold wrap-anywhere">{slot.label}</h3>
      <p>{`${formatSlotTime(slot.slot_time)}, ${slot.active ? words.inUse : words.off}`}</p>
      {!editing && (
        <button
          type="button"
          className={`${quietButton} mt-1`}
          aria-label={`${words.change}: ${slot.label}`}
          onClick={() => setEditing(true)}
        >
          {words.change}
        </button>
      )}
      {editing && (
        // Kept while asking, so that "no" returns to what was typed.
        <div hidden={asking !== null}>
          <RoundTimeForm
            idPrefix={slot.id}
            initial={{
              label: slot.label,
              time,
              order: String(slot.sort_order),
              active: slot.active,
            }}
            canSwitch
            saving={change.isPending}
            error={asking ? null : change.error}
            submit={words.save}
            onCancel={close}
            onSubmit={(values) => {
              change.reset();
              const moves = values.time !== time;
              const off = slot.active && !values.active;
              if (moves || off) setAsking(values);
              else save(values);
            }}
          />
        </div>
      )}
      {asking && (
        <div
          role="group"
          aria-labelledby={`${slot.id}-question`}
          className="mt-2 flex flex-col gap-3 rounded-md border-2 border-ink p-3"
        >
          <p id={`${slot.id}-question`} className="font-bold">
            {asking.active || !slot.active
              ? words.moveQuestion.replace(
                  "<time>",
                  formatSlotTime(`${asking.time}:00`),
                )
              : words.offQuestion}
          </p>
          <p>{words.effect}</p>
          <Failure error={change.error} />
          {!online && <p className="font-semibold">{en.admin.offline}</p>}
          <button
            type="button"
            className={button}
            disabled={change.isPending || !online}
            onClick={() => save(asking)}
          >
            {change.isPending ? en.admin.saving : words.yes}
          </button>
          <button
            type="button"
            className={quietButton}
            disabled={change.isPending}
            onClick={() => {
              change.reset();
              setAsking(null);
            }}
          >
            {words.no}
          </button>
        </div>
      )}
    </li>
  );
}

function Add() {
  const add = useAddRoundTime();
  const [open, setOpen] = useState(false);
  const close = () => {
    add.reset();
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        className={`${button} mt-2`}
        onClick={() => setOpen(true)}
      >
        {words.add}
      </button>
    );
  }
  return (
    <RoundTimeForm
      idPrefix="new"
      initial={{ label: "", time: "", order: "0", active: true }}
      canSwitch={false}
      saving={add.isPending}
      error={add.error}
      submit={words.saveNew}
      onCancel={close}
      onSubmit={(values) =>
        add.mutate(
          {
            label: values.label,
            time: values.time,
            order: Number(values.order),
          },
          { onSuccess: close },
        )
      }
    />
  );
}

/** The round times of SC-10 (FR-31). */
export function RoundTimes() {
  const slots = useRoundTimes();

  return (
    <section aria-labelledby="slots-heading" className="mt-4">
      <h2 id="slots-heading" className={`${sectionTitle}`}>
        {words.title}
      </h2>
      <p>{words.help}</p>
      <Add />
      {slots.data ? (
        slots.data.length === 0 ? (
          <EmptyState icon={Clock} text={words.empty} />
        ) : (
          <ul className={cardList}>
            {slots.data.map((slot) => (
              <Item key={slot.id} slot={slot} />
            ))}
          </ul>
        )
      ) : slots.isPending ? (
        <Skeleton />
      ) : (
        <div className="flex flex-col items-start gap-3 py-2">
          <p role="alert">{words.loadFailed}</p>
          <button
            type="button"
            className={button}
            onClick={() => void slots.refetch()}
          >
            {en.admin.retry}
          </button>
        </div>
      )}
    </section>
  );
}
