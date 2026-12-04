import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import {
  confirmPrescription,
  createPrescription,
  stopPrescription,
  type PrescriptionFields,
} from "../../../shared/supabase/rpc";
import { prescriptionsKey } from "../prescription";

function usePrescriptionWrite<Input>(write: (input: Input) => Promise<string>) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: write,
    // Never held back to be sent later: there are no queued writes (NFR-03).
    networkMode: "always",
    retry: false,
    // Also after a failure: the change may have been saved and the reply lost.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: prescriptionsKey }),
  });
}

export function useCreatePrescription(
  residentId: string,
  replacesId: string | null = null,
) {
  const client = useSupabase();
  return usePrescriptionWrite(
    ({ fields, key }: { fields: PrescriptionFields; key: string }) =>
      createPrescription(client, residentId, fields, key, replacesId),
  );
}

export function useStopPrescription(prescriptionId: string) {
  const client = useSupabase();
  return usePrescriptionWrite(
    ({ effectiveOn, reason }: { effectiveOn: string; reason: string }) =>
      stopPrescription(client, prescriptionId, effectiveOn, reason),
  );
}

export function useConfirmPrescription(prescriptionId: string) {
  const client = useSupabase();
  return usePrescriptionWrite<void>(() =>
    confirmPrescription(client, prescriptionId),
  );
}
