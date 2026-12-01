import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { en } from "../../../shared/i18n/en";
import { databaseTrim } from "../../../shared/lib/database-text";
import { formatDate, todayInIndia } from "../../../shared/lib/time";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import {
  button,
  field,
  quietButton,
  textLink,
} from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { usePrescriptions } from "../hooks/usePrescriptions";
import { useResidentSummary } from "../hooks/useResidentSummary";
import { useStopPrescription } from "../hooks/useSavePrescription";
import { canStop, type Prescription } from "../prescription";
import { stopSchema, type StopValues } from "../schemas";
import { Detail, LoadProblem, SaveFailure } from "./parts";

function StopForm({ prescription }: { prescription: Prescription }) {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const stop = useStopPrescription(prescription.id);
  const words = en.prescriptions;
  const currentStop = prescription.stop_effective_on;
  const detail = `/residents/${prescription.resident_id}`;
  const [asking, setAsking] = useState<StopValues | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const proceed = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StopValues>({
    resolver: zodResolver(stopSchema(currentStop)),
    // No date is filled in for the supervisor (D-048).
    defaultValues: { effectiveOn: "", reason: "" },
  });

  // The form and the question replace each other, so focus moves with them.
  useEffect(() => {
    if (asking) cancel.current?.focus();
    else if (wasAsking.current) proceed.current?.focus();
    wasAsking.current = asking !== null;
  }, [asking]);

  const send = (values: StopValues) => {
    if (!navigator.onLine) return;
    stop.mutate(values, {
      onSuccess: () => void navigate(detail, { replace: true }),
    });
  };

  const dateError = errors.effectiveOn?.message;
  const reasonError = errors.reason?.message;

  return (
    <>
      {/* Outside the form, so it is also there while the supervisor confirms. */}
      <p className="mt-4 max-w-sm font-semibold">{words.stopEffect}</p>
      {/* Hidden, not removed, while asking: what was typed stays. */}
      <form
        noValidate
        hidden={asking !== null}
        onSubmit={(event) =>
          void handleSubmit((values) => {
            stop.reset();
            setAsking(values);
          })(event)
        }
        className="mt-4 flex max-w-sm flex-col gap-4"
      >
        <div>
          <label htmlFor="effectiveOn" className="block font-semibold">
            {words.stopDate}
          </label>
          <p id="effectiveOn-help" className="text-sm">
            {currentStop ? words.stopDateEarlierHelp : words.stopDateHelp}
          </p>
          <input
            id="effectiveOn"
            type="date"
            className={field}
            aria-invalid={dateError ? true : undefined}
            aria-describedby={
              dateError
                ? "effectiveOn-help effectiveOn-error"
                : "effectiveOn-help"
            }
            {...register("effectiveOn")}
          />
          {dateError && (
            <p id="effectiveOn-error" className="font-semibold text-danger">
              {dateError}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="reason" className="block font-semibold">
            {words.reason}
          </label>
          <p id="reason-help" className="text-sm">
            {words.reasonHelp}
          </p>
          <textarea
            id="reason"
            rows={3}
            autoComplete="off"
            className={`${field} py-2`}
            aria-invalid={reasonError ? true : undefined}
            aria-describedby={
              reasonError ? "reason-help reason-error" : "reason-help"
            }
            {...register("reason")}
          />
          {reasonError && (
            <p id="reason-error" className="font-semibold text-danger">
              {reasonError}
            </p>
          )}
        </div>
        <button ref={proceed} type="submit" className={button}>
          {words.continue}
        </button>
        <Link to={detail} className={`${textLink} self-start`}>
          {words.cancel}
        </Link>
      </form>

      {asking && (
        <div
          role="group"
          aria-labelledby="stop-question"
          className="mt-4 flex max-w-sm flex-col gap-3 rounded-md border-2 border-ink p-3"
        >
          <p id="stop-question" className="font-semibold">
            {words.confirmStop}
          </p>
          <dl className="flex flex-col gap-2">
            <Detail
              label={words.stopDate}
              value={formatDate(asking.effectiveOn)}
            />
            <Detail label={words.reason} value={databaseTrim(asking.reason)} />
          </dl>
          <SaveFailure error={stop.error} />
          {!online && <p className="font-semibold">{words.offlineSave}</p>}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={button}
              disabled={stop.isPending || !online}
              onClick={() => send(asking)}
            >
              {stop.isPending ? words.saving : words.yesStop}
            </button>
            <button
              ref={cancel}
              type="button"
              className={quietButton}
              disabled={stop.isPending}
              onClick={() => setAsking(null)}
            >
              {words.cancel}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function StopPrescriptionScreen() {
  const { residentId = "", prescriptionId = "" } = useParams();
  // Built anew for another address: what this screen took once, and what was
  // typed, must never carry over to another prescription.
  return (
    <StopScreen
      key={`${residentId}/${prescriptionId}`}
      residentId={residentId}
      prescriptionId={prescriptionId}
    />
  );
}

function StopScreen({
  residentId,
  prescriptionId,
}: {
  residentId: string;
  prescriptionId: string;
}) {
  const resident = useResidentSummary(residentId);
  const prescriptions = usePrescriptions(residentId);
  const words = en.prescriptions;
  const found = prescriptions.data?.find((item) => item.id === prescriptionId);

  // Taken once, from a reading made for this screen. After a failed save the
  // list is read again; that must not take away the message on this screen.
  const [opened, setOpened] = useState<Prescription | null>(null);
  if (!opened && prescriptions.isFetchedAfterMount && found) {
    setOpened(found);
  }

  return (
    <Page title={words.stopTitle}>
      {opened && resident.data ? (
        <>
          <dl className="mt-3 flex flex-col gap-2">
            <Detail label={words.resident} value={resident.data.display_name} />
            <Detail label={words.medicine} value={opened.medicine_name} />
            <Detail
              label={words.quantity}
              value={`${opened.dose_quantity} (${words.units[opened.dose_unit]})`}
            />
            <Detail
              label={words.startDate}
              value={formatDate(opened.start_date)}
            />
            {opened.end_date && (
              <Detail
                label={words.endDate}
                value={formatDate(opened.end_date)}
              />
            )}
            {opened.stop_effective_on && (
              <Detail
                label={words.stopFrom}
                value={formatDate(opened.stop_effective_on)}
              />
            )}
          </dl>
          {canStop(opened, todayInIndia()) ? (
            <StopForm prescription={opened} />
          ) : (
            <p className="py-3">{en.errors.PRESCRIPTION_INACTIVE}</p>
          )}
        </>
      ) : prescriptions.data && !found && !prescriptions.isFetching ? (
        <p className="py-3">{en.errors.NOT_FOUND}</p>
      ) : (
        <LoadProblem
          loading={prescriptions.isFetching || resident.isFetching}
          onRetry={() => {
            void prescriptions.refetch();
            void resident.refetch();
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
