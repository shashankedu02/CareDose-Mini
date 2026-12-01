import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { BoardRow } from "../features/doses/dose";
import { en } from "../shared/i18n/en";
import { todayInIndia } from "../shared/lib/time";
import { demoDose } from "../test/fake-doses";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { demoPrescription } from "../test/fake-prescriptions";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// The Today screen (SC-02) against mocked network responses. The rules of the
// view and of record_dose are pgTAP's.

const [bala, asha] = demoResidents() as [
  ReturnType<typeof demoResidents>[number],
  ReturnType<typeof demoResidents>[number],
];
const words = en.doses;
const DAY = 86_400_000;

/** The date of the server's clock, `offset` days away from now. */
const date = (offset = 0) => todayInIndia(new Date(Date.now() + offset * DAY));
/** A time this many minutes from now. */
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();

const ID = (n: number) =>
  `00000000-0000-4000-f000-0000000001${String(n).padStart(2, "0")}`;
const dose = (n: number, change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: ID(n),
    local_date: date(),
    scheduled_at: at(0),
    ...change,
  });

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function renderToday(options: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    signedIn: true,
    role: "caregiver",
    residents: demoResidents(),
    ...options,
  });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={["/today"]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  return backend;
}

const section = (name: string) => screen.getByRole("region", { name });
const offline = () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  fireEvent(window, new Event("offline"));
};

describe("what Today shows", () => {
  test("rounds by time with what needs action first, residents inside, status in words", async () => {
    // One time for the round: two calls could differ by a millisecond.
    const noon = at(-40);
    renderToday({
      doses: [
        dose(1, {
          slot_label: "Evening",
          scheduled_at: at(600),
          effective_state: "scheduled",
          medicine_name: "DEMO Later",
        }),
        dose(2, {
          slot_label: "Morning",
          scheduled_at: at(-300),
          effective_state: "recorded",
          outcome: "given",
          recorded_by_name: "DEMO Supervisor",
          recorded_at: at(-290),
          medicine_name: "DEMO Done",
        }),
        dose(3, {
          slot_label: "Noon",
          scheduled_at: noon,
          effective_state: "overdue",
          medicine_name: "DEMO Late",
          display_name: "DEMO Resident Asha",
          room: null,
          resident_id: asha.id,
        }),
        dose(4, {
          slot_label: "Noon",
          scheduled_at: noon,
          effective_state: "due",
          medicine_name: "DEMO Open",
        }),
      ],
    });

    await screen.findByText("DEMO Late");
    const rounds = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent ?? "");
    expect(rounds).toHaveLength(3);
    expect(rounds[0]).toMatch(/^Noon, /);
    expect(rounds[1]).toMatch(/^Evening, /);
    expect(rounds[2]).toMatch(/^Morning, /);

    // Asha has the Overdue dose, so she comes before Bala, who has a Due one.
    const residents = screen
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent ?? "");
    expect(residents.slice(0, 2)).toEqual([
      "DEMO Resident Asha",
      "DEMO Resident Bala (Room 12)",
    ]);

    const row = (medicine: string) => screen.getByText(medicine).closest("li")!;
    expect(row("DEMO Late")).toHaveTextContent(words.status.overdue);
    expect(row("DEMO Open")).toHaveTextContent(words.status.due);
    expect(row("DEMO Later")).toHaveTextContent(words.status.scheduled);
    expect(row("DEMO Done")).toHaveTextContent(words.status.given);
    expect(row("DEMO Done")).toHaveTextContent("DEMO Supervisor");
    expect(row("DEMO Open")).toHaveTextContent("1 Tablet");
  });

  test("every status has its word: Missed, Skipped and Refused too", async () => {
    renderToday({
      doses: [
        dose(1, { effective_state: "missed", medicine_name: "DEMO M" }),
        dose(2, {
          effective_state: "recorded",
          outcome: "skipped",
          medicine_name: "DEMO S",
        }),
        dose(3, {
          effective_state: "recorded",
          outcome: "refused",
          medicine_name: "DEMO R",
        }),
      ],
    });

    await screen.findByText("DEMO M");
    const row = (medicine: string) => screen.getByText(medicine).closest("li")!;
    expect(row("DEMO M")).toHaveTextContent(words.status.missed);
    expect(row("DEMO S")).toHaveTextContent(words.status.skipped);
    expect(row("DEMO R")).toHaveTextContent(words.status.refused);
  });

  test("a cancelled dose is not shown", async () => {
    renderToday({
      doses: [
        dose(1, { medicine_name: "DEMO Shown" }),
        dose(2, { effective_state: "cancelled", medicine_name: "DEMO Hidden" }),
      ],
    });

    await screen.findByText("DEMO Shown");
    expect(screen.queryByText("DEMO Hidden")).toBeNull();
    expect(page()).not.toContain(words.status.cancelled);
  });

  test("a dose opens its record sheet", async () => {
    renderToday({ doses: [dose(1, { medicine_name: "DEMO Open" })] });

    const link = await screen.findByRole("link", { name: /DEMO Open/ });
    expect(link).toHaveAttribute("href", `/today/${ID(1)}`);
  });

  test("a recorded dose shows who recorded it and a different quantity", async () => {
    renderToday({
      doses: [
        dose(1, {
          effective_state: "recorded",
          outcome: "given",
          quantity_given: 0.5,
          quantity_differs: true,
          recorded_by_name: "DEMO Supervisor",
          recorded_at: at(-5),
          recorded_after_missed: true,
        }),
      ],
    });

    await screen.findByText(`${words.differentQuantity}: 0.5`);
    expect(page()).toContain(`${words.recordedBy} DEMO Supervisor`);
    expect(page()).toContain(words.afterMissed);
  });

  test("a removed record says a supervisor must enter it again", async () => {
    renderToday({
      doses: [
        dose(1, {
          effective_state: "overdue",
          head_entry_type: "void",
          has_voided_record: true,
        }),
      ],
    });

    expect(await screen.findByText(words.voided)).toBeVisible();
  });

  test("no doses: it says so", async () => {
    renderToday();

    expect(await screen.findByText(words.empty)).toBeVisible();
  });
});

describe("the date, Earlier and open doses of another date", () => {
  test("Earlier holds Overdue and Missed doses of the last 24 hours, not today's", async () => {
    renderToday({
      doses: [
        dose(1, {
          local_date: date(-1),
          scheduled_at: at(-600),
          effective_state: "missed",
          medicine_name: "DEMO Yesterday",
        }),
        dose(2, {
          effective_state: "overdue",
          scheduled_at: at(-40),
          medicine_name: "DEMO Today",
        }),
      ],
    });

    await screen.findByText("DEMO Yesterday");
    const earlier = section(words.earlierTitle);
    expect(within(earlier).getByText("DEMO Yesterday")).toBeVisible();
    expect(within(earlier).queryByText("DEMO Today")).toBeNull();
    expect(
      within(section(words.todayTitle)).getByText("DEMO Today"),
    ).toBeVisible();
  });

  test("a dose open for recording from another date is in the rounds, with its date", async () => {
    renderToday({
      doses: [
        dose(1, {
          local_date: date(-1),
          scheduled_at: at(20),
          effective_state: "due",
          medicine_name: "DEMO Past midnight",
        }),
      ],
    });

    await screen.findByText("DEMO Past midnight");
    expect(
      within(section(words.todayTitle)).getByText("DEMO Past midnight"),
    ).toBeVisible();
    expect(screen.queryByText(words.earlierTitle)).toBeNull();
  });

  test("the date is the server's, not the phone's", async () => {
    // The server is two days ahead. Its today's Overdue dose is not "Earlier".
    renderToday({
      clockOffsetMs: 2 * DAY,
      doses: [
        dose(1, {
          local_date: date(2),
          scheduled_at: at(2 * 24 * 60 - 40),
          effective_state: "overdue",
          medicine_name: "DEMO Server today",
        }),
      ],
    });

    await screen.findByText("DEMO Server today");
    expect(screen.queryByText(words.earlierTitle)).toBeNull();
    expect(
      within(section(words.todayTitle)).getByText("DEMO Server today"),
    ).toBeVisible();
  });
});

describe("the stopped notice (D-060, D-068 d)", () => {
  const stopped = (date: string) => ({
    prescription_status: "stopped" as const,
    prescription_stop_effective_on: date,
  });
  const notice = (stopDate: string) =>
    en.doses.stoppedNotice.replace("<date>", stopDate);

  test("once the stop date has arrived, on today's and yesterday's doses", async () => {
    renderToday({
      doses: [
        dose(1, { ...stopped(date()), medicine_name: "DEMO Kept today" }),
        dose(2, {
          ...stopped(date()),
          local_date: date(-1),
          scheduled_at: at(-700),
          effective_state: "overdue",
          medicine_name: "DEMO Kept yesterday",
        }),
      ],
    });

    await screen.findByText("DEMO Kept today");
    for (const medicine of ["DEMO Kept today", "DEMO Kept yesterday"]) {
      expect(screen.getByText(medicine).closest("li")).toHaveTextContent(
        "Prescription stopped on",
      );
      expect(screen.getByText(medicine).closest("li")).toHaveTextContent(
        "Confirm with the supervisor before giving",
      );
    }
    expect(notice("<date>")).toBe(
      "Prescription stopped on <date>. Confirm with the supervisor before giving",
    );
  });

  test("before the stop date, a small line says when it will stop", async () => {
    renderToday({
      doses: [dose(1, { ...stopped(date(3)), medicine_name: "DEMO Soon" })],
    });

    await screen.findByText("DEMO Soon");
    const item = screen.getByText("DEMO Soon").closest("li")!;
    expect(item).toHaveTextContent("Will stop on");
    expect(item).not.toHaveTextContent("Prescription stopped on");
  });

  test("an active prescription shows neither", async () => {
    renderToday({ doses: [dose(1, { medicine_name: "DEMO Plain" })] });

    await screen.findByText("DEMO Plain");
    expect(page()).not.toContain("stopped on");
    expect(page()).not.toContain("Will stop");
  });
});

describe("prescriptions awaiting confirmation (D-065, D-068 e)", () => {
  const waiting = (n: number, change = {}) =>
    demoPrescription({
      id: `00000000-0000-4000-d000-0000000002${String(n).padStart(2, "0")}`,
      resident_id: bala.id,
      awaiting_confirmation_since: "2026-01-10T00:00:00Z",
      ...change,
    });

  test("a section with the count at the top, naming the resident and medicine", async () => {
    renderToday({
      doses: [dose(1)],
      prescriptions: [
        waiting(1, { medicine_name: "DEMO Wait A" }),
        waiting(2, { medicine_name: "DEMO Wait B", resident_id: asha.id }),
      ],
    });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: `${words.awaiting.title}: 2`,
    });
    // At the top: before everything else on the screen.
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toBe(heading);
    const list = heading.closest("section")!;
    expect(list).toHaveTextContent("DEMO Resident Bala: DEMO Wait A");
    expect(list).toHaveTextContent("DEMO Resident Asha: DEMO Wait B");
    expect(
      within(list).getAllByRole("link", { name: /^Open: / })[0],
    ).toHaveAttribute("href", `/residents/${bala.id}`);
  });

  test("none waiting, no section", async () => {
    renderToday({ doses: [dose(1, { medicine_name: "DEMO Plain" })] });

    await screen.findByText("DEMO Plain");
    expect(screen.queryByText(new RegExp(words.awaiting.title))).toBeNull();
  });

  test("one whose stop date has arrived, or that ended, is not listed", async () => {
    renderToday({
      doses: [dose(1)],
      prescriptions: [
        waiting(1, {
          status: "stopped",
          stop_effective_on: date(),
          stop_reason: "DEMO",
        }),
        waiting(2, { end_date: date(-1) }),
      ],
    });

    await screen.findByText("DEMO Medicine A");
    expect(screen.queryByText(new RegExp(words.awaiting.title))).toBeNull();
  });

  test("of an inactive resident is not listed", async () => {
    renderToday({
      doses: [dose(1)],
      prescriptions: [waiting(1, { resident_id: demoResidents()[2]!.id })],
    });

    await screen.findByText("DEMO Medicine A");
    expect(screen.queryByText(new RegExp(words.awaiting.title))).toBeNull();
  });
});

describe("when the list cannot be read", () => {
  test("no reading at all: a message and Try again, which works", async () => {
    const backend = renderToday({ dosesDown: true, doses: [dose(1)] });

    expect(await screen.findByText(words.loadFailed)).toBeVisible();
    backend.server.dosesDown = false;
    await userEvent.click(screen.getByRole("button", { name: words.retry }));

    expect(await screen.findByText("DEMO Medicine A")).toBeVisible();
    expect(screen.queryByText(words.loadFailed)).toBeNull();
  });

  test("a list cut short says so and shows no doses as if complete", async () => {
    renderToday({ doses: [dose(1)], dosesTotal: 1500 });

    expect(await screen.findByText(words.tooMany)).toBeVisible();
    expect(screen.queryByText("DEMO Medicine A")).toBeNull();
  });

  test("offline, the last list stays with a warning that it may be out of date", async () => {
    renderToday({ doses: [dose(1)] });
    await screen.findByText("DEMO Medicine A");

    offline();

    expect(await screen.findByText(words.refreshFailed)).toBeVisible();
    expect(screen.getByText("DEMO Medicine A")).toBeVisible();
  });

  test("the waiting prescriptions failing to load is said, not hidden", async () => {
    renderToday({ doses: [dose(1)], prescriptionsDown: true });

    expect(await screen.findByText(words.awaiting.checkFailed)).toBeVisible();
    expect(screen.getByText("DEMO Medicine A")).toBeVisible();
  });

  test("the doses are read from the board, never from the tables", async () => {
    const backend = renderToday({ doses: [dose(1)] });
    await screen.findByText("DEMO Medicine A");

    const paths = backend.requests.map((request) => request.path);
    expect(paths).toContain("/rest/v1/v_dose_board");
    expect(paths).not.toContain("/rest/v1/dose_events");
    expect(paths).not.toContain("/rest/v1/dose_records");
  });
});

function page() {
  return screen.getByRole("main").textContent ?? "";
}
