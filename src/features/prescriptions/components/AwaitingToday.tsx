import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { todayInIndia } from "../../../shared/lib/time";
import { button, textLink } from "../../../shared/ui/classes";
import { useAwaitingPrescriptions } from "../hooks/useAwaiting";
import { isAwaitingConfirmation } from "../prescription";

/**
 * The part of Today for prescriptions waiting for a supervisor (D-068 e). A
 * waiting prescription has no new dose, so nothing else on Today shows it.
 * `today` is the server's date when the dose list has it.
 */
export function AwaitingToday({ today }: { today?: string }) {
  const awaiting = useAwaitingPrescriptions();
  const words = en.doses.awaiting;
  const day = today ?? todayInIndia();

  // Never silent: if it cannot be read, say so.
  if (!awaiting.data) {
    if (!awaiting.isError) return null;
    return (
      <div role="alert" className="mt-4 flex flex-col items-start gap-2">
        <p className="font-semibold">{words.checkFailed}</p>
        <button
          type="button"
          className={button}
          onClick={() => void awaiting.refetch()}
        >
          {en.doses.retry}
        </button>
      </div>
    );
  }

  const waiting = awaiting.data.filter((item) =>
    isAwaitingConfirmation(item, day),
  );
  if (waiting.length === 0) return null;

  return (
    <section
      aria-labelledby="awaiting-heading"
      className="mt-4 rounded-md border-2 border-ink p-3"
    >
      <h2 id="awaiting-heading" className="text-lg font-bold">
        {`${words.title}: ${waiting.length}`}
      </h2>
      <p>{words.help}</p>
      <ul className="mt-2 divide-y divide-line">
        {waiting.map((item) => (
          <li key={item.id} className="py-2">
            <p className="wrap-anywhere">
              <span className="font-semibold">
                {item.residents.display_name}
              </span>
              {`: ${item.medicine_name}`}
            </p>
            <Link
              to={`/residents/${item.resident_id}`}
              className={textLink}
              aria-label={`${words.open}: ${item.residents.display_name}, ${item.medicine_name}`}
            >
              {words.open}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
