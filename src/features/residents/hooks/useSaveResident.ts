import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import {
  createResident,
  updateResident,
  type ResidentFields,
} from "../../../shared/supabase/rpc";
import { prescriptionsKey } from "../../prescriptions";
import { readResident, residentsKey, type Resident } from "../resident";

function useResidentWrite<Input>(
  write: (input: Input) => Promise<string>,
  /** What else the write changes, to be read again with the residents. */
  alsoChanges: readonly (readonly string[])[] = [],
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: write,
    // Never held back to be sent later: there are no queued writes (NFR-03).
    networkMode: "always",
    retry: false,
    // Also after a failure: the change may have been saved and the reply lost.
    onSettled: () =>
      Promise.all(
        [residentsKey, ...alsoChanges].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export function useCreateResident() {
  const client = useSupabase();
  return useResidentWrite((fields: ResidentFields) =>
    createResident(client, fields),
  );
}

const stored = (resident: Resident): ResidentFields => ({
  displayName: resident.display_name,
  room: resident.room ?? "",
  allergyNote: resident.allergy_note ?? "",
});

// `update_resident` replaces every field and has no stale-screen check (D-039).
// So whatever the person did not change is read again just before the call: an
// old screen must not bring back an old allergy note or active flag.

export interface ResidentEdit {
  fields: ResidentFields;
  /** The fields the person changed in the form. */
  changed: Partial<Record<keyof ResidentFields, boolean>>;
}

export function useEditResident(id: string) {
  const client = useSupabase();
  return useResidentWrite(async ({ fields, changed }: ResidentEdit) => {
    const current = await readResident(client, id);
    const now = stored(current);
    return updateResident(
      client,
      id,
      {
        displayName: changed.displayName ? fields.displayName : now.displayName,
        room: changed.room ? fields.room : now.room,
        allergyNote: changed.allergyNote ? fields.allergyNote : now.allergyNote,
      },
      current.active,
    );
  });
}

export function useSetResidentActive(id: string) {
  const client = useSupabase();
  return useResidentWrite(
    async (active: boolean) => {
      const current = await readResident(client, id);
      return updateResident(client, id, stored(current), active);
    },
    // Deactivating makes prescriptions wait for confirmation (D-065).
    [prescriptionsKey],
  );
}
