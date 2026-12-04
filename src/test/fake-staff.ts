// Just enough of the staff list, `set_staff_active` and `admin-create-staff` for
// the screens. It is not the database or the function. All people are made up.
import type { StaffRow } from "../features/admin/hooks/useStaff";

export const DEMO_PASSWORD = "DEMOtemp1234word";

export const demoStaff = (selfId: string): StaffRow[] => [
  {
    id: selfId,
    full_name: "DEMO Admin",
    role: "admin",
    active: true,
    must_change_password: false,
  },
  {
    id: "00000000-0000-4000-a000-0000000000b2",
    full_name: "DEMO Caregiver",
    role: "caregiver",
    active: true,
    must_change_password: true,
  },
];

type Args = Record<string, unknown>;

export function addFakeStaff(rows: StaffRow[], body: Args) {
  rows.push({
    id: `00000000-0000-4000-a000-${String(900 + rows.length).padStart(12, "0")}`,
    full_name: String(body.full_name).trim(),
    role: body.role as StaffRow["role"],
    active: true,
    must_change_password: true,
  });
  return {
    ok: true,
    user_id: rows.at(-1)!.id,
    temporary_password: DEMO_PASSWORD,
  };
}

export function setFakeStaffActive(rows: StaffRow[], args: Args) {
  rows.find((row) => row.id === args.p_staff_id)!.active = Boolean(
    args.p_active,
  );
}
