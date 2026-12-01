import { useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { useAuth } from "../features/auth";
import { ServerTimeContext } from "./server-time-context";

// Below the 5 minutes at which the database rejects a reported time (D-031).
export const CLOCK_SKEW_LIMIT_MS = 2 * 60_000;

/** Asks for the server time once per session; true if the phone clock is off. */
export function useClockCheck(): boolean {
  const getServerTime = useContext(ServerTimeContext);
  const { auth } = useAuth();

  const { data: skewMs } = useQuery({
    queryKey: ["server-time", auth.status === "signed-in" ? auth.userId : null],
    queryFn: async () => {
      const sentAt = Date.now();
      const server = await getServerTime();
      const receivedAt = Date.now();
      if (!server) return null;
      // Compare with the middle of the request, so a slow network is not an error.
      const skew = (sentAt + receivedAt) / 2 - Date.parse(server.now);
      return Number.isFinite(skew) ? skew : null;
    },
    // `get_server_time` needs a signed-in, active staff member.
    enabled: auth.status === "signed-in",
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  return typeof skewMs === "number" && Math.abs(skewMs) > CLOCK_SKEW_LIMIT_MS;
}
