import { en } from "../../../shared/i18n/en";
import { todayInIndia } from "../../../shared/lib/time";
import { usePrescriptions } from "../hooks/usePrescriptions";
import { isAwaitingConfirmation } from "../prescription";

/**
 * Near the top of the resident page: no new doses are created for a waiting
 * prescription, so nothing else would draw attention to it (D-065). While the
 * list cannot be read, the prescriptions section says so.
 */
export function AwaitingNotice({ residentId }: { residentId: string }) {
  const prescriptions = usePrescriptions(residentId);
  const words = en.prescriptions;
  const today = todayInIndia();
  const waiting =
    prescriptions.data?.filter((item) => isAwaitingConfirmation(item, today))
      .length ?? 0;

  if (waiting === 0) return null;

  return (
    <div className="mt-3 rounded-md border-2 border-ink p-3">
      <p className="font-bold">{words.awaiting}</p>
      <p>{`${words.awaitingCount} ${waiting}`}</p>
      <p>{words.awaitingSummary}</p>
    </div>
  );
}
