import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { en } from "../../../shared/i18n/en";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import {
  sectionTitle,
  button,
  card,
  cardList,
  field,
  quietButton,
} from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useAuth } from "../../auth";
import {
  useCreateStaff,
  useSetStaffActive,
  useStaffList,
  type StaffRow,
} from "../hooks/useStaff";
import { staffProblem } from "../problem";
import { staffSchema, type StaffValues } from "../schemas";
import { TextField } from "./fields";
import { Skeleton } from "../../../shared/ui/Skeleton";

const words = en.admin.staff;

interface Created {
  name: string;
  email: string;
  password: string;
}

/** The temporary password, shown once. It is nowhere else and not kept. */
function Handover({
  created,
  onDone,
}: {
  created: Created;
  onDone: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <section
      aria-labelledby="created-heading"
      className="mt-3 flex flex-col gap-3 rounded-xl border-2 border-ink bg-surface p-4"
    >
      <h2
        id="created-heading"
        ref={heading}
        tabIndex={-1}
        className="text-lg font-bold wrap-anywhere"
      >
        {words.created.replace("<name>", () => created.name)}
      </h2>
      <p className="wrap-anywhere">{`${words.email}: ${created.email}`}</p>
      <p>{words.temporary}</p>
      <p className="font-mono text-xl font-bold break-all">
        {created.password}
      </p>
      <p className="font-semibold">{words.once}</p>
      <button type="button" className={button} onClick={onDone}>
        {words.done}
      </button>
    </section>
  );
}

function AddForm({
  onCreated,
  onCancel,
}: {
  onCreated: (created: Created) => void;
  onCancel: () => void;
}) {
  const create = useCreateStaff();
  const online = useOnlineStatus();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StaffValues>({
    resolver: zodResolver(staffSchema),
    // No role is chosen for the admin.
    defaultValues: { fullName: "", email: "", role: "" },
  });

  const send = (values: StaffValues) => {
    if (!navigator.onLine) return;
    const email = values.email.trim();
    create.mutate(
      { fullName: values.fullName, email, role: values.role },
      {
        onSuccess: (result) =>
          onCreated({
            name: values.fullName.trim(),
            email,
            password: result.temporaryPassword,
          }),
      },
    );
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(send)(event)}
      className={`${card} mt-3 flex flex-col gap-3`}
    >
      <TextField
        id="fullName"
        label={words.name}
        error={errors.fullName?.message}
        {...register("fullName")}
      />
      <TextField
        id="email"
        label={words.email}
        type="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <div>
        <label htmlFor="role" className="block font-semibold">
          {words.role}
        </label>
        <p id="role-help" className="text-sm">
          {words.roleHelp}
        </p>
        <select
          id="role"
          className={field}
          aria-invalid={errors.role ? true : undefined}
          aria-describedby={errors.role ? "role-help role-error" : "role-help"}
          {...register("role")}
        >
          <option value="">{words.chooseRole}</option>
          {(["caregiver", "supervisor", "admin"] as const).map((role) => (
            <option key={role} value={role}>
              {words.roles[role]}
            </option>
          ))}
        </select>
        {errors.role && (
          <p id="role-error" className="font-semibold text-danger">
            {errors.role.message}
          </p>
        )}
      </div>
      <div role="alert">
        {create.error && (
          <p className="font-semibold text-danger">
            {staffProblem(create.error)}
          </p>
        )}
      </div>
      {!online && <p className="font-semibold">{en.admin.offline}</p>}
      <button
        type="submit"
        className={button}
        disabled={create.isPending || !online}
      >
        {create.isPending ? en.admin.saving : words.create}
      </button>
      <button
        type="button"
        className={quietButton}
        disabled={create.isPending}
        onClick={onCancel}
      >
        {en.admin.cancel}
      </button>
    </form>
  );
}

function Item({ person, self }: { person: StaffRow; self: boolean }) {
  const change = useSetStaffActive(person.id);
  const online = useOnlineStatus();
  const [asking, setAsking] = useState(false);
  const action = person.active ? words.deactivate : words.reactivate;

  return (
    <li className={card}>
      <h3 className="font-bold wrap-anywhere">{person.full_name}</h3>
      <p>
        {`${words.roles[person.role]}, ${person.active ? words.active : words.inactive}`}
      </p>
      {person.active && person.must_change_password && (
        <p className="text-sm">{words.temporaryStill}</p>
      )}
      {self ? (
        <p className="text-sm">{words.you}</p>
      ) : !asking ? (
        <button
          type="button"
          className={`${quietButton} mt-1`}
          aria-label={`${action}: ${person.full_name}`}
          onClick={() => {
            change.reset();
            setAsking(true);
          }}
        >
          {action}
        </button>
      ) : (
        <div
          role="group"
          aria-labelledby={`${person.id}-question`}
          className="mt-2 flex flex-col gap-3 rounded-md border-2 border-ink p-3"
        >
          <p id={`${person.id}-question`} className="font-semibold">
            {person.active
              ? words.deactivateQuestion
              : words.reactivateQuestion}
          </p>
          <div role="alert">
            {change.error && (
              <p className="font-semibold text-danger">
                {staffProblem(change.error)}
              </p>
            )}
          </div>
          {!online && <p className="font-semibold">{en.admin.offline}</p>}
          <button
            type="button"
            className={button}
            disabled={change.isPending || !online}
            onClick={() =>
              change.mutate(!person.active, {
                onSuccess: () => setAsking(false),
              })
            }
          >
            {change.isPending
              ? en.admin.saving
              : person.active
                ? words.yesDeactivate
                : words.yesReactivate}
          </button>
          <button
            type="button"
            className={quietButton}
            disabled={change.isPending}
            onClick={() => setAsking(false)}
          >
            {en.admin.cancel}
          </button>
        </div>
      )}
    </li>
  );
}

/** SC-09: the staff of the home, for the admin (FR-03). Nobody is deleted. */
export function StaffScreen() {
  const staff = useStaffList();
  const { auth } = useAuth();
  const me = auth.status === "signed-in" ? auth.userId : null;
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  return (
    <Page title={en.screens.staff}>
      {created ? (
        <Handover created={created} onDone={() => setCreated(null)} />
      ) : adding ? (
        <AddForm
          onCancel={() => setAdding(false)}
          onCreated={(result) => {
            setAdding(false);
            setCreated(result);
          }}
        />
      ) : (
        <button
          type="button"
          className={`${button} mt-3`}
          onClick={() => setAdding(true)}
        >
          {words.add}
        </button>
      )}
      <h2 className={`mt-4 ${sectionTitle}`}>{words.listTitle}</h2>
      <p className="text-sm">{words.help}</p>
      {staff.data ? (
        <ul className={cardList}>
          {staff.data.map((person) => (
            <Item key={person.id} person={person} self={person.id === me} />
          ))}
        </ul>
      ) : staff.isPending ? (
        <Skeleton />
      ) : (
        <div className="flex flex-col items-start gap-3 py-2">
          <p role="alert">{words.loadFailed}</p>
          <button
            type="button"
            className={button}
            onClick={() => void staff.refetch()}
          >
            {en.admin.retry}
          </button>
        </div>
      )}
    </Page>
  );
}
