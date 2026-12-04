import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { en } from "../shared/i18n/en";
import { formatDate, todayInIndia } from "../shared/lib/time";
import { demoDose } from "../test/fake-doses";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { demoPrescription, MORNING } from "../test/fake-prescriptions";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// The replacement screen (T-038, D-075) against mocked network responses. What
// the database cancels and refuses is pgTAP's.

const bala = demoResidents()[0]!;
const words = en.prescriptions;
const text = words.replace;
const OLD = "00000000-0000-4000-d000-000000000201";
const PATH = `/residents/${bala.id}/prescriptions/${OLD}/replace`;
const CREATE = "/rest/v1/rpc/create_prescription";
const day = (offset = 0) =>
  todayInIndia(new Date(Date.now() + offset * 86_400_000));
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const ID = (n: number) =>
  `00000000-0000-4000-f000-0000000009${String(n).padStart(2, "0")}`;

const old = (change = {}) =>
  demoPrescription({
    id: OLD,
    resident_id: bala.id,
    medicine_name: "DEMO Old Medicine",
    strength_text: "DEMO 5 mg",
    dose_quantity: 2,
    ...change,
  });

const dose = (n: number, change = {}) =>
  demoDose({
    dose_event_id: ID(n),
    prescription_id: OLD,
    resident_id: bala.id,
    local_date: day(),
    ...change,
  });

const doses = [
  dose(1, {
    effective_state: "scheduled",
    scheduled_at: at(300),
    slot_label: "Night (DEMO)",
  }),
  dose(2, {
    effective_state: "due",
    scheduled_at: at(-10),
    slot_label: "Noon (DEMO)",
  }),
  dose(3, {
    effective_state: "recorded",
    outcome: "given",
    head_record_id: "00000000-0000-4000-e000-000000000001",
    scheduled_at: at(-200),
    slot_label: "Morning (DEMO)",
  }),
];

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function renderAt(path: string, options: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    signedIn: true,
    role: "supervisor",
    prescriptions: [old()],
    doses,
    ...options,
  });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  return backend;
}

const sent = (backend: ReturnType<typeof fakeBackend>) =>
  backend.requests.filter((request) => request.path === CREATE);

async function fillAndReview(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    await screen.findByLabelText(words.medicine),
    "DEMO New Medicine",
  );
  await user.type(screen.getByLabelText(words.quantity), "1");
  await user.selectOptions(screen.getByLabelText(words.unit), "tablet");
  await user.type(screen.getByLabelText(words.doctor), "DEMO Doctor");
  await user.type(screen.getByLabelText(words.notedOn), "2026-01-05");
  await user.click(screen.getByRole("checkbox", { name: /Morning/ }));
  await user.click(screen.getByRole("button", { name: words.review }));
}

describe("starting a replacement", () => {
  test("a supervisor sees Replace on the prescription list", async () => {
    renderAt(`/residents/${bala.id}`);
    expect(
      await screen.findByRole("link", {
        name: `${text.action}: DEMO Old Medicine`,
      }),
    ).toHaveAttribute("href", PATH);
  });

  test("a caregiver sees no Replace, and cannot open the screen", async () => {
    renderAt(`/residents/${bala.id}`, { role: "caregiver" });
    await screen.findByText("DEMO Old Medicine");
    expect(
      screen.queryByRole("link", { name: new RegExp(`^${text.action}:`) }),
    ).toBeNull();
  });

  test("the screen refuses a caregiver", async () => {
    renderAt(PATH, { role: "caregiver" });
    expect(
      await screen.findByRole("heading", { name: en.notAllowed.title }),
    ).toBeVisible();
  });

  test("nothing is copied from the old prescription; only today is filled in", async () => {
    renderAt(PATH);
    expect(await screen.findByLabelText(words.medicine)).toHaveValue("");
    expect(screen.getByLabelText(words.strengthOptional)).toHaveValue("");
    expect(screen.getByLabelText(words.quantity)).toHaveValue("");
    expect(screen.getByLabelText(words.unit)).toHaveValue("");
    expect(screen.getByLabelText(words.doctor)).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: /Morning/ })).not.toBeChecked();
    expect(screen.getByLabelText(words.startDate)).toHaveValue(day());
    const panel = within(screen.getByRole("region", { name: text.oldTitle }));
    expect(panel.getByText("DEMO Old Medicine")).toBeVisible();
    expect(panel.getByText("DEMO 5 mg")).toBeVisible();
    expect(panel.getByText(formatDate("2026-01-06"))).toBeVisible();
  });

  test("a prescription already stopped cannot be replaced", async () => {
    renderAt(PATH, {
      prescriptions: [old({ status: "stopped", stop_effective_on: day() })],
    });
    expect(await screen.findByText(text.inactive)).toBeVisible();
    expect(screen.queryByLabelText(words.medicine)).toBeNull();
  });
});

describe("confirming a replacement", () => {
  test("it says what stops, lists what is cancelled and what stays, and when the new one starts", async () => {
    const user = userEvent.setup();
    renderAt(PATH);
    await fillAndReview(user);

    const effect = within(
      await screen.findByRole("region", { name: text.effectTitle }),
    );
    expect(
      effect.getByText(`DEMO Old Medicine stops on ${formatDate(day())}.`),
    ).toBeVisible();
    expect(await effect.findByText(`${text.cancelledTitle}: 1`)).toBeVisible();
    expect(effect.getByText(`${text.staysTitle}: 2`)).toBeVisible();
    const items = effect
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(items[0]).toContain("Night (DEMO)");
    expect(items[1]).toContain("Morning (DEMO)");
    expect(items[1]).toContain(en.doses.status.given);
    expect(items[2]).toContain("Noon (DEMO)");
    expect(effect.getByText(text.staysHelp)).toBeVisible();
    expect(
      effect.getByText(`The new prescription starts ${formatDate(day())}.`),
    ).toBeVisible();
  });

  test("saving sends the new entries and the old one's id, then goes back", async () => {
    const user = userEvent.setup();
    const backend = renderAt(PATH);
    await fillAndReview(user);
    await screen.findByText(`${text.cancelledTitle}: 1`);
    expect(sent(backend)).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: text.save }));

    expect(
      await screen.findByRole("heading", { level: 1, name: bala.display_name }),
    ).toBeVisible();
    expect(sent(backend)).toHaveLength(1);
    expect(JSON.parse(sent(backend)[0]!.body)).toMatchObject({
      p_replaces_id: OLD,
      p_resident_id: bala.id,
      p_medicine_name: "DEMO New Medicine",
      p_dose_quantity: "1",
      p_start_date: day(),
      p_slot_ids: [MORNING],
    });
  });

  test("it cannot be saved while the old doses cannot be read", async () => {
    const user = userEvent.setup();
    renderAt(PATH, { dosesDown: true });
    await fillAndReview(user);
    expect(await screen.findByText(text.dosesFailed)).toBeVisible();
    expect(screen.getByRole("button", { name: text.save })).toBeDisabled();
  });

  test("nor when the dose list is cut short", async () => {
    const user = userEvent.setup();
    renderAt(PATH, { dosesTotal: 5000 });
    await fillAndReview(user);
    expect(await screen.findByText(text.dosesFailed)).toBeVisible();
    expect(screen.getByRole("button", { name: text.save })).toBeDisabled();
  });

  test.each([
    ["PRESCRIPTION_INACTIVE", undefined, text.inactive],
    [
      "VALIDATION_FAILED",
      "p_start_date: an earlier prescription is still running then.",
      `${text.refused} ${text.checkField} ${words.startDate}.`,
    ],
    [
      "SOMETHING_NEW",
      undefined,
      `${en.genericError} ${words.checkBeforeRetry}`,
    ],
  ])("a refusal %s is said in plain words", async (code, detail, message) => {
    const user = userEvent.setup();
    renderAt(PATH, { writeError: code, writeErrorDetail: detail });
    await fillAndReview(user);
    await screen.findByText(`${text.cancelledTitle}: 1`);
    await user.click(screen.getByRole("button", { name: text.save }));
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.queryByText(/internal|still running then/)).toBeNull();
  });

  test("a second try after no answer sends the same key", async () => {
    const user = userEvent.setup();
    const backend = renderAt(PATH, { writeUnreachable: true });
    await fillAndReview(user);
    await screen.findByText(`${text.cancelledTitle}: 1`);
    const save = screen.getByRole("button", { name: text.save });
    await user.click(save);
    await screen.findByText(`${en.genericError} ${words.checkBeforeRetry}`);
    await user.click(save);
    await vi.waitFor(() => expect(sent(backend)).toHaveLength(2));
    const keys = sent(backend).map(
      (request) =>
        (JSON.parse(request.body) as { p_idempotency_key: string })
          .p_idempotency_key,
    );
    expect(keys[0]).toBe(keys[1]);
  });

  test("a start date before today is refused at the field", async () => {
    const user = userEvent.setup();
    renderAt(PATH);
    const start = await screen.findByLabelText(words.startDate);
    await user.clear(start);
    await user.type(start, day(-1));
    await user.click(screen.getByRole("button", { name: words.review }));
    expect(
      await screen.findByText(words.invalid.replaceStartPast),
    ).toBeVisible();
  });

  test("a start date after a waiting stop is refused at the field", async () => {
    const user = userEvent.setup();
    renderAt(PATH, {
      prescriptions: [old({ status: "stopped", stop_effective_on: day(3) })],
    });
    const start = await screen.findByLabelText(words.startDate);
    await user.clear(start);
    await user.type(start, day(5));
    await user.click(screen.getByRole("button", { name: words.review }));
    expect(
      await screen.findByText(words.invalid.replaceAfterStop),
    ).toBeVisible();
  });
});
