import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test } from "vitest";
import type { BoardRow } from "../features/doses/dose";
import { en } from "../shared/i18n/en";
import { demoDose } from "../test/fake-doses";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { demoPrescription } from "../test/fake-prescriptions";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// The Handover screen (SC-07) against mocked network responses. The window and
// the filter are the database's; the screen applies the same rules again.

const words = en.doses;
const text = words.handover;
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const ID = (n: number) =>
  `00000000-0000-4000-f000-0000000005${String(n).padStart(2, "0")}`;
const dose = (n: number, change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: ID(n),
    scheduled_at: at(-30),
    opens_at: at(-90),
    ...change,
  });

beforeEach(() => window.localStorage.clear());

function renderHandover(
  role: "caregiver" | "supervisor",
  options: FakeBackendOptions = {},
) {
  const backend = fakeBackend({
    signedIn: true,
    role,
    residents: demoResidents(),
    ...options,
  });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={["/handover"]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  return backend;
}

const part = (title: string) =>
  screen.getByRole("region", { name: new RegExp(`^${title}`) });

const doses = [
  dose(1, {
    effective_state: "overdue",
    medicine_name: "DEMO Late",
  }),
  dose(2, {
    effective_state: "missed",
    medicine_name: "DEMO Gone",
    scheduled_at: at(-300),
    opens_at: at(-360),
  }),
  dose(3, {
    effective_state: "recorded",
    outcome: "given",
    recorded_after_missed: true,
    recorded_by_name: "DEMO Supervisor",
    recorded_at: at(-10),
    medicine_name: "DEMO After",
  }),
  dose(4, {
    effective_state: "recorded",
    outcome: "given",
    quantity_given: 0.5,
    quantity_differs: true,
    recorded_by_name: "DEMO Caregiver",
    recorded_at: at(-10),
    medicine_name: "DEMO Half",
  }),
  dose(5, {
    effective_state: "recorded",
    outcome: "given",
    medicine_name: "DEMO Usual",
  }),
  dose(6, {
    effective_state: "scheduled",
    scheduled_at: at(300),
    opens_at: at(240),
    medicine_name: "DEMO Tonight",
  }),
  dose(7, {
    effective_state: "overdue",
    scheduled_at: at(-30 * 60),
    opens_at: at(-31 * 60),
    medicine_name: "DEMO Too Old",
  }),
];

describe("what Handover shows", () => {
  test("three parts with counts; recorded the usual way, not open and too old are left out", async () => {
    renderHandover("supervisor", { doses });
    await screen.findByText(/DEMO Late/);

    expect(part(text.needsTitle)).toHaveTextContent(`${text.needsTitle}: 2`);
    expect(within(part(text.needsTitle)).getByText(/DEMO Late/)).toBeVisible();
    expect(within(part(text.needsTitle)).getByText(/DEMO Gone/)).toBeVisible();
    expect(
      within(part(text.afterMissedTitle)).getByText(/DEMO After/),
    ).toBeVisible();
    expect(
      within(part(text.afterMissedTitle)).getByText(/DEMO Supervisor/),
    ).toBeVisible();
    const differs = within(part(text.differsTitle));
    expect(differs.getByText(/DEMO Half/)).toBeVisible();
    expect(differs.getByText(/Different quantity given: 0.5/)).toBeVisible();

    expect(screen.queryByText(/DEMO Usual/)).toBeNull();
    expect(screen.queryByText(/DEMO Tonight/)).toBeNull();
    expect(screen.queryByText(/DEMO Too Old/)).toBeNull();
  });

  test("Overdue comes before Missed", async () => {
    renderHandover("supervisor", { doses });
    await screen.findByText(/DEMO Late/);
    const items = within(part(text.needsTitle)).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("DEMO Late");
    expect(items[1]).toHaveTextContent("DEMO Gone");
  });

  test("a supervisor can open the record sheet from a row", async () => {
    renderHandover("supervisor", { doses });
    const link = await screen.findByRole("link", { name: /DEMO Late/ });
    expect(link).toHaveAttribute("href", `/today/${ID(1)}`);
  });

  test("a caregiver sees the rows but no link to the sheet", async () => {
    renderHandover("caregiver", { doses });
    await screen.findByText(/DEMO Late/);
    expect(screen.queryByRole("link", { name: /DEMO Late/ })).toBeNull();
  });

  test("an empty list says so in each part", async () => {
    renderHandover("caregiver", { doses: [] });
    await screen.findByText(`${text.needsTitle}: 0`);
    expect(screen.getByText(`${text.afterMissedTitle}: 0`)).toBeVisible();
    expect(screen.getByText(`${text.differsTitle}: 0`)).toBeVisible();
  });

  test("waiting prescriptions are listed with a count", async () => {
    renderHandover("supervisor", {
      doses,
      prescriptions: [
        demoPrescription({
          id: "00000000-0000-4000-d000-000000000501",
          resident_id: demoResidents()[0]!.id,
          medicine_name: "DEMO Waiting",
          awaiting_confirmation_since: "2026-01-10T00:00:00Z",
        }),
      ],
    });
    expect(
      await screen.findByRole("region", {
        name: `${words.awaiting.title}: 1`,
      }),
    ).toHaveTextContent("DEMO Waiting");
  });

  test("a stopped prescription says so", async () => {
    renderHandover("supervisor", {
      doses: [
        dose(1, {
          effective_state: "overdue",
          prescription_status: "stopped",
          prescription_stop_effective_on: "2026-01-01",
        }),
      ],
    });
    expect(await screen.findByText(/^Prescription stopped on /)).toBeVisible();
  });

  test("a failed read is said, with Try again", async () => {
    renderHandover("caregiver", { dosesDown: true });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      words.loadFailed,
    );
    expect(screen.getByRole("button", { name: words.retry })).toBeVisible();
  });

  test("a list cut short is refused, not shown with doses missing", async () => {
    renderHandover("caregiver", { doses, dosesTotal: 5000 });
    expect(await screen.findByRole("alert")).toHaveTextContent(words.tooMany);
    expect(screen.queryByText(/DEMO Late/)).toBeNull();
  });
});
