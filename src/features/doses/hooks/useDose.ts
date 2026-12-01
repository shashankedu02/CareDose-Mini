import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import { getServerTime } from "../../../shared/supabase/rpc";
import { BOARD_COLUMNS, doseBoardKey, type BoardRow } from "../dose";

export interface OneDose {
  /** `null`: no such dose is on the board, for instance because it was cancelled. */
  row: BoardRow | null;
  /** The server's clock minus the phone's, when this was read. */
  offsetMs: number;
  /** The server's time when this was read. */
  serverNow: string;
}

/** One dose for the record sheet, read again often so a change shows quickly. */
export function useDose(doseEventId: string) {
  const client = useSupabase();

  return useQuery({
    queryKey: [...doseBoardKey, "one", doseEventId],
    queryFn: async (): Promise<OneDose> => {
      const server = await getServerTime(client);
      const receivedAt = Date.now();
      const { data, error } = await client
        .from("v_dose_board")
        .select(BOARD_COLUMNS)
        .eq("dose_event_id", doseEventId)
        .retry(false)
        .maybeSingle<BoardRow>();
      if (error) throw error;
      return {
        row: data,
        offsetMs: Date.parse(server.now) - receivedAt,
        serverNow: server.now,
      };
    },
    networkMode: "always",
    retry: false,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
