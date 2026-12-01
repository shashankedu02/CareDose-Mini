import { Link, useNavigate, useParams } from "react-router";
import { en } from "../../../shared/i18n/en";
import { textLink } from "../../../shared/ui/classes";
import { Page } from "../../../shared/ui/Page";
import { useResidents } from "../hooks/useResidents";
import { useEditResident } from "../hooks/useSaveResident";
import type { Resident } from "../resident";
import { LoadProblem } from "./LoadProblem";
import { ResidentForm } from "./ResidentForm";

function EditForm({ resident }: { resident: Resident }) {
  const navigate = useNavigate();
  const edit = useEditResident(resident.id);
  const detail = `/residents/${resident.id}`;

  return (
    <ResidentForm
      initial={{
        displayName: resident.display_name,
        room: resident.room ?? "",
        allergyNote: resident.allergy_note ?? "",
      }}
      error={edit.error}
      cancelTo={detail}
      onSave={async (changes) => {
        await edit.mutateAsync(changes);
        await navigate(detail, { replace: true });
      }}
    />
  );
}

export function EditResidentScreen() {
  const { residentId } = useParams();
  const residents = useResidents(true);
  const resident = residents.data?.find((item) => item.id === residentId);

  // The form takes its values once, so wait for a reading made for this screen.
  const ready = residents.isFetchedAfterMount && resident;

  return (
    <Page title={en.residents.editTitle}>
      {ready ? (
        <EditForm key={resident.id} resident={resident} />
      ) : !residents.data || residents.isFetching ? (
        <LoadProblem
          loading={residents.isFetching}
          onRetry={() => void residents.refetch()}
        />
      ) : (
        <>
          <p className="py-3">{en.errors.NOT_FOUND}</p>
          <Link to="/residents" className={textLink}>
            {en.residents.backToList}
          </Link>
        </>
      )}
    </Page>
  );
}
