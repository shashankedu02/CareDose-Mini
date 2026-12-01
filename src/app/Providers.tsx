import type { SupabaseClient } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AuthProvider } from "../features/auth";
import {
  unavailableServerTime,
  type GetServerTime,
} from "../shared/lib/server-time";
import { SupabaseContext } from "../shared/supabase/context";
import { getServerTime as callGetServerTime } from "../shared/supabase/rpc";
import { ServerTimeContext } from "./server-time-context";

interface Props {
  /** `null` when the app has no backend settings. */
  supabase: SupabaseClient | null;
  /** Left out, it is the `get_server_time` database function. */
  getServerTime?: GetServerTime;
  children: ReactNode;
}

export function Providers({ supabase, getServerTime, children }: Props) {
  const [queryClient] = useState(() => new QueryClient());
  const serverTime =
    getServerTime ??
    (supabase ? () => callGetServerTime(supabase) : unavailableServerTime);

  return (
    <QueryClientProvider client={queryClient}>
      <SupabaseContext value={supabase}>
        <AuthProvider>
          <ServerTimeContext value={serverTime}>{children}</ServerTimeContext>
        </AuthProvider>
      </SupabaseContext>
    </QueryClientProvider>
  );
}
