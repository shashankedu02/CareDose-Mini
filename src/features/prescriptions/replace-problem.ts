import { en } from "../../shared/i18n/en";
import { mapRpcError } from "../../shared/lib/map-rpc-error";

const words = en.prescriptions;

// The database names the field at the start of its detail text. Only that name
// is used, to pick one of our own labels; the text itself is never shown.
const FIELDS: Record<string, string> = {
  p_medicine_name: words.medicine,
  p_strength_text: words.strength,
  p_dose_quantity: words.quantity,
  p_dose_unit: words.unit,
  p_instruction_note: words.note,
  p_doctor_name: words.doctor,
  p_prescribed_on: words.notedOn,
  p_start_date: words.startDate,
  p_end_date: words.endDate,
  p_slot_ids: words.times,
};

/** Why a replacement failed, in words (D-075). */
export function replaceProblem(error: unknown): string {
  const failure = error as { message?: unknown; details?: unknown } | null;
  if (failure?.message === "PRESCRIPTION_INACTIVE") {
    return words.replace.inactive;
  }
  if (failure?.message === "VALIDATION_FAILED") {
    const name = /^(p_[a-z_]+):/.exec(String(failure.details ?? ""))?.[1];
    const label = name && Object.hasOwn(FIELDS, name) ? FIELDS[name] : null;
    return label
      ? `${words.replace.refused} ${words.replace.checkField} ${label}.`
      : `${words.replace.refused} ${en.errors.VALIDATION_FAILED}`;
  }
  const message = mapRpcError(error);
  return message === en.genericError
    ? `${message} ${words.checkBeforeRetry}`
    : message;
}
