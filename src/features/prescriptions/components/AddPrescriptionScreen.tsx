import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { en } from "../../../shared/i18n/en";
import { textLink } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import {
  useResidentSummary,
  type ResidentSummary,
} from "../hooks/useResidentSummary";
import { useRoundSlots } from "../hooks/useRoundSlots";
import { useCreatePrescription } from "../hooks/useSavePrescription";
import type { RoundSlot } from "../prescription";
import type { PrescriptionValues } from "../schemas";
import { Detail, LoadProblem } from "./parts";
import { emptyPrescription, PrescriptionForm } from "./PrescriptionForm";
import { PrescriptionReview } from "./PrescriptionReview";

function Entry({
  resident,
  slots,
}: {
  resident: ResidentSummary;
  slots: RoundSlot[];
}) {
  const navigate = useNavigate();
  const create = useCreatePrescription(resident.id);
  // Made when the form opens and reused on every try (API_DOCUMENTATION 1.1).
  const [key] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState(emptyPrescription);
  const [reviewing, setReviewing] = useState(false);
  const detail = `/residents/${resident.id}`;
  const inUse = slots.filter((slot) => slot.active);

  const save = (fields: PrescriptionValues) => {
    if (!navigator.onLine) return;
    create.mutate(
      { fields, key },
      // Replaced, so "back" cannot return to the filled form.
      { onSuccess: () => void navigate(detail, { replace: true }) },
    );
  };

  if (inUse.length === 0) {
    return <p className="py-3">{en.prescriptions.noTimes}</p>;
  }

  return reviewing ? (
    <PrescriptionReview
      values={values}
      slots={inUse}
      error={create.error}
      saving={create.isPending}
      onSave={() => save(values)}
      onChange={() => {
        create.reset();
        setReviewing(false);
      }}
    />
  ) : (
    <PrescriptionForm
      initial={values}
      slots={inUse}
      cancelTo={detail}
      onReview={(next) => {
        setValues(next);
        setReviewing(true);
      }}
    />
  );
}

/** SC-06, adding only. Replacing is T-038 (D-051). */
export function AddPrescriptionScreen() {
  const { residentId = "" } = useParams();
  // Built anew for another resident: what was typed, and the key it would be
  // saved with, must never carry over to someone else.
  return <AddScreen key={residentId} residentId={residentId} />;
}

function AddScreen({ residentId }: { residentId: string }) {
  const resident = useResidentSummary(residentId);
  const slots = useRoundSlots();
  const words = en.prescriptions;

  // Taken once, from readings made for this screen: a later reading must not
  // take the form away with what was typed. The database still checks.
  const [opened, setOpened] = useState<{
    resident: ResidentSummary;
    slots: RoundSlot[];
  } | null>(null);
  if (
    !opened &&
    resident.isFetchedAfterMount &&
    resident.data &&
    slots.isFetchedAfterMount &&
    slots.data
  ) {
    setOpened({ resident: resident.data, slots: slots.data });
  }

  return (
    <Page title={words.addTitle}>
      {opened ? (
        <>
          <dl className="mt-3">
            <Detail
              label={words.resident}
              value={opened.resident.display_name}
            />
          </dl>
          {opened.resident.active ? (
            <Entry resident={opened.resident} slots={opened.slots} />
          ) : (
            <p className="py-3">{words.inactiveResident}</p>
          )}
        </>
      ) : resident.data === null && !resident.isFetching ? (
        <p className="py-3">{en.errors.NOT_FOUND}</p>
      ) : (
        <LoadProblem
          loading={resident.isFetching || slots.isFetching}
          onRetry={() => {
            void resident.refetch();
            void slots.refetch();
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
