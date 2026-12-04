import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "../../../shared/supabase/context";
import {
  createRoundTime,
  updateRoundTime,
  updateSettings,
  type RoundTimeFields,
  type SettingsFields,
} from "../../../shared/supabase/rpc";

export interface SettingsRow {
  home_name: string;
  is_demo: boolean;
  early_record_minutes: number;
  notify_before_minutes: number;
  overdue_after_minutes: number;
  missed_after_minutes: number;
  late_entry_limit_hours: number;
  event_horizon_hours: number;
}

export interface RoundTimeRow {
  id: string;
  label: string;
  slot_time: string;
  sort_order: number;
  active: boolean;
}

// Offline, show an error with "Try again" instead of waiting without end.
const reading = {
  networkMode: "always",
  refetchOnReconnect: true,
  retry: false,
} as const;

// The same key as the prescription screens use, so they read it again too.
const roundTimesKey = ["round-slots"] as const;

export function useSettings() {
  const client = useSupabase();
  return useQuery({
    queryKey: ["app-settings"],
    queryFn: async () => {
      const { data, error } = await client
        .from("app_settings")
        .select(
          "home_name, is_demo, early_record_minutes, notify_before_minutes, " +
            "overdue_after_minutes, missed_after_minutes, " +
            "late_entry_limit_hours, event_horizon_hours",
        )
        .eq("id", 1)
        .retry(false)
        .maybeSingle<SettingsRow>();
      if (error) throw error;
      if (!data) throw new Error("No settings");
      return data;
    },
    ...reading,
  });
}

export function useRoundTimes() {
  const client = useSupabase();
  return useQuery({
    queryKey: [...roundTimesKey, "admin"],
    queryFn: async () => {
      const { data, error } = await client
        .from("round_slots")
        .select("id, label, slot_time, sort_order, active")
        .order("sort_order")
        .order("slot_time")
        .retry(false)
        .returns<RoundTimeRow[]>();
      if (error) throw error;
      return data;
    },
    ...reading,
  });
}

function useWrite<Input, Result>(
  write: (input: Input) => Promise<Result>,
  key: readonly string[],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    // Never held back to be sent later: there are no queued writes (NFR-03).
    networkMode: "always",
    retry: false,
    // Also after a failure: it may have been saved and the reply lost.
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useAddRoundTime() {
  const client = useSupabase();
  return useWrite(
    (fields: RoundTimeFields) => createRoundTime(client, fields),
    roundTimesKey,
  );
}

export function useChangeRoundTime(id: string) {
  const client = useSupabase();
  return useWrite(
    (fields: RoundTimeFields & { active: boolean }) =>
      updateRoundTime(client, id, fields),
    roundTimesKey,
  );
}

export function useSaveSettings() {
  const client = useSupabase();
  return useWrite(
    (fields: SettingsFields) => updateSettings(client, fields),
    ["app-settings"],
  );
}
