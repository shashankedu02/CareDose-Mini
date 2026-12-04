import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { formatDate, todayInIndia } from "../../../shared/lib/time";
import {
  sectionTitle,
  card,
  linkButton,
  textLink,
} from "../../../shared/ui/classes";
import { usePrescriptions } from "../hooks/usePrescriptions";
import { useRoundSlots } from "../hooks/useRoundSlots";
import {
  canStop,
  isAwaitingConfirmation,
  type Prescription,
  type RoundSlot,
} from "../prescription";
import { canReplace } from "../replace";
import { slotNames } from "../slot-names";
import { ConfirmPrescription } from "./ConfirmPrescription";
import { Detail, LoadProblem } from "./parts";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Pill } from "lucide-react";

interface Props {
  residentId: string;
  residentActive: boolean;
  /** Supervisors add and stop; caregivers read (D-048). */
  manages: boolean;
}

function Item({
  prescription,
  slots,
  manages,
  residentActive,
  replaceable,
}: {
  prescription: Prescription;
  slots: RoundSlot[];
  manages: boolean;
  residentActive: boolean;
  /** Whether a new prescription can take its place (D-049, D-054). */
  replaceable: boolean;
}) {
  const words = en.prescriptions;
  const stopped = prescription.status === "stopped";
  const action = stopped ? words.stopEarlier : words.stop;
  const awaiting = isAwaitingConfirmation(prescription, todayInIndia());

  return (
    <li className={card}>
      <h4 className="text-lg font-semibold wrap-anywhere">
        {prescription.medicine_name}
      </h4>
      {awaiting && (
        <div className="mt-1 rounded-md border-2 border-ink p-2">
          <p className="font-bold">{words.awaiting}</p>
          <p>{words.awaitingHelp}</p>
          {manages && !residentActive && <p>{words.reactivateFirst}</p>}
        </div>
      )}
      <dl className="mt-1 flex flex-col gap-2">
        {stopped && prescription.stop_effective_on && (
          <>
            <Detail
              label={words.stopFrom}
              value={formatDate(prescription.stop_effective_on)}
            />
            <Detail
              label={words.stopReason}
              value={prescription.stop_reason ?? words.notEntered}
            />
          </>
        )}
        <Detail
          label={words.strength}
          value={prescription.strength_text ?? words.notEntered}
        />
        <Detail
          label={words.quantity}
          value={String(prescription.dose_quantity)}
        />
        <Detail
          label={words.unit}
          value={words.units[prescription.dose_unit]}
        />
        <Detail
          label={words.times}
          value={slotNames(
            prescription.prescription_slots.map((link) => link.round_slot_id),
            slots,
          )}
        />
        <Detail
          label={words.note}
          value={prescription.instruction_note ?? words.notEntered}
        />
        <Detail label={words.doctor} value={prescription.doctor_name} />
        <Detail
          label={words.notedOn}
          value={formatDate(prescription.prescribed_on)}
        />
        <Detail
          label={words.startDate}
          value={formatDate(prescription.start_date)}
        />
        <Detail
          label={words.endDate}
          value={
            prescription.end_date
              ? formatDate(prescription.end_date)
              : words.notEntered
          }
        />
      </dl>
      {/* After the entries, so that they are read before confirming. */}
      {awaiting && manages && residentActive && (
        <ConfirmPrescription prescription={prescription} />
      )}
      {manages && canStop(prescription, todayInIndia()) && (
        <Link
          to={`/residents/${prescription.resident_id}/prescriptions/${prescription.id}/stop`}
          className={`${textLink} mt-1`}
          aria-label={`${action}: ${prescription.medicine_name}`}
        >
          {action}
        </Link>
      )}
      {manages && residentActive && replaceable && (
        <Link
          to={`/residents/${prescription.resident_id}/prescriptions/${prescription.id}/replace`}
          className={`${textLink} mt-1 ml-4`}
          aria-label={`${words.replace.action}: ${prescription.medicine_name}`}
        >
          {words.replace.action}
        </Link>
      )}
    </li>
  );
}

/** The prescriptions part of SC-05: active ones first, then stopped ones. */
export function PrescriptionSection({
  residentId,
  residentActive,
  manages,
}: Props) {
  const prescriptions = usePrescriptions(residentId);
  const slots = useRoundSlots();
  const words = en.prescriptions;

  const group = (title: string, status: Prescription["status"]) => {
    const items =
      prescriptions.data?.filter((item) => item.status === status) ?? [];
    if (items.length === 0) return null;
    return (
      <>
        <h3 className="mt-3 font-bold">{title}</h3>
        <ul className="mt-2 flex flex-col gap-3">
          {items.map((item) => (
            <Item
              key={item.id}
              prescription={item}
              slots={slots.data ?? []}
              manages={manages}
              residentActive={residentActive}
              replaceable={canReplace(
                item,
                prescriptions.data ?? [],
                todayInIndia(),
              )}
            />
          ))}
        </ul>
      </>
    );
  };

  return (
    <section aria-labelledby="prescriptions-heading" className="mt-6">
      <h2 id="prescriptions-heading" className={`${sectionTitle}`}>
        {words.title}
      </h2>
      {manages && residentActive && (
        <Link
          to={`/residents/${residentId}/prescriptions/new`}
          className={`${linkButton} mt-2`}
        >
          {words.add}
        </Link>
      )}
      {!prescriptions.data || !slots.data ? (
        <LoadProblem
          loading={prescriptions.isFetching || slots.isFetching}
          onRetry={() => {
            void prescriptions.refetch();
            void slots.refetch();
          }}
        />
      ) : prescriptions.data.length === 0 ? (
        <EmptyState icon={Pill} text={words.empty} />
      ) : (
        <>
          {group(words.activeGroup, "active")}
          {group(words.stoppedGroup, "stopped")}
        </>
      )}
    </section>
  );
}
