import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import {
  sectionTitle,
  button,
  card,
  quietButton,
} from "../../../shared/ui/classes";
import {
  useSaveSettings,
  useSettings,
  type SettingsRow,
} from "../hooks/useSettings";
import { adminProblem } from "../problem";
import { settingsSchema, type SettingsValues } from "../schemas";
import { TextField } from "./fields";
import { Skeleton } from "../../../shared/ui/Skeleton";

const words = en.admin.settings;

const valuesOf = (row: SettingsRow): SettingsValues => ({
  homeName: row.home_name,
  isDemo: row.is_demo,
  early: String(row.early_record_minutes),
  notify: String(row.notify_before_minutes),
  overdue: String(row.overdue_after_minutes),
  missed: String(row.missed_after_minutes),
  lateLimit: String(row.late_entry_limit_hours),
  horizon: String(row.event_horizon_hours),
});

const NUMBERS = [
  ["early", words.early],
  ["notify", words.notify],
  ["overdue", words.overdue],
  ["missed", words.missed],
  ["lateLimit", words.lateLimit],
  ["horizon", words.horizon],
] as const;

function Form({ saved }: { saved: SettingsRow }) {
  const save = useSaveSettings();
  const online = useOnlineStatus();
  const [asking, setAsking] = useState<SettingsValues | null>(null);
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: valuesOf(saved),
  });

  const send = (values: SettingsValues) =>
    save.mutate(
      {
        homeName: values.homeName,
        isDemo: values.isDemo,
        early: Number(values.early),
        notify: Number(values.notify),
        overdue: Number(values.overdue),
        missed: Number(values.missed),
        lateLimit: Number(values.lateLimit),
        horizon: Number(values.horizon),
      },
      {
        onSuccess: () => {
          setAsking(null);
          setDone(true);
        },
      },
    );

  const review = (values: SettingsValues) => {
    save.reset();
    setDone(false);
    const dosesChange =
      Number(values.early) !== saved.early_record_minutes ||
      Number(values.overdue) !== saved.overdue_after_minutes ||
      Number(values.missed) !== saved.missed_after_minutes ||
      Number(values.lateLimit) !== saved.late_entry_limit_hours;
    if (dosesChange) setAsking(values);
    else send(values);
  };

  const failure = (
    <div role="alert">
      {save.error ? (
        <p className="font-semibold text-danger">{adminProblem(save.error)}</p>
      ) : null}
    </div>
  );

  return (
    <>
      <form
        noValidate
        hidden={asking !== null}
        onSubmit={(event) => void handleSubmit(review)(event)}
        className={`${card} mt-3 flex flex-col gap-3`}
      >
        <TextField
          id="homeName"
          label={words.homeName}
          error={errors.homeName?.message}
          {...register("homeName")}
        />
        <label className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            className="size-6 accent-accent"
            {...register("isDemo")}
          />
          {words.isDemo}
        </label>
        {NUMBERS.map(([name, label]) => (
          <TextField
            key={name}
            id={name}
            label={label}
            inputMode="numeric"
            error={errors[name]?.message}
            {...register(name)}
          />
        ))}
        {!asking && failure}
        {done && (
          <p role="status" className="font-bold">
            {words.saved}
          </p>
        )}
        {!online && <p className="font-semibold">{en.admin.offline}</p>}
        <button
          type="submit"
          className={button}
          disabled={save.isPending || !online}
        >
          {save.isPending ? en.admin.saving : words.save}
        </button>
      </form>
      {asking && (
        <div
          role="group"
          aria-labelledby="settings-question"
          className="mt-2 flex flex-col gap-3 rounded-md border-2 border-ink p-3"
        >
          <p id="settings-question" className="font-bold">
            {words.question}
          </p>
          <p>{words.effectTimes}</p>
          <p>{words.effectLate}</p>
          {failure}
          {!online && <p className="font-semibold">{en.admin.offline}</p>}
          <button
            type="button"
            className={button}
            disabled={save.isPending || !online}
            onClick={() => send(asking)}
          >
            {save.isPending ? en.admin.saving : words.yes}
          </button>
          <button
            type="button"
            className={quietButton}
            disabled={save.isPending}
            onClick={() => {
              save.reset();
              setAsking(null);
            }}
          >
            {words.no}
          </button>
        </div>
      )}
    </>
  );
}

/** The home settings of SC-10 (FR-13). */
export function HomeSettings() {
  const settings = useSettings();
  // Taken once: a later reading must not replace what is being typed.
  const [opened, setOpened] = useState<SettingsRow | null>(null);
  if (!opened && settings.isFetchedAfterMount && settings.data) {
    setOpened(settings.data);
  }
  // After a save, what is stored is what the next change is compared with.
  const current = settings.data ?? opened;

  return (
    <section aria-labelledby="settings-heading" className="mt-6">
      <h2 id="settings-heading" className={`${sectionTitle}`}>
        {words.title}
      </h2>
      {opened && current ? (
        <Form saved={current} />
      ) : settings.isFetching ? (
        <Skeleton />
      ) : (
        <div className="flex flex-col items-start gap-3 py-2">
          <p role="alert">{words.loadFailed}</p>
          <button
            type="button"
            className={button}
            onClick={() => void settings.refetch()}
          >
            {en.admin.retry}
          </button>
        </div>
      )}
    </section>
  );
}
