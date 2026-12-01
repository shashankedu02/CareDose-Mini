import { useNavigate } from "react-router";
import { en } from "../../../shared/i18n/en";
import { Page } from "../../../shared/ui/Page";
import { useCreateResident } from "../hooks/useSaveResident";
import { ResidentForm } from "./ResidentForm";

export function AddResidentScreen() {
  const navigate = useNavigate();
  const create = useCreateResident();

  return (
    <Page title={en.residents.addTitle}>
      <ResidentForm
        initial={{ displayName: "", room: "", allergyNote: "" }}
        error={create.error}
        cancelTo="/residents"
        onSave={async ({ fields }) => {
          const id = await create.mutateAsync(fields);
          // Replaced, so "back" cannot return to the filled form.
          await navigate(`/residents/${id}`, { replace: true });
        }}
      />
    </Page>
  );
}
