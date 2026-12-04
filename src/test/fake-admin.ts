// Just enough of `app_settings` and the three T-031 functions for the screens.
// It is not the database: the real rules are tested by pgTAP.
import type { SettingsRow } from "../features/admin/hooks/useSettings";
import type { SlotRow } from "./fake-prescriptions";

export const demoSettings = (): SettingsRow => ({
  home_name: "DEMO Home",
  is_demo: true,
  early_record_minutes: 60,
  notify_before_minutes: 10,
  overdue_after_minutes: 30,
  missed_after_minutes: 120,
  late_entry_limit_hours: 12,
  event_horizon_hours: 48,
});

type Args = Record<string, unknown>;

/** `create_round_slot`, `update_round_slot` or `update_settings`. */
export function writeFakeAdmin(
  name: string,
  settings: SettingsRow,
  slots: SlotRow[],
  args: Args,
) {
  if (name === "update_settings") {
    Object.assign(settings, {
      home_name: args.p_home_name,
      is_demo: args.p_is_demo,
      early_record_minutes: args.p_early_record_minutes,
      notify_before_minutes: args.p_notify_before_minutes,
      overdue_after_minutes: args.p_overdue_after_minutes,
      missed_after_minutes: args.p_missed_after_minutes,
      late_entry_limit_hours: args.p_late_entry_limit_hours,
      event_horizon_hours: args.p_event_horizon_hours,
    });
    return;
  }
  const change = {
    label: String(args.p_label),
    slot_time: `${String(args.p_slot_time)}:00`,
    sort_order: Number(args.p_sort_order),
  };
  if (name === "create_round_slot") {
    slots.push({
      id: `00000000-0000-4000-c000-${String(900 + slots.length).padStart(12, "0")}`,
      active: true,
      ...change,
    });
    return;
  }
  const slot = slots.find((item) => item.id === args.p_slot_id)!;
  Object.assign(slot, change, { active: args.p_active });
}
