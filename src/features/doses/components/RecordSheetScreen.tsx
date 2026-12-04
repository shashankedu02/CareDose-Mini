import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { en } from "../../../shared/i18n/en";
import { formatDate, formatTime, todayInIndia } from "../../../shared/lib/time";
import { useOnlineStatus } from "../../../shared/lib/useOnlineStatus";
import { button, card, textLink } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useAuth } from "../../auth";
import { chainOf, hasChain } from "../chain";
import {
  accessFor,
  isVoided,
  recordedAfterMissed,
  statusOf,
  type BoardRow,
  type Role,
} from "../dose";
import { useDose } from "../hooks/useDose";
import { useRecordChain } from "../hooks/useRecordChain";
import { useRecordDose } from "../hooks/useRecordDose";
import { problemOf } from "../problem";
import { ChainList } from "./ChainList";
import { CorrectionPanel } from "./CorrectionPanel";
import { RecordForm, type Payload } from "./RecordForm";
import { StatusBadge, StopNotice } from "./parts";

const words = en.doses.sheet;

/** What one attempt sends. A retry of the same attempt sends the same again. */
interface Attempt {
  signature: string;
  key: string;
  reportedAt: string;
  clientRecordedAt: string;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-semibold">{label}</dt>
      {/* As written, line breaks included. Never read by code. */}
      <dd className="whitespace-pre-wrap wrap-anywhere">{value}</dd>
    </div>
  );
}

function Details({ row, today }: { row: BoardRow; today: string }) {
  const units = en.prescriptions.units as Record<string, string>;
  const medicine = row.strength_text
    ? `${row.medicine_name} (${row.strength_text})`
    : row.medicine_name;

  return (
    <>
      <dl className={`${card} mt-3 flex flex-col gap-3`}>
        <Detail
          label={words.resident}
          value={
            row.room
              ? `${row.display_name} (${en.residents.room} ${row.room})`
              : row.display_name
          }
        />
        <Detail label={words.medicine} value={medicine} />
        <Detail
          label={words.quantity}
          value={`${row.planned_quantity} ${units[row.dose_unit] ?? row.dose_unit}`}
        />
        <Detail
          label={words.time}
          value={`${row.slot_label}, ${formatTime(row.scheduled_at)}`}
        />
        <Detail label={words.date} value={formatDate(row.local_date)} />
        <Detail
          label={words.allergy}
          value={row.allergy_note ?? en.residents.noAllergyNote}
        />
        <Detail
          label={words.instruction}
          value={row.instruction_note ?? words.noInstruction}
        />
      </dl>
      <StopNotice row={row} today={today} />
      <p className="mt-3">
        <StatusBadge status={statusOf(row)} />
      </p>
    </>
  );
}

function SavedRecord({
  row,
  justSaved,
  afterLoss,
}: {
  row: BoardRow;
  justSaved: boolean;
  /** The reply was lost, yet the dose is recorded. */
  afterLoss: boolean;
}) {
  return (
    <section aria-labelledby="saved-heading" className="mt-4">
      {justSaved && (
        <p role="status" className="font-bold">
          {words.saved}
        </p>
      )}
      {afterLoss && (
        <p role="status" className="font-bold">
          {words.problem.savedAfterLoss}
        </p>
      )}
      <h2 id="saved-heading" className="text-xl font-semibold">
        {words.recordedTitle}
      </h2>
      {row.recorded_by_name && row.recorded_at && (
        <p className="wrap-anywhere">
          {words.recordedLine
            .replace("<name>", row.recorded_by_name)
            .replace("<time>", formatTime(row.recorded_at))}
        </p>
      )}
      {row.outcome === "given" && row.quantity_given !== null && (
        <p>{`${words.quantityLabel}: ${row.quantity_given}`}</p>
      )}
      {row.quantity_differs && (
        <p className="font-semibold">{en.doses.differentQuantity}</p>
      )}
      {recordedAfterMissed(row) && <p>{en.doses.afterMissed}</p>}
    </section>
  );
}

/** The earlier entries of a dose that was corrected or had a record removed. */
function Chain({ row }: { row: BoardRow }) {
  const chain = useRecordChain([row.dose_event_id]);
  const unit =
    (en.prescriptions.units as Record<string, string>)[row.dose_unit] ??
    row.dose_unit;

  return (
    <section aria-labelledby="chain-heading" className="mt-4">
      <h2 id="chain-heading" className="mb-2 text-xl font-semibold">
        {en.doses.chain.title}
      </h2>
      {chain.data ? (
        <ChainList
          entries={chainOf(chain.data, row.dose_event_id)}
          unit={unit}
        />
      ) : chain.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p>{en.doses.chain.loadFailed}</p>
          <button
            type="button"
            className={button}
            onClick={() => void chain.refetch()}
          >
            {en.doses.retry}
          </button>
        </div>
      ) : (
        <p role="status">{en.loading}</p>
      )}
    </section>
  );
}

/** SC-03: records one dose, once (FR-15 to FR-21). */
export function RecordSheetScreen() {
  const { doseEventId = "" } = useParams();
  // Built anew for another dose: what was chosen or typed for one must never
  // carry over to the next.
  return <Sheet key={doseEventId} doseEventId={doseEventId} />;
}

function Sheet({ doseEventId }: { doseEventId: string }) {
  const { auth } = useAuth();
  const role: Role | null =
    auth.status === "signed-in" &&
    (auth.role === "caregiver" || auth.role === "supervisor")
      ? auth.role
      : null;
  const dose = useDose(doseEventId);
  const record = useRecordDose();
  const online = useOnlineStatus();
  const attempt = useRef<Attempt | null>(null);
  const [choice, setChoice] = useState<{
    outcome: "given" | "skipped" | "refused";
    asksQuantity: boolean;
  } | null>(null);
  const [forced, setForced] = useState(false);

  // The last dose seen, so that a dose that disappears can still be named.
  const [seen, setSeen] = useState<BoardRow | null>(null);
  const row = dose.data?.row ?? null;
  if (row && row !== seen) setSeen(row);

  // The server's clock, as the phone estimates it.
  const offsetMs = dose.data?.offsetMs ?? 0;
  const serverNow = () => Date.now() + offsetMs;
  // The server's date as of the last reading, never the phone's.
  const today = dose.data ? todayInIndia(new Date(dose.data.serverNow)) : "";

  const send = (payload: Payload) => {
    if (!row || !navigator.onLine) return;
    // The same attempt keeps its key and its time, so that sending it again
    // after a lost reply cannot record the dose twice. Anything changed makes
    // a new attempt.
    const signature = JSON.stringify(payload);
    if (attempt.current?.signature !== signature) {
      const reportedMs =
        payload.happenedMs ??
        // Not before recording opened, whatever the phone clock says.
        Math.max(serverNow(), Date.parse(row.opens_at));
      attempt.current = {
        signature,
        key: crypto.randomUUID(),
        reportedAt: new Date(reportedMs).toISOString(),
        clientRecordedAt: new Date().toISOString(),
      };
    }
    const sent = attempt.current;
    record.mutate(
      {
        doseEventId,
        outcome: payload.outcome,
        quantity: payload.quantity,
        reason: payload.reason,
        reportedAt: sent.reportedAt,
        clientRecordedAt: sent.clientRecordedAt,
        idempotencyKey: sent.key,
      },
      {
        onError: (error) => {
          if (role && problemOf(error, role).needsReason) setForced(true);
        },
      },
    );
  };

  let body;
  if (!dose.data) {
    body = dose.isPending ? (
      <p role="status" className="mt-3">
        {en.loading}
      </p>
    ) : (
      <div className="mt-3 flex flex-col items-start gap-3">
        <p role="alert">{words.loadFailed}</p>
        <button
          type="button"
          className={button}
          onClick={() => void dose.refetch()}
        >
          {en.doses.retry}
        </button>
      </div>
    );
  } else if (!row) {
    // Cancelled, while it was open or before it was opened (D-068 c).
    body = (
      <div role="alert" className="mt-3">
        {seen && <Details row={seen} today={today} />}
        <p className="mt-3 font-bold">{seen ? words.cancelled : words.gone}</p>
      </div>
    );
  } else {
    const access = role
      ? accessFor(row, role)
      : ({ kind: "closed", why: "missed" } as const);
    const problem = record.error && role ? problemOf(record.error, role) : null;
    // An unknown failure, yet the dose is recorded: the reply was lost.
    const lostButSaved =
      row.effective_state === "recorded" &&
      problem?.text === words.problem.unsure;

    body = (
      <>
        <Details row={row} today={today} />
        {access.kind === "closed" && access.why === "recorded" && (
          <SavedRecord
            row={row}
            justSaved={record.isSuccess}
            afterLoss={lostButSaved}
          />
        )}
        {access.kind === "closed" && access.why === "not-open" && (
          <p className="mt-4 font-semibold">
            {words.notOpen.replace("<time>", formatTime(row.opens_at))}
          </p>
        )}
        {access.kind === "closed" && access.why === "missed" && (
          <p className="mt-4 font-semibold">{words.missedCaregiver}</p>
        )}
        {access.kind === "closed" && access.why === "voided" && (
          <p className="mt-4 font-semibold">{words.voided}</p>
        )}
        {access.kind === "closed" && access.why === "cancelled" && (
          <p className="mt-4 font-bold">{words.cancelled}</p>
        )}
        {hasChain(row) && <Chain row={row} />}
        {role === "supervisor" &&
          (row.effective_state === "recorded" || isVoided(row)) && (
            <CorrectionPanel row={row} online={online} serverNow={serverNow} />
          )}
        {access.kind === "open" && (
          <>
            <p className="mt-4 font-semibold">{words.sentence}</p>
            {access.lateEntry && <p className="mt-2">{words.lateEntry}</p>}
            {!online && <p className="mt-2 font-bold">{words.offline}</p>}
            {!dose.isFetchedAfterMount && !dose.isError && (
              <p role="status" className="mt-2">
                {words.checking}
              </p>
            )}
            <RecordForm
              row={row}
              lateEntry={access.lateEntry}
              forced={forced}
              fresh={dose.isFetchedAfterMount}
              online={online}
              pending={record.isPending}
              serverNow={serverNow}
              choice={choice}
              onChoose={setChoice}
              onSend={send}
            />
          </>
        )}
        {/* After the form or the record, so it is read with them. */}
        <div role="alert" className="mt-3">
          {problem && !lostButSaved && (
            <p className="font-bold">{problem.text}</p>
          )}
        </div>
        {dose.isError && (
          <div role="alert" className="mt-3 flex flex-col items-start gap-2">
            <p>{words.loadFailed}</p>
            <button
              type="button"
              className={button}
              onClick={() => void dose.refetch()}
            >
              {en.doses.retry}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <Page title={words.title}>
      {body}
      <p className="mt-4">
        <Link to="/today" className={textLink}>
          {words.back}
        </Link>
      </p>
    </Page>
  );
}
