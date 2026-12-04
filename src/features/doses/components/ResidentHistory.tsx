import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../../auth";
import { en } from "../../../shared/i18n/en";
import { formatDate, formatTime } from "../../../shared/lib/time";
import {
  sectionTitle,
  button,
  card,
  field,
  textLink,
} from "../../../shared/ui/classes";
import { chainOf, hasChain, type ChainRow } from "../chain";
import { isVoided, statusOf, type BoardRow } from "../dose";
import { groupByDate, isCorrected, wasMissed } from "../history";
import { useResidentHistory } from "../hooks/useHistory";
import { useRecordChain } from "../hooks/useRecordChain";
import { TooManyDoses } from "../hooks/useTodayBoard";
import { ChainList } from "./ChainList";
import { StatusBadge } from "./parts";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { History } from "lucide-react";

interface EntryProps {
  row: BoardRow;
  /** Every entry of the dose, when it was corrected or had one removed. */
  chain: ChainRow[] | null;
  /** A supervisor can open the dose to correct it. */
  manages: boolean;
}

function HistoryEntry({ row, chain, manages }: EntryProps) {
  const words = en.doses;
  const done = row.effective_state === "recorded";
  const unit =
    en.prescriptions.units[
      row.dose_unit as keyof typeof en.prescriptions.units
    ] ?? row.dose_unit;

  return (
    <li className={`${card} flex flex-col gap-2`}>
      <span className="font-semibold wrap-anywhere">
        {`${row.slot_label}, ${formatTime(row.scheduled_at)}`}
      </span>
      <span className="wrap-anywhere">
        {`${row.medicine_name}, ${row.planned_quantity} ${unit}`}
      </span>
      <span>
        <StatusBadge status={statusOf(row)} />
      </span>
      {done && row.recorded_by_name && row.recorded_at && (
        <span className="text-sm wrap-anywhere">
          {`${words.recordedBy} ${row.recorded_by_name}, ${formatTime(row.recorded_at)}`}
        </span>
      )}
      {done && row.quantity_differs && (
        <span className="text-sm font-semibold">
          {`${words.differentQuantity}: ${row.quantity_given ?? ""} ${unit}`}
        </span>
      )}
      {done && wasMissed(row) && (
        <span className="text-sm">{words.afterMissed}</span>
      )}
      {isCorrected(row) && (
        <span className="text-sm">{words.history.corrected}</span>
      )}
      {isVoided(row) && <span className="font-semibold">{words.voided}</span>}
      {hasChain(row) && chain && (
        <div className="mt-1">
          <ChainList entries={chain} unit={unit} />
        </div>
      )}
      {manages && (done || isVoided(row)) && (
        <Link
          to={`/today/${row.dose_event_id}`}
          className={`${textLink} self-start`}
          aria-label={`${words.history.open}: ${row.medicine_name}, ${formatDate(row.local_date)}, ${formatTime(row.scheduled_at)}`}
        >
          {words.history.open}
        </Link>
      )}
    </li>
  );
}

/** The history part of SC-05: one resident's doses, by date (FR-24). */
export function ResidentHistory({ residentId }: { residentId: string }) {
  const words = en.doses.history;
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [draft, setDraft] = useState<{ from?: string; to?: string }>({});
  const history = useResidentHistory(residentId, range);

  const from = draft.from ?? history.data?.from ?? "";
  const to = draft.to ?? history.data?.to ?? "";
  const valid = from !== "" && to !== "" && from <= to;
  const days = history.data ? groupByDate(history.data.rows) : [];
  const chains = useRecordChain(
    history.data?.rows.filter(hasChain).map((row) => row.dose_event_id) ?? [],
  );
  const { auth } = useAuth();
  const manages = auth.status === "signed-in" && auth.role === "supervisor";

  return (
    <section aria-labelledby="history-heading" className="mt-6">
      <h2 id="history-heading" className={`${sectionTitle}`}>
        {words.title}
      </h2>
      <form
        className={`${card} mt-3 flex flex-col gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) setRange({ from, to });
        }}
      >
        <label className="font-semibold">
          {words.from}
          <input
            type="date"
            className={field}
            value={from}
            onChange={(event) =>
              setDraft({ ...draft, from: event.target.value })
            }
          />
        </label>
        <label className="font-semibold">
          {words.to}
          <input
            type="date"
            className={field}
            value={to}
            onChange={(event) => setDraft({ ...draft, to: event.target.value })}
          />
        </label>
        {!valid && from !== "" && to !== "" && (
          <p role="alert">{words.badRange}</p>
        )}
        <button
          type="submit"
          className={`${button} self-start`}
          disabled={!valid}
        >
          {words.show}
        </button>
      </form>

      {history.isPending && <Skeleton />}
      {history.isError && (
        <div role="alert" className="mt-3 flex flex-col items-start gap-3">
          <p>
            {history.error instanceof TooManyDoses
              ? words.tooMany
              : words.loadFailed}
          </p>
          <button
            type="button"
            className={button}
            onClick={() => void history.refetch()}
          >
            {en.doses.retry}
          </button>
        </div>
      )}
      {history.data && !history.isError && (
        <>
          <p className="mt-3 text-sm">
            {`${formatDate(history.data.from)} - ${formatDate(history.data.to)}`}
          </p>
          {chains.isError && (
            <div role="alert" className="flex flex-col items-start gap-2">
              <p className="font-semibold">{en.doses.chain.loadFailed}</p>
              <button
                type="button"
                className={button}
                onClick={() => void chains.refetch()}
              >
                {en.doses.retry}
              </button>
            </div>
          )}
          {days.length === 0 ? (
            <EmptyState icon={History} text={words.empty} />
          ) : (
            days.map((day) => (
              <section key={day.localDate} className="mt-3">
                <h3 className="font-bold">{formatDate(day.localDate)}</h3>
                <ul className="mt-2 flex flex-col gap-3">
                  {day.rows.map((row) => (
                    <HistoryEntry
                      key={row.dose_event_id}
                      row={row}
                      manages={manages}
                      chain={
                        chains.data
                          ? chainOf(chains.data, row.dose_event_id)
                          : null
                      }
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </section>
  );
}
