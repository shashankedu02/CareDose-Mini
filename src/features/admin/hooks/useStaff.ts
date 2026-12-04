import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import {
  createStaff,
  setStaffActive,
  type NewStaff,
} from "../../../shared/supabase/rpc";

export interface StaffRow {
  id: string;
  full_name: string;
  role: "caregiver" | "supervisor" | "admin";
  active: boolean;
  must_change_password: boolean;
}

const staffKey = ["staff-list"] as const;

/** Every staff member; row level security shows the whole list to an admin. */
export function useStaffList() {
  const client = useSupabase();
  return useQuery({
    queryKey: staffKey,
    queryFn: async () => {
      const { data, error } = await client
        .from("staff_profiles")
        .select("id, full_name, role, active, must_change_password")
        .order("full_name")
        .order("id")
        .retry(false)
        .returns<StaffRow[]>();
      if (error) throw error;
      return data;
    },
    networkMode: "always",
    refetchOnReconnect: true,
    retry: false,
  });
}

export function useCreateStaff() {
  const client = useSupabase();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fields: NewStaff) => createStaff(client, fields),
    networkMode: "always",
    retry: false,
    // The result holds a password: it is not kept once the screen lets go.
    gcTime: 0,
    onSettled: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}

export function useSetStaffActive(id: string) {
  const client = useSupabase();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (active: boolean) => setStaffActive(client, id, active),
    networkMode: "always",
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: staffKey }),
  });
}
