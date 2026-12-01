import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import {
  PRESCRIPTION_COLUMNS,
  prescriptionsKey,
  type Prescription,
} from "../prescription";

// Offline, show an error with "Try again" instead of waiting without end.
const reading = {
  networkMode: "always",
  refetchOnReconnect: true,
  retry: false,
} as const;

/** One resident's prescriptions, in medicine name order. */
export function usePrescriptions(residentId: string) {
  const client = useSupabase();

  return useQuery({
    queryKey: [...prescriptionsKey, residentId],
    queryFn: async () => {
      const { data, error } = await client
        .from("prescriptions")
        .select(PRESCRIPTION_COLUMNS)
        .eq("resident_id", residentId)
        .order("medicine_name")
        .order("id")
        .retry(false)
        .returns<Prescription[]>();
      if (error) throw error;
      return data;
    },
    ...reading,
  });
}
