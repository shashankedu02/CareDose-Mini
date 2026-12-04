import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { isRole, type Role } from "../auth-context";
import {
  forgetRole,
  readKnownRole,
  rememberRole,
  removalCount,
} from "../known-role";

export type StaffAccess =
  | { status: "active"; role: Role; mustChangePassword: boolean }
  | { status: "inactive" };

async function readStaffAccess(
  client: SupabaseClient,
  userId: string,
): Promise<StaffAccess> {
  const askedAt = removalCount();
  const { data, error, status } = await client
    .from("staff_profiles")
    .select("role, active, must_change_password")
    .eq("id", userId)
    // The library would wait several seconds between retries while offline.
    .retry(false)
    .maybeSingle<{
      role: unknown;
      active: unknown;
      must_change_password?: unknown;
    }>();

  if (error) {
    // Status 0: no answer at all. Any answer from the server, even an error,
    // is not "offline", and the remembered role is not used.
    const known = status === 0 ? readKnownRole(userId) : null;
    // Offline nothing can be changed anyway, so nobody is held back.
    if (known) {
      return { status: "active", role: known, mustChangePassword: false };
    }
    throw error;
  }

  // Row level security shows a deactivated person no row at all, the same as
  // someone with no profile (DATABASE_SCHEMA section 7).
  if (!data || data.active !== true) {
    forgetRole();
    return { status: "inactive" };
  }
  if (!isRole(data.role)) throw new Error("Unknown role");

  rememberRole(userId, data.role, askedAt);
  return {
    status: "active",
    role: data.role,
    mustChangePassword: data.must_change_password === true,
  };
}

/**
 * The signed-in person's own staff profile. It is read again when the app comes
 * back to the front or back online, so a deactivation is noticed.
 */
export function useStaffProfile(
  client: SupabaseClient | null,
  userId: string | null,
) {
  return useQuery({
    queryKey: ["staff-profile", userId],
    queryFn: () => {
      if (!client || !userId) throw new Error("Not signed in");
      return readStaffAccess(client, userId);
    },
    enabled: Boolean(client && userId),
    // Run while offline too: that is when the remembered role is needed.
    networkMode: "always",
    refetchOnReconnect: true,
    retry: false,
  });
}
