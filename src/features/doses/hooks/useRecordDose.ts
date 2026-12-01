import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import { recordDose, type RecordFields } from "../../../shared/supabase/rpc";
import { doseBoardKey } from "../dose";

export function useRecordDose() {
  const client = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (fields: RecordFields) => recordDose(client, fields),
    // Never held back to be sent later: there are no queued writes (NFR-03).
    networkMode: "always",
    retry: false,
    // Also after a failure: the dose may have been saved and the reply lost.
    onSettled: () => queryClient.invalidateQueries({ queryKey: doseBoardKey }),
  });
}
