import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import { RESIDENT_COLUMNS, residentsKey, type Resident } from "../resident";

/**
 * Residents in name order. Without `includeInactive`, inactive ones are not even
 * asked for.
 */
export function useResidents(includeInactive: boolean) {
  const client = useSupabase();

  return useQuery({
    queryKey: [...residentsKey, includeInactive],
    queryFn: async () => {
      let query = client
        .from("residents")
        .select(RESIDENT_COLUMNS)
        .order("display_name")
        .order("id");
      if (!includeInactive) query = query.eq("active", true);
      const { data, error } = await query.retry(false).returns<Resident[]>();
      if (error) throw error;
      return data;
    },
    // Offline, show an error with "Try again" instead of waiting without end.
    networkMode: "always",
    refetchOnReconnect: true,
    retry: false,
  });
}
