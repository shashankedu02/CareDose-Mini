import { Link } from "react-router";
import { useAuth } from "../../auth";
import { en } from "../../../shared/i18n/en";
import { formatDate, formatTime } from "../../../shared/lib/time";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import {
  sectionTitle,
  button,
  card,
  cardList,
} from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { AwaitingToday } from "../../prescriptions";
import { isVoided, statusOf, type BoardRow } from "../dose";
import { groupHandover } from "../handover";
import { useHandover } from "../hooks/useHandover";
import { TooManyDoses } from "../hooks/useTodayBoard";
import { StatusBadge, StopNotice } from "./parts";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { CircleCheck } from "lucide-react";

function Entry({
  row,
  today,
  link,
}: {
  row: BoardRow;
  today: string;
  link: boolean;
}) {
  const words = en.doses;
  const done = row.effective_state === "recorded";
  const unit =
    en.prescriptions.units[
      row.dose_unit as keyof typeof en.prescriptions.units
    ] ?? row.dose_unit;
  const when = `${formatDate(row.local_date)}, ${row.slot_label}, ${formatTime(row.scheduled_at)}`;

  const body = (
    <>
      <span className="text-lg font-semibold wrap-anywhere">
        {row.room
          ? `${row.display_name} (${en.residents.room} ${row.room})`
          : row.display_name}
      </span>
      <span className="wrap-anywhere">
        {`${row.medicine_name}, ${row.planned_quantity} ${unit}`}
      </span>
      <span className="wrap-anywhere">{when}</span>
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
      {isVoided(row) && <span className="font-semibold">{words.voided}</span>}
    </>
  );
  const style = "flex min-h-14 flex-col gap-1 rounded-md";

  return (
    <li className={card}>
      {link ? (
        <Link
          to={`/today/${row.dose_event_id}`}
          className={`${style} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
        >
          {body}
        </Link>
      ) : (
        <div className={style}>{body}</div>
      )}
      <StopNotice row={row} today={today} />
    </li>
  );
}

function Part({
  id,
  title,
  help,
  rows,
  today,
  link,
}: {
  id: string;
  title: string;
  help: string;
  rows: BoardRow[];
  today: string;
  link: boolean;
}) {
  const heading = `handover-${id}`;
  return (
    <section aria-labelledby={heading} className="mt-6">
      <h2 id={heading} className={`${sectionTitle}`}>
        {`${title}: ${rows.length}`}
      </h2>
      <p className="text-sm text-muted">{help}</p>
      {rows.length === 0 && (
        <EmptyState icon={CircleCheck} text={en.nothingHere} />
      )}
      {rows.length > 0 && (
        <ul className={cardList}>
          {rows.map((row) => (
            <Entry
              key={row.dose_event_id}
              row={row}
              today={today}
              link={link}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** SC-07: the doses to hand over to the next shift (FR-23). */
export function HandoverScreen() {
  const board = useHandover();
  const online = useOnlineStatus();
  const { auth } = useAuth();
  const words = en.doses;
  const text = words.handover;
  // A supervisor can open the record sheet from a row (FR-23).
  const supervisor = auth.status === "signed-in" && auth.role === "supervisor";

  const lists = board.data
    ? groupHandover(board.data.rows, Date.parse(board.data.serverNow))
    : null;
  const failure =
    board.error instanceof TooManyDoses ? words.tooMany : words.loadFailed;
  const stale = Boolean(board.data) && (board.isError || !online);

  return (
    <Page title={en.screens.handover}>
      {!board.data && board.isPending && <Skeleton />}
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
          {`${words.updatedAt} ${formatTime(new Date(board.dataUpdatedAt))}. ${text.window}`}
        </p>
      )}

      <AwaitingToday today={board.data?.today} />

      {board.data && lists && (
        <>
          <Part
            id="needs"
            title={text.needsTitle}
            help={text.needsHelp}
            rows={lists.needs}
            today={board.data.today}
            link={supervisor}
          />
          <Part
            id="after-missed"
            title={text.afterMissedTitle}
            help={text.afterMissedHelp}
            rows={lists.afterMissed}
            today={board.data.today}
            link={supervisor}
          />
          <Part
            id="differs"
            title={text.differsTitle}
            help={text.differsHelp}
            rows={lists.differs}
            today={board.data.today}
            link={supervisor}
          />
        </>
      )}
    </Page>
  );
}
