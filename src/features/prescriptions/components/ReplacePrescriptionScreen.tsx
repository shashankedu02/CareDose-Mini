import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { en } from "../../../shared/i18n/en";
import { formatDate, formatTime, todayInIndia } from "../../../shared/lib/time";
import { button, textLink } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useOldDoses } from "../hooks/useOldDoses";
import { usePrescriptions } from "../hooks/usePrescriptions";
import {
  useResidentSummary,
  type ResidentSummary,
} from "../hooks/useResidentSummary";
import { useRoundSlots } from "../hooks/useRoundSlots";
import { useCreatePrescription } from "../hooks/useSavePrescription";
import type { Prescription, RoundSlot } from "../prescription";
import { canReplace, earlierStopOf, type OldDose } from "../replace";
import { replaceProblem } from "../replace-problem";
import { replacementSchema, type PrescriptionValues } from "../schemas";
import { slotNames } from "../slot-names";
import { Detail, LoadProblem } from "./parts";
import { emptyPrescription, PrescriptionForm } from "./PrescriptionForm";
import { PrescriptionReview } from "./PrescriptionReview";

const words = en.prescriptions;
const text = words.replace;

/** The old prescription as it was saved, to read beside the new entries. */
function OldPrescription({
  old,
  slots,
}: {
  old: Prescription;
  slots: RoundSlot[];
}) {
  const optional = (value: string | null) => value ?? words.notEntered;
  return (
    <section
      aria-labelledby="old-heading"
      className="mt-3 rounded-md border-2 border-ink p-3"
    >
      <h2 id="old-heading" className="text-lg font-bold">
        {text.oldTitle}
      </h2>
      <dl className="mt-1 flex flex-col gap-2">
        <Detail label={words.medicine} value={old.medicine_name} />
        <Detail label={words.strength} value={optional(old.strength_text)} />
        <Detail label={words.quantity} value={String(old.dose_quantity)} />
        <Detail label={words.unit} value={words.units[old.dose_unit]} />
        <Detail
          label={words.times}
          value={slotNames(
            old.prescription_slots.map((link) => link.round_slot_id),
            slots,
          )}
        />
        <Detail label={words.note} value={optional(old.instruction_note)} />
        <Detail label={words.doctor} value={old.doctor_name} />
        <Detail label={words.notedOn} value={formatDate(old.prescribed_on)} />
        <Detail label={words.startDate} value={formatDate(old.start_date)} />
        <Detail
          label={words.endDate}
          value={old.end_date ? formatDate(old.end_date) : words.notEntered}
        />
        {old.stop_effective_on && (
          <Detail
            label={words.stopFrom}
            value={formatDate(old.stop_effective_on)}
          />
        )}
      </dl>
    </section>
  );
}

function DoseList({ doses, empty }: { doses: OldDose[]; empty: string }) {
  if (doses.length === 0) return <p>{empty}</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {doses.map((dose) => {
        const unit =
          words.units[dose.dose_unit as keyof typeof words.units] ??
          dose.dose_unit;
        const status =
          dose.effective_state === "recorded"
            ? en.doses.status[dose.outcome ?? "recorded"]
            : en.doses.status[dose.effective_state];
        return (
          <li key={dose.dose_event_id} className="py-1 wrap-anywhere">
            {`${formatDate(dose.local_date)}, ${dose.slot_label}, ${formatTime(dose.scheduled_at)}: ${dose.planned_quantity} ${unit}. ${status}`}
            {dose.has_voided_record && dose.effective_state !== "recorded" && (
              <span className="block text-sm">{en.doses.voided}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Review({
  resident,
  old,
  slots,
  values,
  saveKey,
  onChange,
}: {
  resident: ResidentSummary;
  old: Prescription;
  slots: RoundSlot[];
  values: PrescriptionValues;
  saveKey: string;
  onChange: () => void;
}) {
  const navigate = useNavigate();
  const create = useCreatePrescription(resident.id, old.id);
  const doses = useOldDoses(old.id, values.startDate);
  // Never saved without the current list of what it will cancel on screen.
  const known = Boolean(doses.data) && !doses.isError;
  const date = formatDate(values.startDate);

  const save = () => {
    if (!navigator.onLine || !known) return;
    create.mutate(
      { fields: values, key: saveKey },
      {
        onSuccess: () =>
          void navigate(`/residents/${resident.id}`, { replace: true }),
      },
    );
  };

  return (
    <PrescriptionReview
      values={values}
      slots={slots}
      error={create.error}
      saving={create.isPending}
      onSave={save}
      onChange={onChange}
      saveLabel={text.save}
      blocked={!known}
      failure={
        <div role="alert">
          {create.error && (
            <p className="font-semibold text-danger">
              {replaceProblem(create.error)}
            </p>
          )}
        </div>
      }
    >
      <section
        aria-labelledby="effect-heading"
        className="flex flex-col gap-2 rounded-md border-2 border-ink p-3"
      >
        <h2 id="effect-heading" className="text-lg font-bold">
          {text.effectTitle}
        </h2>
        <p className="font-bold wrap-anywhere">
          {text.stopsOn
            .replace("<medicine>", () => old.medicine_name)
            .replace("<date>", date)}
        </p>
        {doses.isPending && <p role="status">{text.checking}</p>}
        {doses.isError && (
          <div className="flex flex-col items-start gap-2">
            <p role="alert" className="font-semibold">
              {text.dosesFailed}
            </p>
            <button
              type="button"
              className={button}
              onClick={() => void doses.refetch()}
            >
              {words.retry}
            </button>
          </div>
        )}
        {known && doses.data && (
          <>
            <h3 className="font-bold">
              {`${text.cancelledTitle}: ${doses.data.cancelled.length}`}
            </h3>
            <p className="text-sm">{text.cancelledHelp}</p>
            <DoseList doses={doses.data.cancelled} empty={text.cancelledNone} />
            <h3 className="font-bold">
              {`${text.staysTitle}: ${doses.data.stays.length}`}
            </h3>
            <p className="text-sm">{text.staysHelp}</p>
            <DoseList doses={doses.data.stays} empty={text.staysNone} />
            <p className="text-sm">{text.noSecond}</p>
            <p className="text-sm">
              {text.listLimit.replace(
                "<time>",
                formatTime(doses.data.serverNow),
              )}
            </p>
          </>
        )}
        <p className="font-bold">{text.newStarts.replace("<date>", date)}</p>
      </section>
    </PrescriptionReview>
  );
}

interface Opened {
  resident: ResidentSummary;
  slots: RoundSlot[];
  old: Prescription;
  all: Prescription[];
}

function Entry({ resident, slots, old, all }: Opened) {
  const today = todayInIndia();
  // Made when the form opens and reused on every try (API_DOCUMENTATION 1.1).
  const [key] = useState(() => crypto.randomUUID());
  // Nothing is copied from the old prescription (D-075): only the date.
  const [values, setValues] = useState<PrescriptionValues>(() => ({
    ...emptyPrescription,
    startDate: today,
  }));
  const [reviewing, setReviewing] = useState(false);
  const [schema] = useState(() =>
    replacementSchema(old.stop_effective_on, earlierStopOf(old, all)),
  );
  const inUse = slots.filter((slot) => slot.active);

  if (!resident.active) {
    return <p className="py-3">{words.inactiveResident}</p>;
  }
  if (!canReplace(old, all, today)) {
    return <p className="py-3">{text.inactive}</p>;
  }
  if (inUse.length === 0) return <p className="py-3">{words.noTimes}</p>;

  if (reviewing) {
    return (
      <Review
        resident={resident}
        old={old}
        slots={inUse}
        values={values}
        saveKey={key}
        onChange={() => setReviewing(false)}
      />
    );
  }

  return (
    <>
      <OldPrescription old={old} slots={slots} />
      <h2 className="mt-4 text-lg font-bold">{text.newTitle}</h2>
      <p>{text.newHelp}</p>
      <PrescriptionForm
        initial={values}
        slots={inUse}
        schema={schema}
        cancelTo={`/residents/${resident.id}`}
        onReview={(next) => {
          setValues(next);
          setReviewing(true);
        }}
      />
    </>
  );
}

/** SC-06, replacing one prescription (T-038, D-075). Supervisors only. */
export function ReplacePrescriptionScreen() {
  const { residentId = "", prescriptionId = "" } = useParams();
  // Built anew for another one: nothing typed may carry over.
  return (
    <Screen
      key={`${residentId}/${prescriptionId}`}
      residentId={residentId}
      prescriptionId={prescriptionId}
    />
  );
}

function Screen({
  residentId,
  prescriptionId,
}: {
  residentId: string;
  prescriptionId: string;
}) {
  const resident = useResidentSummary(residentId);
  const slots = useRoundSlots();
  const prescriptions = usePrescriptions(residentId);

  // Taken once, from readings made for this screen: a later reading must not
  // take the form away with what was typed. The database still checks.
  const [opened, setOpened] = useState<Opened | null>(null);
  const old = prescriptions.data?.find((item) => item.id === prescriptionId);
  if (
    !opened &&
    resident.isFetchedAfterMount &&
    resident.data &&
    slots.isFetchedAfterMount &&
    slots.data &&
    prescriptions.isFetchedAfterMount &&
    prescriptions.data &&
    old
  ) {
    setOpened({
      resident: resident.data,
      slots: slots.data,
      old,
      all: prescriptions.data,
    });
  }

  const reading =
    resident.isFetching || slots.isFetching || prescriptions.isFetching;
  const missing =
    !reading &&
    (resident.data === null || (prescriptions.data !== undefined && !old));

  return (
    <Page title={text.title}>
      {opened ? (
        <>
          <dl className="mt-3">
            <Detail
              label={words.resident}
              value={opened.resident.display_name}
            />
          </dl>
          <Entry {...opened} />
        </>
      ) : missing ? (
        <p className="py-3">{en.errors.NOT_FOUND}</p>
      ) : (
        <LoadProblem
          loading={reading}
          onRetry={() => {
            void resident.refetch();
            void slots.refetch();
            void prescriptions.refetch();
          }}
        />
      )}
      <p className="mt-4">
        <Link to={`/residents/${residentId}`} className={textLink}>
          {words.back}
        </Link>
      </p>
    </Page>
  );
}
