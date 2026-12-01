import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test } from "vitest";
import type { BoardRow } from "../features/doses/dose";
import { en } from "../shared/i18n/en";
import { todayInIndia } from "../shared/lib/time";
import { demoDose, DOSE_RESIDENT } from "../test/fake-doses";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// One resident's history inside SC-05, against mocked network responses.

const words = en.doses;
const text = words.history;
const DAY = 86_400_000;
const date = (offset = 0) => todayInIndia(new Date(Date.now() + offset * DAY));
const ID = (n: number) =>
  `00000000-0000-4000-f000-0000000008${String(n).padStart(2, "0")}`;
const dose = (n: number, change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: ID(n),
    local_date: date(),
    scheduled_at: new Date(Date.now() - 3_600_000).toISOString(),
    ...change,
  });

beforeEach(() => window.localStorage.clear());

function renderHistory(options: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    signedIn: true,
    role: "supervisor",
    residents: demoResidents(),
    ...options,
  });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={[`/residents/${DOSE_RESIDENT}`]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  return backend;
}

const history = () => screen.getByRole("region", { name: text.title });

describe("a resident's history", () => {
  test("shows outcome, who, when, the quantity and a Missed marker, newest date first", async () => {
    renderHistory({
      doses: [
        dose(1, {
          local_date: date(-1),
          scheduled_at: new Date(Date.now() - DAY).toISOString(),
          effective_state: "recorded",
          outcome: "given",
          recorded_after_missed: true,
          recorded_by_name: "DEMO Supervisor",
          recorded_at: new Date(Date.now() - DAY + 3_000_000).toISOString(),
          medicine_name: "DEMO Yesterday",
        }),
        dose(2, {
          effective_state: "recorded",
          outcome: "given",
          quantity_given: 0.5,
          quantity_differs: true,
          recorded_by_name: "DEMO Caregiver",
          recorded_at: new Date().toISOString(),
          medicine_name: "DEMO Half",
        }),
        dose(3, { effective_state: "missed", medicine_name: "DEMO Gone" }),
        dose(4, {
          effective_state: "recorded",
          outcome: "skipped",
          medicine_name: "DEMO Skip",
          recorded_by_name: "DEMO Caregiver",
          recorded_at: new Date().toISOString(),
        }),
      ],
    });
    await within(
      await screen.findByRole("region", { name: text.title }),
    ).findByText(/DEMO Half/);

    const days = within(history())
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(days).toHaveLength(2);
    const today = within(history())
      .getByText(/DEMO Half/)
      .closest("li")!;
    expect(today).toHaveTextContent("DEMO Caregiver");
    expect(today).toHaveTextContent("Different quantity given: 0.5");
    expect(
      within(history())
        .getByText(/DEMO Gone/)
        .closest("li"),
    ).toHaveTextContent(words.status.missed);
    expect(
      within(history())
        .getByText(/DEMO Skip/)
        .closest("li"),
    ).toHaveTextContent(words.status.skipped);
    const yesterday = within(history())
      .getByText(/DEMO Yesterday/)
      .closest("li")!;
    expect(yesterday).toHaveTextContent(words.afterMissed);
    expect(yesterday).toHaveTextContent("DEMO Supervisor");
  });

  test("shows only this resident's doses", async () => {
    renderHistory({
      doses: [
        dose(1, { medicine_name: "DEMO Mine" }),
        dose(2, {
          medicine_name: "DEMO Other",
          resident_id: "00000000-0000-4000-c000-000000000002",
        }),
      ],
    });
    await within(
      await screen.findByRole("region", { name: text.title }),
    ).findByText(/DEMO Mine/);
    expect(screen.queryByText(/DEMO Other/)).toBeNull();
  });

  test("a record that was corrected says so", async () => {
    renderHistory({
      doses: [
        dose(1, {
          effective_state: "recorded",
          outcome: "given",
          head_entry_type: "correction",
          recorded_by_name: "DEMO Supervisor",
          recorded_at: new Date().toISOString(),
        }),
      ],
    });
    expect(await screen.findByText(text.corrected)).toBeVisible();
  });

  test("the date filter narrows the list to the dates chosen", async () => {
    renderHistory({
      doses: [
        dose(1, { medicine_name: "DEMO Now" }),
        dose(2, {
          medicine_name: "DEMO Last Month",
          local_date: date(-30),
          scheduled_at: new Date(Date.now() - 30 * DAY).toISOString(),
        }),
      ],
    });
    await within(
      await screen.findByRole("region", { name: text.title }),
    ).findByText(/DEMO Now/);
    expect(screen.queryByText(/DEMO Last Month/)).toBeNull();

    fireEvent.change(screen.getByLabelText(text.from), {
      target: { value: date(-31) },
    });
    fireEvent.click(screen.getByRole("button", { name: text.show }));
    expect(await screen.findByText(/DEMO Last Month/)).toBeVisible();
  });

  test("a first date after the last date is refused", async () => {
    renderHistory({ doses: [] });
    await screen.findByText(text.empty);
    fireEvent.change(screen.getByLabelText(text.from), {
      target: { value: date(1) },
    });
    expect(screen.getByText(text.badRange)).toBeVisible();
    expect(screen.getByRole("button", { name: text.show })).toBeDisabled();
  });

  test("no doses says so", async () => {
    renderHistory({ doses: [] });
    expect(await screen.findByText(text.empty)).toBeVisible();
  });

  test("a failed read is said, with Try again", async () => {
    renderHistory({ dosesDown: true });
    expect(
      await within(
        await screen.findByRole("region", { name: text.title }),
      ).findByText(text.loadFailed),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: words.retry })).toBeVisible();
  });

  test("a list cut short is refused", async () => {
    renderHistory({ doses: [dose(1)], dosesTotal: 5000 });
    expect(await screen.findByText(text.tooMany)).toBeVisible();
    expect(screen.queryByText(/DEMO Medicine A/)).toBeNull();
  });
});
