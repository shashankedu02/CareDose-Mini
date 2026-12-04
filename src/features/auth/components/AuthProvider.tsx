import { useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { SupabaseContext } from "../../../shared/supabase/context";
import {
  AuthContext,
  type AuthContextValue,
  type AuthState,
} from "../auth-context";
import { useStaffProfile } from "../hooks/useStaffProfile";
import { forgetRole } from "../known-role";

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useContext(SupabaseContext);
  const queryClient = useQueryClient();
  // `undefined`: the stored session has not been read yet.
  const [userId, setUserId] = useState<string | null | undefined>(
    client ? undefined : null,
  );

  useEffect(() => {
    if (!client) return;
    let current: string | null = null;
    // The callback must not call the client again, or it can deadlock.
    const { data } = client.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      // Nothing one person loaded may stay for the next one on a shared phone.
      if (current && current !== next) queryClient.removeQueries();
      current = next;
      // Not for INITIAL_SESSION without a session: offline, with an expired
      // token, the session is still stored and comes back when online.
      if (event === "SIGNED_OUT") forgetRole();
      setUserId(next);
    });
    return () => data.subscription.unsubscribe();
  }, [client, queryClient]);

  const profile = useStaffProfile(client, userId ?? null);

  let auth: AuthState;
  if (userId === undefined) auth = { status: "loading" };
  else if (userId === null) auth = { status: "signed-out" };
  else if (profile.data?.status === "active") {
    const { role, mustChangePassword } = profile.data;
    auth = { status: "signed-in", role, userId, mustChangePassword };
  } else if (profile.data) auth = { status: "inactive" };
  else if (profile.isError) auth = { status: "unavailable" };
  else auth = { status: "loading" };

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!client) throw new Error("No backend settings");
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    },
    [client],
  );

  const signOut = useCallback(async () => {
    forgetRole();
    // This phone only. The library removes the stored session before it calls
    // the server, so signing out also works offline.
    await client?.auth.signOut({ scope: "local" });
  }, [client]);

  const { refetch } = profile;
  const retry = useCallback(() => void refetch(), [refetch]);

  // Not memoised: the few screens that read this redraw when it changes anyway.
  const value: AuthContextValue = {
    auth,
    configured: client !== null,
    signIn,
    signOut,
    retry,
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}
