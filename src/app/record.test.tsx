import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { BoardRow } from "../features/doses/dose";
import { en } from "../shared/i18n/en";
import { demoDose } from "../test/fake-doses";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { App } from "./App";
import { Providers } from "./Providers";

// The record sheet (SC-03) against mocked network responses. The rules of
// record_dose are pgTAP's; here is what the screen offers, asks and says.

const words = en.doses.sheet;
const RECORD = "/rest/v1/rpc/record_dose";
const ID = "00000000-0000-4000-f000-000000000201";

/** A time this many minutes from now. */
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
/** A time as the form's date and time box holds it, in India. */
const inIndia = (minutes: number) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(Date.now() + minutes * 60_000));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

/** A dose that is due now. */
const due = (change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: ID,
    scheduled_at: at(-10),
    opens_at: at(-70),
    effective_state: "due",
    strength_text: "DEMO 5 mg",
    instruction_note: "DEMO take with water",
    planned_quantity: 1,
    ...change,
  });

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function renderSheet(
  options: FakeBackendOptions = {},
  role: "caregiver" | "supervisor" = "caregiver",
) {
  const backend = fakeBackend({
    signedIn: true,
    role,
    residents: [],
    doses: [due()],
    ...options,
  });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={[`/today/${ID}`]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  const sent = () =>
    backend
      .calls(RECORD)
      .map((call) => JSON.parse(call.body) as Record<string, unknown>);
  return { ...backend, sent, user: userEvent.setup() };
}

const button = (name: string) => screen.getByRole("button", { name });
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const page = () => screen.getByRole("main").textContent ?? "";
const offline = () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  fireEvent(window, new Event("offline"));
};

/** Waits until the sheet has read the dose again and the buttons are live. */
async function ready(name = words.given) {
  await waitFor(() => expect(button(name)).toBeEnabled());
}

describe("what the sheet shows (TC-D-11, TC-V-06)", () => {
  test("the dose, both notes as text, and the required sentence", async () => {
    renderSheet();
    await ready();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      words.title,
    );
    expect(page()).toContain("DEMO Resident Bala (Room 12)");
    expect(page()).toContain("DEMO Medicine A (DEMO 5 mg)");
    expect(page()).toContain("1 Tablet");
    expect(page()).toContain("DEMO note: peanuts");
    expect(page()).toContain("DEMO take with water");
    expect(screen.getByText(en.doses.status.due)).toBeVisible();
    expect(
      screen.getByText(
        "You are confirming what you did. CareDose cannot check that the medicine was taken.",
      ),
    ).toBeVisible();
  });

  test("no notes entered: it says so", async () => {
    renderSheet({
      doses: [due({ allergy_note: null, instruction_note: null })],
    });
    await ready();

    expect(page()).toContain(en.residents.noAllergyNote);
    expect(page()).toContain(words.noInstruction);
  });

  test("a dose of a stopped prescription shows the notice and can still be recorded", async () => {
    const backend = renderSheet({
      doses: [
        due({
          prescription_status: "stopped",
          prescription_stop_effective_on: "2026-01-01",
        }),
      ],
    });
    await ready();

    expect(page()).toContain("Prescription stopped on 1 Jan 2026");
    expect(page()).toContain("Confirm with the supervisor before giving");
    await backend.user.click(button(words.given));
    await screen.findByText(words.saved);
    expect(backend.sent()).toHaveLength(1);
  });
});

describe("recording Given, Skipped and Refused, once", () => {
  test("one tap on Given records it, with the planned quantity", async () => {
    const backend = renderSheet();
    await ready();

    await backend.user.click(button(words.given));

    expect(await screen.findByText(words.saved)).toBeVisible();
    const [call] = backend.sent();
    expect(call).toMatchObject({
      p_dose_event_id: ID,
      p_outcome: "given",
      p_quantity_given: "1",
      p_reason: null,
    });
    expect(call?.p_idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(String(call?.p_reported_at))).toBeLessThanOrEqual(
      Date.now() + 1000,
    );
    // The saved record is shown, with who made it.
    expect(page()).toContain(words.recordedTitle);
    expect(page()).toContain("Recorded by DEMO Staff");
    expect(screen.queryByRole("button", { name: words.given })).toBeNull();
  });

  test("a double tap records it once", async () => {
    let release = () => {};
    const holdWrite = new Promise<void>((resolve) => (release = resolve));
    const backend = renderSheet({ holdWrite });
    await ready();

    await backend.user.dblClick(button(words.given));

    expect(button(words.saving)).toBeDisabled();
    release();
    await screen.findByText(words.saved);
    expect(backend.sent()).toHaveLength(1);
  });

  test.each([
    ["skipped", words.skipped, words.saveAs.skipped, words.why.skipped],
    ["refused", words.refused, words.saveAs.refused, words.why.refused],
  ] as const)(
    "%s needs a reason of 3 to 500 characters",
    async (outcome, start, save, why) => {
      const backend = renderSheet();
      await ready();

      await backend.user.click(button(start));
      expect(screen.getByText(why)).toBeVisible();
      expect(backend.sent()).toEqual([]);

      await backend.user.click(button(save));
      expect(
        await screen.findByText(words.invalid.reasonMissing),
      ).toBeVisible();
      await backend.user.type(box(words.reasonLabel), "ab");
      await backend.user.click(button(save));
      expect(await screen.findByText(words.invalid.reasonLength)).toBeVisible();
      expect(backend.sent()).toEqual([]);

      await backend.user.type(box(words.reasonLabel), "c");
      await backend.user.click(button(save));
      await screen.findByText(words.saved);
      expect(backend.sent()).toEqual([
        expect.objectContaining({
          p_outcome: outcome,
          p_quantity_given: null,
          p_reason: "abc",
        }),
      ]);
    },
  );

  test("a different quantity needs a reason, and is flagged on the saved record", async () => {
    const backend = renderSheet();
    await ready();

    await backend.user.click(button(words.differentQuantity));
    // The planned quantity is the starting point.
    expect(box(words.quantityLabel).value).toBe("1");
    await backend.user.clear(box(words.quantityLabel));
    await backend.user.type(box(words.quantityLabel), "0.5");
    expect(screen.getByText(words.why.quantity)).toBeVisible();
    await backend.user.click(button(words.saveAs.given));
    expect(await screen.findByText(words.invalid.reasonMissing)).toBeVisible();
    expect(backend.sent()).toEqual([]);

    await backend.user.type(box(words.reasonLabel), "DEMO half the dose");
    await backend.user.click(button(words.saveAs.given));

    await screen.findByText(words.saved);
    expect(backend.sent()).toEqual([
      expect.objectContaining({
        p_outcome: "given",
        p_quantity_given: "0.5",
        p_reason: "DEMO half the dose",
      }),
    ]);
    expect(page()).toContain(`${words.quantityLabel}: 0.5`);
    expect(page()).toContain(en.doses.differentQuantity);
  });

  test("the same quantity typed again needs no reason", async () => {
    const backend = renderSheet();
    await ready();

    await backend.user.click(button(words.differentQuantity));
    expect(screen.queryByLabelText(words.reasonLabel)).toBeNull();
    await backend.user.click(button(words.saveAs.given));

    await screen.findByText(words.saved);
    expect(backend.sent()[0]).toMatchObject({ p_quantity_given: "1" });
  });

  test("a quantity that cannot be stored is refused, not rounded", async () => {
    const backend = renderSheet();
    await ready();
    await backend.user.click(button(words.differentQuantity));

    for (const typed of ["0", "1000", "0.333", "abc"]) {
      await backend.user.clear(box(words.quantityLabel));
      await backend.user.type(box(words.quantityLabel), typed);
      await backend.user.click(button(words.saveAs.given));
      expect(await screen.findByText(words.invalid.quantity)).toBeVisible();
    }
    expect(backend.sent()).toEqual([]);
  });

  test("Choose again goes back to the three buttons", async () => {
    const backend = renderSheet();
    await ready();

    await backend.user.click(button(words.skipped));
    await backend.user.click(button(words.change));

    expect(button(words.given)).toBeVisible();
    expect(button(words.refused)).toBeVisible();
  });
});

describe("a dose that is closed to this person", () => {
  test("not yet due: when it opens, and no buttons", async () => {
    renderSheet({
      doses: [due({ effective_state: "scheduled", opens_at: at(30) })],
    });

    expect(await screen.findByText(/^Recording opens at /)).toBeVisible();
    expect(screen.queryByRole("button", { name: words.given })).toBeNull();
  });

  test("Missed: a caregiver is told to tell the supervisor", async () => {
    renderSheet({ doses: [due({ effective_state: "missed" })] });

    expect(await screen.findByText(words.missedCaregiver)).toBeVisible();
    expect(screen.queryByRole("button", { name: words.given })).toBeNull();
  });

  test("a removed record: a supervisor must enter it again, for both roles", async () => {
    for (const role of ["caregiver", "supervisor"] as const) {
      const { unmount } = renderForRole(role);
      expect(await screen.findByText(words.voided)).toBeVisible();
      expect(screen.queryByRole("button", { name: words.given })).toBeNull();
      unmount();
    }

    function renderForRole(role: "caregiver" | "supervisor") {
      const backend = fakeBackend({
        signedIn: true,
        role,
        doses: [
          due({
            effective_state: "overdue",
            head_entry_type: "void",
            has_voided_record: true,
          }),
        ],
      });
      return render(
        <Providers supabase={backend.client}>
          <MemoryRouter initialEntries={[`/today/${ID}`]}>
            <App />
          </MemoryRouter>
        </Providers>,
      );
    }
  });

  test("already recorded: the record is shown, with no buttons", async () => {
    renderSheet({
      doses: [
        due({
          effective_state: "recorded",
          outcome: "skipped",
          recorded_by_name: "DEMO Supervisor",
          recorded_at: at(-5),
        }),
      ],
    });

    expect(await screen.findByText(words.recordedTitle)).toBeVisible();
    expect(page()).toContain("Recorded by DEMO Supervisor");
    expect(screen.queryByRole("button", { name: words.given })).toBeNull();
  });

  test("an address that is no dose on the board says so", async () => {
    renderSheet({ doses: [] });

    expect(await screen.findByText(words.gone)).toBeVisible();
  });
});

describe("a late entry by a supervisor (FR-19)", () => {
  const missed = () =>
    due({
      effective_state: "missed",
      scheduled_at: at(-180),
      opens_at: at(-240),
    });

  test("asks for a reason and the real time, and fills in neither", async () => {
    const backend = renderSheet({ doses: [missed()] }, "supervisor");
    await ready();

    expect(screen.getByText(words.lateEntry)).toBeVisible();
    await backend.user.click(button(words.given));
    expect(box(words.reasonLabel).value).toBe("");
    expect(box(words.happenedLabel).value).toBe("");

    await backend.user.click(button(words.saveAs.given));
    expect(await screen.findByText(words.invalid.reasonMissing)).toBeVisible();
    expect(screen.getByText(words.invalid.happenedMissing)).toBeVisible();
    expect(backend.sent()).toEqual([]);
  });

  test("a time that has not happened, or is before recording opened, is refused", async () => {
    const backend = renderSheet({ doses: [missed()] }, "supervisor");
    await ready();
    await backend.user.click(button(words.given));
    await backend.user.type(box(words.reasonLabel), "DEMO late");

    fireEvent.change(box(words.happenedLabel), {
      target: { value: inIndia(60) },
    });
    await backend.user.click(button(words.saveAs.given));
    expect(await screen.findByText(words.invalid.happenedFuture)).toBeVisible();

    fireEvent.change(box(words.happenedLabel), {
      target: { value: inIndia(-300) },
    });
    await backend.user.click(button(words.saveAs.given));
    expect(await screen.findByText(words.invalid.happenedBefore)).toBeVisible();
    expect(backend.sent()).toEqual([]);
  });

  test("sends the time that was typed, as India time", async () => {
    const backend = renderSheet({ doses: [missed()] }, "supervisor");
    await ready();
    await backend.user.click(button(words.given));
    await backend.user.type(box(words.reasonLabel), "DEMO late");
    const typed = inIndia(-120);
    fireEvent.change(box(words.happenedLabel), { target: { value: typed } });

    await backend.user.click(button(words.saveAs.given));

    await screen.findByText(words.saved);
    expect(backend.sent()[0]).toMatchObject({
      p_reason: "DEMO late",
      p_reported_at: new Date(`${typed}:00+05:30`).toISOString(),
    });
  });
});

describe("when something goes wrong", () => {
  test("recorded by someone else meanwhile: nothing new saved, theirs is shown", async () => {
    const backend = renderSheet();
    await ready();
    // Another phone records it after this sheet was read.
    Object.assign(backend.server.doses[0]!, {
      effective_state: "recorded",
      outcome: "given",
      recorded_by_name: "DEMO Other",
      recorded_at: at(-1),
    });

    await backend.user.click(button(words.given));

    expect(
      await screen.findByText(words.problem.alreadyRecorded),
    ).toBeVisible();
    expect(await screen.findByText(/Recorded by DEMO Other/)).toBeVisible();
    expect(screen.queryByRole("button", { name: words.given })).toBeNull();
  });

  test("it has just become Missed: a caregiver is told, and nothing is saved", async () => {
    const backend = renderSheet({ recordError: "LATE_ENTRY_NOT_ALLOWED" });
    await ready();

    await backend.user.click(button(words.given));

    expect(await screen.findByText(words.problem.lateCaregiver)).toBeVisible();
  });

  test("the window is over for a supervisor too", async () => {
    const backend = renderSheet(
      { recordError: "LATE_ENTRY_NOT_ALLOWED" },
      "supervisor",
    );
    await ready();

    await backend.user.click(button(words.given));

    expect(await screen.findByText(words.problem.lateSupervisor)).toBeVisible();
  });

  test("a reason is wanted after all: asked for from then on", async () => {
    const backend = renderSheet({ recordError: "REASON_REQUIRED" });
    await ready();

    await backend.user.click(button(words.given));
    expect(await screen.findByText(words.problem.reasonNeeded)).toBeVisible();

    backend.server.recordError = undefined;
    await backend.user.click(button(words.given));
    expect(screen.getByText(words.why.asked)).toBeVisible();
    await backend.user.type(box(words.reasonLabel), "DEMO reason");
    await backend.user.click(button(words.saveAs.given));

    await screen.findByText(words.saved);
    expect(backend.sent().at(-1)).toMatchObject({ p_reason: "DEMO reason" });
  });

  test("cancelled while the sheet is open: it says so clearly, naming the dose", async () => {
    const backend = renderSheet({ recordError: "STALE_EVENT" });
    await ready();
    // The cancelled dose leaves the board.
    backend.server.doses.length = 0;

    await backend.user.click(button(words.given));

    expect(await screen.findByText(words.cancelled)).toBeVisible();
    expect(page()).toContain("DEMO Medicine A");
    expect(screen.queryByRole("button", { name: words.given })).toBeNull();
  });

  test("the connection fails, nothing saved: sending again is the same attempt", async () => {
    const backend = renderSheet({ writeUnreachable: true });
    await ready();

    await backend.user.click(button(words.given));
    expect(await screen.findByText(words.problem.unsure)).toBeVisible();

    backend.server.writeUnreachable = false;
    await backend.user.click(button(words.given));

    await screen.findByText(words.saved);
    const [first, second] = backend.sent();
    expect(second?.p_idempotency_key).toBe(first?.p_idempotency_key);
    expect(second?.p_reported_at).toBe(first?.p_reported_at);
  });

  test("changing what is sent makes a new attempt with a new key", async () => {
    const backend = renderSheet({ writeUnreachable: true });
    await ready();
    await backend.user.click(button(words.skipped));
    await backend.user.type(box(words.reasonLabel), "DEMO first");
    await backend.user.click(button(words.saveAs.skipped));
    await screen.findByText(words.problem.unsure);

    await backend.user.type(box(words.reasonLabel), " and more");
    await backend.user.click(button(words.saveAs.skipped));
    await waitFor(() => expect(backend.sent()).toHaveLength(2));

    const [first, second] = backend.sent();
    expect(second?.p_idempotency_key).not.toBe(first?.p_idempotency_key);
  });

  test("the reply is lost but the dose was saved: it says so, once", async () => {
    const backend = renderSheet({ replyLost: true });
    await ready();

    await backend.user.click(button(words.given));

    expect(await screen.findByText(words.problem.savedAfterLoss)).toBeVisible();
    expect(screen.queryByText(words.problem.unsure)).toBeNull();
    expect(page()).toContain(words.recordedTitle);
    expect(backend.sent()).toHaveLength(1);
  });

  test("a refused request shows its own words, never the database's", async () => {
    const backend = renderSheet({ recordError: "FORBIDDEN" });
    await ready();

    await backend.user.click(button(words.given));

    expect(await screen.findByText(en.errors.FORBIDDEN)).toBeVisible();
    expect(page()).not.toContain("internal detail text");
  });

  test("offline, nothing can be recorded", async () => {
    const backend = renderSheet();
    await ready();

    offline();

    expect(await screen.findByText(words.offline)).toBeVisible();
    expect(button(words.given)).toBeDisabled();
    expect(button(words.skipped)).toBeDisabled();
    expect(backend.sent()).toEqual([]);
  });
});

describe("who may open it", () => {
  test("an admin is not allowed, and no dose is read", async () => {
    const backend = fakeBackend({
      signedIn: true,
      role: "admin",
      doses: [due()],
    });
    render(
      <Providers supabase={backend.client}>
        <MemoryRouter initialEntries={[`/today/${ID}`]}>
          <App />
        </MemoryRouter>
      </Providers>,
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "Not allowed" }),
    ).toBeVisible();
    expect(backend.calls("/rest/v1/v_dose_board")).toEqual([]);
  });
});
