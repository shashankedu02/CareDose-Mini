import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { todayInIndia } from "../../../shared/lib/time";
import { useSupabase } from "../../../shared/supabase/context";
import { getServerTime } from "../../../shared/supabase/rpc";
import { BOARD_COLUMNS, doseBoardKey, type BoardRow } from "../dose";
import { TooManyDoses } from "./useTodayBoard";

export interface HandoverBoard {
  rows: BoardRow[];
  /** The server's time when this was read, which the window goes by. */
  serverNow: string;
  today: string;
}

/**
 * The doses of the last 24 hours whose recording has opened and that are due,
 * Overdue, Missed, recorded after being Missed, or recorded with a different
 * quantity. The window goes by the server's clock, never the phone's.
 */
export async function readHandover(
  client: SupabaseClient,
): Promise<HandoverBoard> {
  const server = await getServerTime(client);
  const now = new Date(server.now);
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

  const { data, error, count } = await client
    .from("v_dose_board")
    .select(BOARD_COLUMNS, { count: "exact" })
    .lte("opens_at", now.toISOString())
    .gte("scheduled_at", since)
    .or(
      "effective_state.in.(due,overdue,missed)," +
        "and(effective_state.eq.recorded,recorded_after_missed.is.true)," +
        "and(effective_state.eq.recorded,missed_marked_at.not.is.null)," +
        "and(effective_state.eq.recorded,quantity_differs.is.true)",
    )
    .order("scheduled_at")
    .order("display_name")
    .order("medicine_name")
    .order("dose_event_id")
    .retry(false)
    .returns<BoardRow[]>();
  if (error) throw error;
  // A list cut short would silently leave doses out: say so instead.
  if (typeof count === "number" && count > data.length)
    throw new TooManyDoses();

  return { rows: data, serverNow: server.now, today: todayInIndia(now) };
}

/** Read again every minute, because a dose changes state with the clock. */
export function useHandover() {
  const client = useSupabase();

  return useQuery({
    queryKey: [...doseBoardKey, "handover"],
    queryFn: () => readHandover(client),
    networkMode: "always",
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
