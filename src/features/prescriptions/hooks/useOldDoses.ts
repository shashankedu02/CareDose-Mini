import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import { getServerTime } from "../../../shared/supabase/rpc";
import { prescriptionsKey } from "../prescription";
import { groupOldDoses, OLD_DOSE_COLUMNS, type OldDose } from "../replace";

/**
 * The old prescription's doses from the new first date, grouped by what a
 * replacement does to them, by the server's clock. Read again often, because
 * a dose's time passes while the supervisor reads.
 */
export function useOldDoses(prescriptionId: string, from: string) {
  const client = useSupabase();

  return useQuery({
    queryKey: [...prescriptionsKey, "old-doses", prescriptionId, from],
    queryFn: async () => {
      const server = await getServerTime(client);
      const { data, error, count } = await client
        .from("v_dose_board")
        .select(OLD_DOSE_COLUMNS, { count: "exact" })
        .eq("prescription_id", prescriptionId)
        .gte("local_date", from)
        .order("scheduled_at")
        .order("dose_event_id")
        .retry(false)
        .returns<OldDose[]>();
      if (error) throw error;
      // A list cut short must not be taken for the whole of it.
      if (typeof count === "number" && count > data.length) {
        throw new Error("The dose list was cut short");
      }
      return {
        ...groupOldDoses(data, prescriptionId, from, Date.parse(server.now)),
        serverNow: server.now,
      };
    },
    networkMode: "always",
    retry: false,
    refetchInterval: 15_000,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
  });
}
