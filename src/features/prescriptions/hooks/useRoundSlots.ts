import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import type { RoundSlot } from "../prescription";

/** Every round time, off ones too: an old prescription may still name one. */
export function useRoundSlots() {
  const client = useSupabase();

  return useQuery({
    queryKey: ["round-slots"],
    queryFn: async () => {
      const { data, error } = await client
        .from("round_slots")
        .select("id, label, slot_time, active")
        .order("sort_order")
        .order("slot_time")
        .retry(false)
        .returns<RoundSlot[]>();
      if (error) throw error;
      return data;
    },
    networkMode: "always",
    refetchOnReconnect: true,
    retry: false,
  });
}
