import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";

export interface ResidentSummary {
  id: string;
  display_name: string;
  active: boolean;
}

/** Who a prescription is for, so the supervisor can see it while entering. */
export function useResidentSummary(residentId: string) {
  const client = useSupabase();

  return useQuery({
    queryKey: ["prescription-resident", residentId],
    queryFn: async () => {
      const { data, error } = await client
        .from("residents")
        .select("id, display_name, active")
        .eq("id", residentId)
        .retry(false)
        .maybeSingle<ResidentSummary>();
      if (error) throw error;
      return data;
    },
    networkMode: "always",
    refetchOnReconnect: true,
    retry: false,
  });
}
