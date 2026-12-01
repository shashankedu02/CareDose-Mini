// Just enough of the `residents` table and its two functions for the screens.
// It is not the database: the real rules are tested by pgTAP. Names are made up.

export interface ResidentRow {
  id: string;
  display_name: string;
  room: string | null;
  allergy_note: string | null;
  active: boolean;
}

export const demoResidents = (): ResidentRow[] => [
  {
    id: "00000000-0000-4000-c000-000000000001",
    display_name: "DEMO Resident Bala",
    room: "12",
    allergy_note: "DEMO note: peanuts",
    active: true,
  },
  {
    id: "00000000-0000-4000-c000-000000000002",
    display_name: "DEMO Resident Asha",
    room: null,
    allergy_note: null,
    active: true,
  },
  {
    id: "00000000-0000-4000-c000-000000000003",
    display_name: "DEMO Resident Chitra",
    room: "3",
    allergy_note: null,
    active: false,
  },
];

/** `GET /rest/v1/residents` with the filters the app uses. */
export function selectResidents(rows: ResidentRow[], query: URLSearchParams) {
  const id = query.get("id")?.replace(/^eq\./, "");
  return rows
    .filter((row) => !id || row.id === id)
    .filter((row) => query.get("active") !== "eq.true" || row.active)
    .sort((a, b) => a.display_name.localeCompare(b.display_name));
}

type Args = Record<string, unknown>;

const text = (value: unknown) => String(value ?? "");
const trimmed = (value: unknown) =>
  text(value).replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");

/** `create_resident` and `update_resident`; returns the id that was written. */
export function writeResident(rows: ResidentRow[], args: Args): string {
  const fields = {
    display_name: trimmed(args.p_display_name),
    room: trimmed(args.p_room) || null,
    allergy_note: trimmed(args.p_allergy_note)
      ? text(args.p_allergy_note)
      : null,
  };
  const existing = rows.find((row) => row.id === args.p_resident_id);
  if (existing) {
    Object.assign(existing, fields, { active: args.p_active });
    return existing.id;
  }
  const number = String(rows.length + 1).padStart(12, "0");
  const id = `00000000-0000-4000-c000-${number}`;
  rows.push({ id, ...fields, active: true });
  return id;
}
