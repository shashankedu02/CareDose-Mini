import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { todayInIndia } from "../../../shared/lib/time";
import { useSupabase } from "../../../shared/supabase/context";
import { getServerTime } from "../../../shared/supabase/rpc";
import { BOARD_COLUMNS, doseBoardKey, type BoardRow } from "../dose";

export interface TodayBoard {
  rows: BoardRow[];
  /** Today in India by the server's clock, which the rows were chosen by. */
  today: string;
  /** The server's time when this was read. */
  serverNow: string;
}

/** Thrown when the read hit the server's row limit, so doses may be missing. */
export class TooManyDoses extends Error {
  constructor() {
    super("The dose list was cut short");
  }
}

/**
 * Today's doses, doses open for recording from another date, and unrecorded
 * Overdue or Missed doses of the last 24 hours (API_DOCUMENTATION section 2).
 * The date and the 24 hours go by the server's clock, never the phone's.
 */
export async function readTodayBoard(
  client: SupabaseClient,
): Promise<TodayBoard> {
  const server = await getServerTime(client);
  const now = new Date(server.now);
  const today = todayInIndia(now);
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

  const { data, error, count } = await client
    .from("v_dose_board")
    .select(BOARD_COLUMNS, { count: "exact" })
    // The time has reserved characters, so it is quoted.
    .or(
      `local_date.eq.${today},effective_state.eq.due,` +
        `and(scheduled_at.gte."${since}",effective_state.in.(overdue,missed))`,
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

  return { rows: data, today, serverNow: server.now };
}

/** Read again every minute, because a dose changes state with the clock. */
export function useTodayBoard() {
  const client = useSupabase();

  return useQuery({
    queryKey: [...doseBoardKey, "today"],
    queryFn: () => readTodayBoard(client),
    // Offline, show an error with "Try again" instead of waiting without end.
    networkMode: "always",
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
