import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import { prescriptionsKey } from "../prescription";

/** A waiting prescription with the resident it is for. */
export interface AwaitingRow {
  id: string;
  resident_id: string;
  medicine_name: string;
  status: "active" | "stopped";
  stop_effective_on: string | null;
  end_date: string | null;
  awaiting_confirmation_since: string | null;
  residents: { display_name: string; active: boolean };
}

/**
 * Every prescription waiting for a supervisor, of residents who are active.
 * Its key starts with the prescriptions key, so confirming one reads it again.
 */
export function useAwaitingPrescriptions() {
  const client = useSupabase();

  return useQuery({
    queryKey: [...prescriptionsKey, "awaiting"],
    queryFn: async () => {
      const { data, error } = await client
        .from("prescriptions")
        .select(
          "id, resident_id, medicine_name, status, stop_effective_on, end_date, " +
            "awaiting_confirmation_since, residents!inner(display_name, active)",
        )
        .not("awaiting_confirmation_since", "is", null)
        .eq("residents.active", true)
        .order("medicine_name")
        .order("id")
        .retry(false)
        .returns<AwaitingRow[]>();
      if (error) throw error;
      return data;
    },
    networkMode: "always",
    refetchOnReconnect: true,
    refetchInterval: 60_000,
    retry: false,
  });
}
