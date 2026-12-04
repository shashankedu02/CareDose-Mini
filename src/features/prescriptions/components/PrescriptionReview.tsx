import { useEffect, useRef, type ReactNode } from "react";
import { en } from "../../../shared/i18n/en";
import { databaseTrim } from "../../../shared/lib/database-text";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { formatDate } from "../../../shared/lib/time";
import { button, quietButton } from "../../../shared/ui/classes";
import type { RoundSlot, Unit } from "../prescription";
import type { PrescriptionValues } from "../schemas";
import { slotNames } from "../slot-names";
import { Detail, SaveFailure } from "./parts";

interface Props {
  values: PrescriptionValues;
  slots: RoundSlot[];
  error: unknown;
  saving: boolean;
  onSave: () => void;
  onChange: () => void;
  /** What else must be read before saving. */
  children?: ReactNode;
  saveLabel?: string;
  /** Saving is not offered while this is true. */
  blocked?: boolean;
  /** Said instead of the usual message when a save fails. */
  failure?: ReactNode;
}

/**
 * Every entry, to compare with the doctor's note before saving, because a
 * saved prescription cannot be edited (D-048).
 */
export function PrescriptionReview({
  values,
  slots,
  error,
  saving,
  onSave,
  onChange,
  children,
  saveLabel,
  blocked = false,
  failure,
}: Props) {
  const online = useOnlineStatus();
  const words = en.prescriptions;
  const heading = useRef<HTMLHeadingElement>(null);
  // The form is gone, so move focus to what replaced it.
  useEffect(() => heading.current?.focus(), []);

  const typed = (value: string) => databaseTrim(value) || words.notEntered;
  const date = (value: string) =>
    value ? formatDate(value) : words.notEntered;

  return (
    <div className="mt-4 flex max-w-sm flex-col gap-4">
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">
          {words.reviewTitle}
        </h2>
        <p>{words.reviewHelp}</p>
      </div>
      <dl className="flex flex-col gap-2 rounded-md border-2 border-ink p-3">
        <Detail label={words.medicine} value={typed(values.medicineName)} />
        <Detail label={words.strength} value={typed(values.strengthText)} />
        {/* Shown exactly as it will be sent. */}
        <Detail label={words.quantity} value={typed(values.quantity)} />
        <Detail label={words.unit} value={words.units[values.unit as Unit]} />
        <Detail label={words.note} value={typed(values.instructionNote)} />
        <Detail label={words.doctor} value={typed(values.doctorName)} />
        <Detail label={words.notedOn} value={date(values.prescribedOn)} />
        <Detail label={words.startDate} value={date(values.startDate)} />
        <Detail label={words.endDate} value={date(values.endDate)} />
        <Detail label={words.times} value={slotNames(values.slotIds, slots)} />
      </dl>
      <p className="text-sm">{words.pastTimes}</p>

      {children}

      {failure ?? <SaveFailure error={error} />}
      {!online && <p className="font-semibold">{words.offlineSave}</p>}

      <button
        type="button"
        className={button}
        disabled={saving || !online || blocked}
        onClick={onSave}
      >
        {saving ? words.saving : (saveLabel ?? words.save)}
      </button>
      <button
        type="button"
        className={quietButton}
        disabled={saving}
        onClick={onChange}
      >
        {words.change}
      </button>
    </div>
  );
}
