import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import {
  correctDoseRecord,
  voidDoseRecord,
  type CorrectionFields,
  type RemovalFields,
} from "../../../shared/supabase/rpc";
import { doseBoardKey } from "../dose";

function useRecordWrite<Fields>(write: (fields: Fields) => Promise<string>) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: write,
    // Never held back to be sent later: there are no queued writes (NFR-03).
    networkMode: "always",
    retry: false,
    // Also after a failure: it may have been saved and the reply lost.
    onSettled: () => queryClient.invalidateQueries({ queryKey: doseBoardKey }),
  });
}

export function useCorrectRecord() {
  const client = useSupabase();
  return useRecordWrite((fields: CorrectionFields) =>
    correctDoseRecord(client, fields),
  );
}

export function useRemoveRecord() {
  const client = useSupabase();
  return useRecordWrite((fields: RemovalFields) =>
    voidDoseRecord(client, fields),
  );
}
