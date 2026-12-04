import { Link } from "react-router";
import { en } from "../../../shared/i18n/en";
import { formatDate, formatTime } from "../../../shared/lib/time";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { button, card } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { AwaitingToday } from "../../prescriptions";
import {
  groupToday,
  isVoided,
  recordedAfterMissed,
  statusOf,
  type BoardRow,
  type Round,
} from "../dose";
import { TooManyDoses, useTodayBoard } from "../hooks/useTodayBoard";
import { StatusBadge, StopNotice } from "./parts";

const quantityOf = (row: BoardRow) =>
  `${row.planned_quantity} ${
    en.prescriptions.units[
      row.dose_unit as keyof typeof en.prescriptions.units
    ] ?? row.dose_unit
  }`;

function DoseRow({ row, today }: { row: BoardRow; today: string }) {
  const status = statusOf(row);
  const done = row.effective_state === "recorded";

  return (
    <li className={card}>
      <Link
        to={`/today/${row.dose_event_id}`}
        className="flex min-h-14 flex-col gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="text-lg font-semibold wrap-anywhere">
          {row.medicine_name}
        </span>
        <span className="wrap-anywhere">{quantityOf(row)}</span>
        <span>
          <StatusBadge status={status} />
        </span>
        {done && row.recorded_by_name && row.recorded_at && (
          <span className="text-sm wrap-anywhere">
            {`${en.doses.recordedBy} ${row.recorded_by_name}, ${formatTime(row.recorded_at)}`}
          </span>
        )}
        {done && row.quantity_differs && (
          <span className="text-sm font-semibold">
            {`${en.doses.differentQuantity}: ${row.quantity_given ?? ""}`}
          </span>
        )}
        {recordedAfterMissed(row) && (
          <span className="text-sm">{en.doses.afterMissed}</span>
        )}
        {isVoided(row) && (
          <span className="font-semibold">{en.doses.voided}</span>
        )}
      </Link>
      <StopNotice row={row} today={today} />
    </li>
  );
}

function RoundList({
  rounds,
  today,
  headingId,
}: {
  rounds: Round[];
  today: string;
  headingId: string;
}) {
  return (
    <>
      {rounds.map((round) => {
        const id = `${headingId}-${round.key}`;
        const when = `${round.label}, ${formatTime(round.scheduledAt)}`;
        return (
          <section key={round.key} aria-labelledby={id} className="mt-5">
            <h3
              id={id}
              className="border-b-2 border-accent pb-1 text-lg font-bold wrap-anywhere"
            >
              {round.localDate === today
                ? when
                : `${formatDate(round.localDate)}, ${when}`}
            </h3>
            {round.residents.map((resident) => (
              <div key={resident.residentId} className="mt-3">
                <h4 className="font-semibold wrap-anywhere">
                  {resident.room
                    ? `${resident.name} (${en.residents.room} ${resident.room})`
                    : resident.name}
                </h4>
                <ul className="mt-2 flex flex-col gap-3">
                  {resident.rows.map((row) => (
                    <DoseRow key={row.dose_event_id} row={row} today={today} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}

/** SC-02: the round list for caregivers and supervisors (FR-22). */
export function TodayScreen() {
  const board = useTodayBoard();
  const online = useOnlineStatus();
  const words = en.doses;

  const { earlier, rounds } = board.data
    ? groupToday(board.data.rows, board.data.today)
    : { earlier: [], rounds: [] };
  const today = board.data?.today ?? "";
  // The reason a reading failed, in words.
  const failure =
    board.error instanceof TooManyDoses ? words.tooMany : words.loadFailed;
  // With a reading in hand, say when it is not being renewed.
  const stale = Boolean(board.data) && (board.isError || !online);

  // The same places on every render, so a part is never rebuilt when the
  // doses arrive: the waiting section keeps its place and its state.
  return (
    <Page title={en.screens.today}>
      {!board.data && board.isPending && (
        <p role="status" className="mt-3">
          {en.loading}
        </p>
      )}
      {!board.data && !board.isPending && (
        <div className="mt-3 flex flex-col items-start gap-3">
          <p role="alert">{failure}</p>
          <button
            type="button"
            className={button}
            onClick={() => void board.refetch()}
          >
            {words.retry}
          </button>
        </div>
      )}
      {stale && (
        <div role="alert" className="mt-3 flex flex-col items-start gap-2">
          <p className="font-semibold">
            {board.error instanceof TooManyDoses
              ? words.tooMany
              : words.refreshFailed}
          </p>
          <button
            type="button"
            className={button}
            onClick={() => void board.refetch()}
          >
            {words.retry}
          </button>
        </div>
      )}
      {board.data && (
        <p className="mt-2 text-sm">
          {`${words.updatedAt} ${formatTime(new Date(board.dataUpdatedAt))}`}
        </p>
      )}

      <AwaitingToday today={board.data?.today} />

      {board.data && earlier.length > 0 && (
        <section aria-labelledby="earlier-heading" className="mt-4">
          <h2 id="earlier-heading" className="text-xl font-semibold">
            {words.earlierTitle}
          </h2>
          <p>{words.earlierHelp}</p>
          <RoundList rounds={earlier} today={today} headingId="earlier" />
        </section>
      )}

      {board.data && (
        <section aria-labelledby="today-heading" className="mt-4">
          <h2 id="today-heading" className="text-xl font-semibold">
            {words.todayTitle}
          </h2>
          {rounds.length === 0 ? (
            <p className="py-3">{words.empty}</p>
          ) : (
            <RoundList rounds={rounds} today={today} headingId="round" />
          )}
        </section>
      )}
    </Page>
  );
}
