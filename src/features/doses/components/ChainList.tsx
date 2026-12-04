import { en } from "../../../shared/i18n/en";
import { formatDate, formatTime, todayInIndia } from "../../../shared/lib/time";
import type { ChainRow } from "../chain";

const words = en.doses.chain;

const moment = (value: string) =>
  `${formatDate(todayInIndia(new Date(value)))}, ${formatTime(value)}`;

function title(entry: ChainRow) {
  if (entry.entry_type === "original") return words.original;
  return entry.entry_type === "void" ? words.removal : words.correction;
}

/** Every entry of one dose, the first one first, each with who and why. */
export function ChainList({
  entries,
  unit,
}: {
  entries: ChainRow[];
  unit: string;
}) {
  return (
    <ol className="flex flex-col gap-2">
      {entries.map((entry, index) => {
        const standing =
          index === entries.length - 1 && entry.entry_type !== "void";
        return (
          <li
            key={entry.record_id}
            className={`rounded-md p-2 ${standing ? "border-2 border-ink" : "border border-line"}`}
          >
            <p className="font-bold">
              {`${index + 1}. ${title(entry)}`}
              {standing && ` (${words.standsNow})`}
              {!standing &&
                entry.entry_type !== "void" &&
                ` (${words.replaced})`}
            </p>
            {entry.outcome && (
              <p>
                {en.doses.status[entry.outcome]}
                {entry.quantity_given !== null &&
                  `, ${entry.quantity_given} ${unit}`}
              </p>
            )}
            {entry.reported_at && (
              <p className="text-sm">{`${words.happened} ${moment(entry.reported_at)}`}</p>
            )}
            <p className="text-sm wrap-anywhere">
              {`${words.enteredBy} ${entry.recorded_by_name ?? words.unknown}, ${moment(entry.recorded_at)}`}
            </p>
            {entry.recorded_after_missed && (
              <p className="text-sm">{en.doses.afterMissed}</p>
            )}
            {entry.reason && (
              <p className="text-sm whitespace-pre-wrap wrap-anywhere">
                {`${en.doses.sheet.reasonLabel}: ${entry.reason}`}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
