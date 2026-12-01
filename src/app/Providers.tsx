import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { StubAuthProvider, type StubRole } from "../features/auth";
import {
  unavailableServerTime,
  type GetServerTime,
} from "../shared/lib/server-time";
import { ServerTimeContext } from "./server-time-context";

interface Props {
  /** Stub only, until T-011. Left out, it is read from the browser. */
  role?: StubRole;
  getServerTime?: GetServerTime;
  children: ReactNode;
}

export function Providers({
  role,
  getServerTime = unavailableServerTime,
  children,
}: Props) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <StubAuthProvider role={role}>
        <ServerTimeContext value={getServerTime}>{children}</ServerTimeContext>
      </StubAuthProvider>
    </QueryClientProvider>
  );
}
