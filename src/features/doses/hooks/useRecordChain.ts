import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import { CHAIN_COLUMNS, type ChainRow } from "../chain";
import { doseBoardKey } from "../dose";

/**
 * Every entry of these doses, from `v_dose_record_chain`. Nothing is read when
 * no dose is asked for.
 */
export function useRecordChain(doseEventIds: string[]) {
  const client = useSupabase();

  return useQuery({
    // Under the dose key, so a correction reads it again.
    queryKey: [...doseBoardKey, "chain", doseEventIds],
    enabled: doseEventIds.length > 0,
    queryFn: async () => {
      const { data, error, count } = await client
        .from("v_dose_record_chain")
        .select(CHAIN_COLUMNS, { count: "exact" })
        .in("dose_event_id", doseEventIds)
        .order("dose_event_id")
        .order("sequence_no")
        .retry(false)
        .returns<ChainRow[]>();
      if (error) throw error;
      // A chain cut short could show a replaced entry as the latest one.
      if (typeof count === "number" && count > data.length) {
        throw new Error("The record chain was cut short");
      }
      return data;
    },
    networkMode: "always",
    retry: false,
    refetchOnReconnect: true,
  });
}
