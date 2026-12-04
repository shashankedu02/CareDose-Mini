import { Link, useParams } from "react-router";
import { en } from "../../../shared/i18n/en";
import { card, linkButton, textLink } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useAuth } from "../../auth";
import { ResidentHistory } from "../../doses";
import { AwaitingNotice, PrescriptionSection } from "../../prescriptions";
import { useResidents } from "../hooks/useResidents";
import { ActiveToggle } from "./ActiveToggle";
import { LoadProblem } from "./LoadProblem";

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      {/* As written, line breaks included. Never read by code (FR-05). */}
      <dd className="font-semibold whitespace-pre-wrap wrap-anywhere">
        {value}
      </dd>
    </div>
  );
}

/** SC-05: the resident, the prescriptions and the history. */
export function ResidentDetailScreen() {
  const { residentId } = useParams();
  const { auth } = useAuth();
  const manages = auth.status === "signed-in" && auth.role === "supervisor";
  // Caregivers are not shown inactive residents (D-045).
  const residents = useResidents(manages);
  const resident = residents.data?.find((item) => item.id === residentId);

  return (
    <Page title={resident?.display_name ?? en.residents.detailTitle}>
      {resident ? (
        <>
          <AwaitingNotice residentId={resident.id} />
          <dl className={`${card} mt-3 flex flex-col gap-3`}>
            <Detail
              label={en.residents.allergyNote}
              value={resident.allergy_note ?? en.residents.noAllergyNote}
            />
            <Detail
              label={en.residents.room}
              value={resident.room ?? en.residents.noRoom}
            />
            <Detail
              label={en.residents.status}
              value={
                resident.active
                  ? en.residents.activeStatus
                  : en.residents.inactive
              }
            />
          </dl>
          {manages && (
            <div className="mt-5 flex flex-wrap items-start gap-3">
              <Link
                to={`/residents/${resident.id}/edit`}
                className={linkButton}
              >
                {en.residents.edit}
              </Link>
              <ActiveToggle key={resident.id} resident={resident} />
            </div>
          )}
          <PrescriptionSection
            residentId={resident.id}
            residentActive={resident.active}
            manages={manages}
          />
          <ResidentHistory residentId={resident.id} />
        </>
      ) : !residents.data || residents.isFetching ? (
        <LoadProblem
          loading={residents.isFetching}
          onRetry={() => void residents.refetch()}
        />
      ) : (
        <p className="py-3">{en.errors.NOT_FOUND}</p>
      )}
      <p className="mt-4">
        <Link to="/residents" className={textLink}>
          {en.residents.backToList}
        </Link>
      </p>
    </Page>
  );
}
