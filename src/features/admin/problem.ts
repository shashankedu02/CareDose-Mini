import { en } from "../../shared/i18n/en";
import { mapRpcError } from "../../shared/lib/map-rpc-error";

const words = en.admin;

// The database names the field at the start of its detail text. Only that name
// is used, to pick one of our own labels; the text itself is never shown.
const FIELDS: Record<string, string> = {
  p_label: words.slots.label,
  p_slot_time: words.slots.time,
  p_sort_order: words.slots.order,
  p_home_name: words.settings.homeName,
  p_early_record_minutes: words.settings.early,
  p_notify_before_minutes: words.settings.notify,
  p_overdue_after_minutes: words.settings.overdue,
  p_missed_after_minutes: words.settings.missed,
  p_late_entry_limit_hours: words.settings.lateLimit,
  p_event_horizon_hours: words.settings.horizon,
};

/** Why a change to the settings failed, in words. */
export function adminProblem(error: unknown): string {
  const failure = error as { message?: unknown; details?: unknown } | null;
  if (failure?.message === "VALIDATION_FAILED") {
    const field = /^(p_[a-z_]+):/.exec(String(failure.details ?? ""))?.[1];
    if (field === "p_slot_time") return words.problem.timeTaken;
    const label =
      field && Object.hasOwn(FIELDS, field) ? FIELDS[field] : undefined;
    return label
      ? `${words.problem.refused} ${words.problem.check} ${label}.`
      : `${words.problem.refused} ${en.errors.VALIDATION_FAILED}`;
  }
  const message = mapRpcError(error);
  return message === en.genericError
    ? `${message} ${words.problem.unsure}`
    : message;
}

/**
 * Why adding or changing a staff member failed. Without a known code nothing
 * says whether it was done.
 */
export function staffProblem(error: unknown): string {
  const message = mapRpcError(error);
  return message === en.genericError
    ? `${message} ${words.problem.unsure}`
    : message;
}
