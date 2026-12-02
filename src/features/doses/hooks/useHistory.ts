import { useQuery } from "@tanstack/react-query";
import { todayInIndia } from "../../../shared/lib/time";
import { useSupabase } from "../../../shared/supabase/context";
import { getServerTime } from "../../../shared/supabase/rpc";
import { BOARD_COLUMNS, doseBoardKey, type BoardRow } from "../dose";
import { historyRows } from "../history";
import { TooManyDoses } from "./useTodayBoard";

export interface History {
  rows: BoardRow[];
  /** The range that was read: the one asked for, or the last 7 days. */
  from: string;
  to: string;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * One resident's doses for a range of dates. With no range, the last 7 days
 * by the server's clock. The range is of `local_date`, inclusive.
 */
export function useResidentHistory(
  residentId: string,
  range: { from: string; to: string } | null,
) {
  const client = useSupabase();

  return useQuery({
    queryKey: [...doseBoardKey, "history", residentId, range],
    queryFn: async (): Promise<History> => {
      let { from, to } = range ?? { from: "", to: "" };
      if (!range) {
        const now = new Date((await getServerTime(client)).now);
        to = todayInIndia(now);
        from = todayInIndia(new Date(now.getTime() - 6 * DAY));
      }
      const { data, error, count } = await client
        .from("v_dose_board")
        .select(BOARD_COLUMNS, { count: "exact" })
        .eq("resident_id", residentId)
        .gte("local_date", from)
        .lte("local_date", to)
        .order("scheduled_at", { ascending: false })
        .order("medicine_name")
        .order("dose_event_id")
        .retry(false)
        .returns<BoardRow[]>();
      if (error) throw error;
      // A list cut short would leave doses out of a history: say so instead.
      if (typeof count === "number" && count > data.length)
        throw new TooManyDoses();
      return { rows: historyRows(data, residentId, from, to), from, to };
    },
    networkMode: "always",
    retry: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
