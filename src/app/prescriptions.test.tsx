import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { en } from "../shared/i18n/en";
import { formatDate, todayInIndia } from "../shared/lib/time";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import {
  demoPrescription,
  EVENING,
  MORNING,
  OFF_SLOT,
} from "../test/fake-prescriptions";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// The prescription part of SC-05, the add form of SC-06 and the stop screen,
// against mocked network responses. The database rules are pgTAP's.

const [bala, , chitra] = demoResidents() as [
  ReturnType<typeof demoResidents>[number],
  ReturnType<typeof demoResidents>[number],
  ReturnType<typeof demoResidents>[number],
];
const DETAIL = `/residents/${bala.id}`;
const ADD = `${DETAIL}/prescriptions/new`;
const CREATE = "/rest/v1/rpc/create_prescription";
const STOP = "/rest/v1/rpc/stop_prescription";
const words = en.prescriptions;

/** A date this many days from today in India. */
const day = (offset: number) =>
  todayInIndia(new Date(Date.now() + offset * 86_400_000));

const ID = (n: number) => `00000000-0000-4000-d000-00000000010${n}`;

const demo = () => [
  demoPrescription({
    id: ID(1),
    resident_id: bala.id,
    medicine_name: "DEMO Alpha",
    status: "stopped",
    stop_effective_on: day(-3),
    stop_reason: "DEMO reason passed",
  }),
  demoPrescription({
    id: ID(2),
    resident_id: bala.id,
    medicine_name: "DEMO Beta",
    dose_quantity: 0.5,
    strength_text: "DEMO 5 mg",
    prescription_slots: [
      { round_slot_id: EVENING },
      { round_slot_id: MORNING },
    ],
  }),
  demoPrescription({
    id: ID(3),
    resident_id: bala.id,
    medicine_name: "DEMO Gamma",
    status: "stopped",
    stop_effective_on: day(5),
    stop_reason: "DEMO reason waiting",
    prescription_slots: [{ round_slot_id: OFF_SLOT }],
  }),
];

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function renderAt(path: string, options: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    signedIn: true,
    role: "supervisor",
    ...options,
  });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  const sent = (rpc: string) =>
    backend
      .calls(rpc)
      .map((call) => JSON.parse(call.body) as Record<string, unknown>);
  return { ...backend, sent };
}

const heading = (name: string, level = 1) =>
  screen.findByRole("heading", { level, name });
const button = (name: string) => screen.getByRole("button", { name });
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const page = () => screen.getByRole("main").textContent ?? "";

function setDate(label: string, value: string) {
  fireEvent.change(box(label), { target: { value } });
}

function offline() {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  fireEvent(window, new Event("offline"));
}

async function openAddForm(options: FakeBackendOptions = {}) {
  const backend = renderAt(ADD, options);
  await screen.findByLabelText(words.medicine);
  return backend;
}

async function fillIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(box(words.medicine), "DEMO Delta");
  await user.type(box(words.quantity), "0.50");
  await user.selectOptions(box(words.unit), "tablet");
  await user.type(box(words.doctor), "DEMO Doctor");
  setDate(words.notedOn, day(-1));
  setDate(words.startDate, day(0));
  await user.click(box("Evening (DEMO), 8:00 PM"));
}

async function toReview(options: FakeBackendOptions = {}) {
  const backend = await openAddForm(options);
  const user = userEvent.setup();
  await fillIn(user);
  await user.click(button(words.review));
  await heading(words.reviewTitle, 2);
  return { ...backend, user };
}

describe("the list in SC-05", () => {
  test("active first, then stopped with date and reason", async () => {
    renderAt(DETAIL, { prescriptions: demo() });
    await heading("DEMO Beta", 4);

    expect(
      screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent),
    ).toEqual(["DEMO Beta", "DEMO Alpha", "DEMO Gamma"]);
    expect(page()).toContain(`${words.stopFrom}${formatDate(day(-3))}`);
    expect(page()).toContain("DEMO reason passed");
    expect(page()).toContain("DEMO reason waiting");
    expect(page()).toContain("0.5");
    expect(page()).toContain(
      "Morning (DEMO), 8:00 AM\nEvening (DEMO), 8:00 PM",
    );
    // An old prescription may name a round time that is now off.
    expect(page()).toContain("Old (DEMO), 11:00 AM");
  });

  test("a stop is offered only while it can still change", async () => {
    renderAt(DETAIL, { prescriptions: demo() });
    await heading("DEMO Beta", 4);

    expect(
      screen
        .getAllByRole("link", { name: /^Stop/ })
        .map((link) => link.getAttribute("aria-label")),
    ).toEqual([`${words.stop}: DEMO Beta`, `${words.stopEarlier}: DEMO Gamma`]);
    expect(screen.getByRole("link", { name: words.add })).toBeVisible();
  });

  test("a caregiver reads it all, stop reasons too, and changes nothing", async () => {
    renderAt(DETAIL, { role: "caregiver", prescriptions: demo() });
    await heading("DEMO Beta", 4);

    expect(page()).toContain("DEMO reason waiting");
    expect(screen.queryByRole("link", { name: words.add })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Stop/ })).toBeNull();
  });

  test.each([
    ["caregiver", ADD],
    ["caregiver", `${DETAIL}/prescriptions/${ID(2)}/stop`],
    ["admin", ADD],
    ["admin", DETAIL],
  ] as const)("a %s may not open %s", async (role, path) => {
    const backend = renderAt(path, { role, prescriptions: demo() });

    await heading(en.notAllowed.title);
    expect(backend.calls("/rest/v1/prescriptions")).toEqual([]);
  });

  test("says when there is none", async () => {
    renderAt(DETAIL);

    expect(await screen.findByText(words.empty)).toBeVisible();
  });

  test("a failed load offers to try again", async () => {
    const backend = renderAt(DETAIL, {
      prescriptions: demo(),
      prescriptionsDown: true,
    });
    expect(await screen.findByText(words.loadFailed)).toBeVisible();
    expect(page()).not.toContain("internal database text");

    backend.server.prescriptionsDown = false;
    await userEvent.setup().click(button(words.retry));

    expect(await heading("DEMO Beta", 4)).toBeVisible();
  });

  test("an inactive resident gets no new prescription", async () => {
    renderAt(`/residents/${chitra.id}`);
    expect(await screen.findByText(words.empty)).toBeVisible();

    expect(screen.queryByRole("link", { name: words.add })).toBeNull();
  });

  test("nor from the add form's address", async () => {
    renderAt(`/residents/${chitra.id}/prescriptions/new`);

    expect(await screen.findByText(words.inactiveResident)).toBeVisible();
    expect(screen.queryByLabelText(words.medicine)).toBeNull();
  });
});

describe("adding (SC-06)", () => {
  test("nothing is filled in, and the fixed sentences are shown", async () => {
    await openAddForm();

    for (const label of [
      words.medicine,
      words.strengthOptional,
      words.quantity,
      words.unit,
      words.note,
      words.doctor,
      words.notedOn,
      words.startDate,
      words.endDateOptional,
    ]) {
      expect(box(label).value, label).toBe("");
    }
    const times = screen.getAllByRole("checkbox");
    expect(times).toHaveLength(2);
    times.forEach((time) => expect(time).not.toBeChecked());
    expect(screen.getByText(words.pastTimes)).toBeVisible();
    expect(screen.getByText(words.repeatsDaily)).toBeVisible();
    expect(page()).toContain("Date on the doctor's note");
    expect(page()).toContain(bala.display_name);
    // A number box would change a quantity on a scroll.
    expect(box(words.quantity)).toHaveAttribute("type", "text");
  });

  test("an empty form is not sent and says what is missing", async () => {
    const backend = await openAddForm();

    await userEvent.setup().click(button(words.review));

    for (const message of [
      words.invalid.medicine,
      words.invalid.quantity,
      words.invalid.unit,
      words.invalid.doctor,
      words.invalid.notedMissing,
      words.invalid.startMissing,
      words.invalid.times,
    ]) {
      expect(await screen.findByText(message)).toBeVisible();
    }
    expect(screen.queryByText(words.reviewTitle)).toBeNull();
    expect(backend.calls(CREATE)).toEqual([]);
  });

  test("unit Other needs an instruction note", async () => {
    await openAddForm();
    const user = userEvent.setup();
    await fillIn(user);
    await user.selectOptions(box(words.unit), "other");
    await user.click(button(words.review));

    expect(await screen.findByText(words.invalid.noteRequired)).toBeVisible();
  });

  test("review, change, then save exactly what was typed", async () => {
    const backend = await toReview();
    expect(page()).toContain("0.50");
    expect(page()).toContain("Evening (DEMO), 8:00 PM");
    expect(page()).toContain(`${words.endDate}${words.notEntered}`);
    expect(backend.calls(CREATE)).toEqual([]);

    await backend.user.click(button(words.change));
    expect(box(words.quantity).value).toBe("0.50");
    expect(box("Evening (DEMO), 8:00 PM")).toBeChecked();
    await backend.user.click(button(words.review));
    await backend.user.click(button(words.save));

    expect(await heading("DEMO Delta", 4)).toBeVisible();
    expect(backend.sent(CREATE)).toEqual([
      {
        p_resident_id: bala.id,
        p_medicine_name: "DEMO Delta",
        p_strength_text: "",
        p_dose_quantity: "0.50",
        p_dose_unit: "tablet",
        p_instruction_note: "",
        p_doctor_name: "DEMO Doctor",
        p_prescribed_on: day(-1),
        p_start_date: day(0),
        p_end_date: null,
        p_slot_ids: [EVENING],
        p_replaces_id: null,
        p_idempotency_key: expect.stringMatching(/^[0-9a-f-]{36}$/),
      },
    ]);
  });

  test("after a lost reply: says to check the list, keeps the key, no retry", async () => {
    const backend = await toReview({ replyLost: true });

    await backend.user.click(button(words.save));

    expect(
      await screen.findByText(`${en.genericError} ${words.checkBeforeRetry}`),
    ).toBeVisible();
    expect(backend.calls(CREATE)).toHaveLength(1);

    backend.server.replyLost = false;
    await backend.user.click(button(words.save));
    await heading("DEMO Delta", 4);

    const [first, second] = backend.sent(CREATE);
    expect(second).toEqual(first);
    // The same key, so the second send added nothing.
    expect(backend.server.prescriptions).toHaveLength(1);
  });

  test("a known refusal shows its own message only", async () => {
    const backend = await toReview({ writeError: "IDEMPOTENCY_CONFLICT" });

    await backend.user.click(button(words.save));

    expect(
      await screen.findByText(en.errors.IDEMPOTENCY_CONFLICT),
    ).toBeVisible();
    expect(page()).not.toContain("internal detail text");
    expect(page()).not.toContain(words.checkBeforeRetry);
  });

  test("offline, nothing can be saved and nothing is kept for later", async () => {
    const backend = await toReview();

    offline();

    expect(button(words.save)).toBeDisabled();
    expect(screen.getByText(words.offlineSave)).toBeVisible();
    await backend.user.click(button(words.save));
    expect(backend.calls(CREATE)).toEqual([]);
  });

  test("the button is off while saving", async () => {
    let release = () => {};
    const holdWrite = new Promise<void>((resolve) => {
      release = resolve;
    });
    const backend = await toReview({ holdWrite });

    await backend.user.click(button(words.save));

    expect(button(words.saving)).toBeDisabled();
    await backend.user.click(button(words.saving));
    release();
    await heading("DEMO Delta", 4);
    expect(backend.calls(CREATE)).toHaveLength(1);
  });

  test("without round times it says so", async () => {
    renderAt(ADD, { roundSlots: [] });

    expect(await screen.findByText(words.noTimes)).toBeVisible();
  });
});

describe("stopping", () => {
  const open = async (id: string, options: FakeBackendOptions = {}) => {
    const backend = renderAt(`${DETAIL}/prescriptions/${id}/stop`, {
      prescriptions: demo(),
      ...options,
    });
    await screen.findByLabelText(words.stopDate);
    return { ...backend, user: userEvent.setup() };
  };

  async function ask(
    user: ReturnType<typeof userEvent.setup>,
    date: string,
    reason = "DEMO course ended",
  ) {
    setDate(words.stopDate, date);
    await user.type(box(words.reason), reason);
    await user.click(button(words.continue));
  }

  test("no date is filled in; the reason asks for no names", async () => {
    await open(ID(2));

    expect(box(words.stopDate).value).toBe("");
    expect(
      screen.getByText(
        "Doses from the date you choose that are not yet due, or due but not recorded, will be cancelled. Doses already overdue or missed stay and can still be recorded.",
      ),
    ).toBeVisible();
    expect(screen.getByText(words.reasonHelp)).toBeVisible();
    expect(page()).toContain(bala.display_name);
    expect(page()).toContain("DEMO Beta");
  });

  test("asks first, then sends the date and reason", async () => {
    const backend = await open(ID(2));

    await ask(backend.user, day(0));

    expect(await screen.findByText(words.confirmStop)).toBeVisible();
    expect(button(words.cancel)).toHaveFocus();
    // Still on screen while the supervisor confirms.
    expect(screen.getByText(words.stopEffect)).toBeVisible();
    expect(backend.calls(STOP)).toEqual([]);
    await backend.user.click(button(words.yesStop));
    await heading("DEMO Beta", 4);
    expect(backend.sent(STOP)).toEqual([
      {
        p_prescription_id: ID(2),
        p_effective_on: day(0),
        p_reason: "DEMO course ended",
      },
    ]);
  });

  test("a waiting stop cannot be moved later", async () => {
    const backend = await open(ID(3));

    await ask(backend.user, day(5));

    expect(await screen.findByText(words.invalid.stopDateLater)).toBeVisible();
    expect(screen.queryByText(words.confirmStop)).toBeNull();
  });

  test("after a lost reply the message stays, even once the list shows it", async () => {
    const backend = await open(ID(2), { replyLost: true });
    await ask(backend.user, day(0));

    await backend.user.click(button(words.yesStop));

    expect(
      await screen.findByText(`${en.genericError} ${words.checkBeforeRetry}`),
    ).toBeVisible();
    await waitFor(() => expect(button(words.yesStop)).toBeEnabled());
    expect(backend.calls(STOP)).toHaveLength(1);
  });

  test("offline, the stop cannot be sent", async () => {
    const backend = await open(ID(2));
    await ask(backend.user, day(0));

    offline();

    expect(button(words.yesStop)).toBeDisabled();
    expect(backend.calls(STOP)).toEqual([]);
  });

  test("a stop that has arrived offers nothing", async () => {
    renderAt(`${DETAIL}/prescriptions/${ID(1)}/stop`, {
      prescriptions: demo(),
    });

    expect(
      await screen.findByText(en.errors.PRESCRIPTION_INACTIVE),
    ).toBeVisible();
    expect(screen.queryByLabelText(words.stopDate)).toBeNull();
    expect(screen.queryByText(words.stopEffect)).toBeNull();
  });
});

// The router keeps a screen mounted when only an id in the address changes, as
// when someone jumps through the browser history.
describe("moving straight from one address to another", () => {
  function renderWithJump(from: string, to: string) {
    const backend = fakeBackend({
      signedIn: true,
      role: "supervisor",
      prescriptions: demo(),
    });
    render(
      <Providers supabase={backend.client}>
        <MemoryRouter initialEntries={[from]}>
          <Link to={to}>DEMO jump</Link>
          <App />
        </MemoryRouter>
      </Providers>,
    );
    return userEvent.setup();
  }

  const stopOf = (id: string) => `${DETAIL}/prescriptions/${id}/stop`;

  test("the stop screen never keeps the earlier prescription", async () => {
    const user = renderWithJump(stopOf(ID(2)), stopOf(ID(3)));
    await screen.findByLabelText(words.stopDate);
    expect(page()).toContain("DEMO Beta");

    await user.click(screen.getByRole("link", { name: "DEMO jump" }));

    await waitFor(() => expect(page()).toContain("DEMO Gamma"));
    expect(page()).not.toContain("DEMO Beta");
  });

  test("the add form never keeps the earlier resident", async () => {
    const other = demoResidents()[1]!;
    const user = renderWithJump(
      ADD,
      `/residents/${other.id}/prescriptions/new`,
    );
    await user.type(
      await screen.findByLabelText(words.medicine),
      "DEMO typed for Bala",
    );

    await user.click(screen.getByRole("link", { name: "DEMO jump" }));

    await waitFor(() => expect(page()).toContain(other.display_name));
    expect(page()).not.toContain(bala.display_name);
    expect(
      (await screen.findByLabelText<HTMLInputElement>(words.medicine)).value,
    ).toBe("");
  });
});

describe("waiting for confirmation (D-065)", () => {
  const CONFIRM = "/rest/v1/rpc/confirm_prescription";
  const since = "2026-01-10T00:00:00Z";
  const confirmName = (medicine: string) => `${words.confirm}: ${medicine}`;

  /** Two that wait, and two whose old mark no longer matters. */
  const waiting = (residentId = bala.id) =>
    [
      { id: ID(1), medicine_name: "DEMO Beta" },
      {
        id: ID(2),
        medicine_name: "DEMO Gamma",
        status: "stopped" as const,
        stop_effective_on: day(5),
        stop_reason: "DEMO reason waiting",
      },
      {
        id: ID(3),
        medicine_name: "DEMO Arrived",
        status: "stopped" as const,
        stop_effective_on: day(0),
        stop_reason: "DEMO reason passed",
      },
      { id: ID(4), medicine_name: "DEMO Ended", end_date: day(-1) },
    ].map((change) =>
      demoPrescription({
        resident_id: residentId,
        awaiting_confirmation_since: since,
        ...change,
      }),
    );

  const item = (medicine: string) =>
    screen.getByRole("heading", { level: 4, name: medicine }).closest("li")!;

  async function openWaiting(options: FakeBackendOptions = {}) {
    const backend = renderAt(DETAIL, { prescriptions: waiting(), ...options });
    await heading("DEMO Beta", 4);
    return { ...backend, user: userEvent.setup() };
  }

  test("the resident page and the list say which ones wait", async () => {
    await openWaiting();

    // Once for the page, and once for each that can still create doses.
    expect(
      screen.getAllByText("Awaiting supervisor confirmation"),
    ).toHaveLength(3);
    expect(screen.getByText(`${words.awaitingCount} 2`)).toBeVisible();
    for (const medicine of ["DEMO Beta", "DEMO Gamma"]) {
      expect(item(medicine)).toHaveTextContent(words.awaiting);
      expect(item(medicine)).toHaveTextContent(words.awaitingHelp);
    }
    for (const medicine of ["DEMO Arrived", "DEMO Ended"]) {
      expect(item(medicine)).not.toHaveTextContent(words.awaiting);
    }
    expect(screen.getAllByRole("button", { name: /^Confirm: / })).toHaveLength(
      2,
    );
  });

  test("ending today or stopping tomorrow, it still shows", async () => {
    const edges = [
      { id: ID(1), medicine_name: "DEMO Beta", end_date: day(0) },
      {
        id: ID(2),
        medicine_name: "DEMO Gamma",
        status: "stopped" as const,
        stop_effective_on: day(1),
        stop_reason: "DEMO reason waiting",
      },
    ].map((change) =>
      demoPrescription({
        resident_id: bala.id,
        awaiting_confirmation_since: since,
        ...change,
      }),
    );
    await openWaiting({ prescriptions: edges });

    expect(screen.getByText(`${words.awaitingCount} 2`)).toBeVisible();
    expect(button(confirmName("DEMO Beta"))).toBeVisible();
    expect(button(confirmName("DEMO Gamma"))).toBeVisible();
  });

  test("nothing waiting, no notice", async () => {
    renderAt(DETAIL, { prescriptions: demo() });
    await heading("DEMO Beta", 4);

    expect(page()).not.toContain(words.awaiting);
    expect(screen.queryByRole("button", { name: /^Confirm: / })).toBeNull();
  });

  test("confirming asks first and takes one prescription", async () => {
    const backend = await openWaiting();
    const name = confirmName("DEMO Beta");

    await backend.user.click(button(name));
    expect(screen.getByText(words.confirmQuestion)).toBeVisible();
    expect(button(words.cancel)).toHaveFocus();
    await backend.user.click(button(words.cancel));
    expect(button(name)).toHaveFocus();
    expect(backend.calls(CONFIRM)).toEqual([]);

    await backend.user.click(button(name));
    await backend.user.click(button(words.yesConfirm));

    await screen.findByText(`${words.awaitingCount} 1`);
    expect(backend.sent(CONFIRM)).toEqual([{ p_prescription_id: ID(1) }]);
    expect(item("DEMO Beta")).not.toHaveTextContent(words.awaiting);
    expect(item("DEMO Gamma")).toHaveTextContent(words.awaiting);
  });

  test("a caregiver sees what waits and cannot confirm", async () => {
    await openWaiting({ role: "caregiver" });

    expect(screen.getByText(`${words.awaitingCount} 2`)).toBeVisible();
    expect(item("DEMO Beta")).toHaveTextContent(words.awaiting);
    expect(screen.queryByRole("button", { name: /^Confirm: / })).toBeNull();
  });

  test("an inactive resident must be reactivated first", async () => {
    renderAt(`/residents/${chitra.id}`, { prescriptions: waiting(chitra.id) });
    await heading("DEMO Beta", 4);

    expect(item("DEMO Beta")).toHaveTextContent(words.awaiting);
    expect(item("DEMO Beta")).toHaveTextContent(words.reactivateFirst);
    expect(screen.queryByRole("button", { name: /^Confirm: / })).toBeNull();
  });

  test("offline, a confirmation cannot be sent", async () => {
    const backend = await openWaiting();
    await backend.user.click(button(confirmName("DEMO Beta")));

    offline();

    expect(button(words.yesConfirm)).toBeDisabled();
    expect(backend.calls(CONFIRM)).toEqual([]);
  });

  test("a refusal is shown and it still waits", async () => {
    const backend = await openWaiting({ writeError: "PRESCRIPTION_INACTIVE" });
    await backend.user.click(button(confirmName("DEMO Beta")));
    await backend.user.click(button(words.yesConfirm));

    expect(
      await screen.findByText(en.errors.PRESCRIPTION_INACTIVE),
    ).toBeVisible();
    expect(item("DEMO Beta")).toHaveTextContent(words.awaiting);
  });
});
