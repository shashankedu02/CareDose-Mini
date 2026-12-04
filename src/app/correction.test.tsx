import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { BoardRow } from "../features/doses/dose";
import { en } from "../shared/i18n/en";
import { todayInIndia } from "../shared/lib/time";
import { demoDose, demoEntry, DOSE_RESIDENT } from "../test/fake-doses";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// Correction, removal and re-entry (T-029) against mocked network responses.
// Who may, and what the database refuses, is pgTAP's.

const words = en.doses.correction;
const chainWords = en.doses.chain;
const sheet = en.doses.sheet;
const CORRECT = "/rest/v1/rpc/correct_dose_record";
const REMOVE = "/rest/v1/rpc/void_dose_record";
const ID = "00000000-0000-4000-f000-000000000a01";
const FIRST = "00000000-0000-4000-e000-000000000001";

const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
/** What a person types into the time box: India time, minutes ago. */
const typed = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000 + 330 * 60_000)
    .toISOString()
    .slice(0, 16);

const recorded = (change: Partial<BoardRow> = {}) =>
  demoDose({
    dose_event_id: ID,
    local_date: todayInIndia(),
    scheduled_at: at(-60),
    opens_at: at(-120),
    effective_state: "recorded",
    outcome: "given",
    quantity_given: 1,
    quantity_differs: false,
    head_record_id: FIRST,
    head_entry_type: "original",
    recorded_by_name: "DEMO Caregiver",
    recorded_at: at(-50),
    recorded_after_missed: false,
    ...change,
  });
const first = () => demoEntry({ record_id: FIRST, dose_event_id: ID });

beforeEach(() => window.localStorage.clear());

function renderAt(path: string, options: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    signedIn: true,
    role: "supervisor",
    residents: demoResidents(),
    doses: [recorded()],
    chain: [first()],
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

const sent = (backend: ReturnType<typeof fakeBackend>, path: string) =>
  backend.requests
    .filter((request) => request.path === path)
    .map((request) => JSON.parse(request.body) as Record<string, unknown>);

const press = async (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(await screen.findByRole("button", { name }));

async function fillCorrection(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("radio", { name: en.doses.status.given }));
  await user.type(screen.getByLabelText(/^Quantity given/), "0.5");
  fireEvent.change(screen.getByLabelText(sheet.happenedLabel), {
    target: { value: typed(-55) },
  });
  await user.type(screen.getByLabelText(sheet.reasonLabel), "DEMO half only");
}

describe("who sees the supervisor changes", () => {
  test("a supervisor does, on a recorded dose", async () => {
    renderAt(`/today/${ID}`);
    expect(
      await screen.findByRole("button", { name: words.correct }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: words.remove })).toBeVisible();
  });

  test("a caregiver does not", async () => {
    renderAt(`/today/${ID}`, { role: "caregiver" });
    await screen.findByText(sheet.recordedTitle);
    expect(screen.queryByRole("button", { name: words.correct })).toBeNull();
    expect(screen.queryByRole("button", { name: words.remove })).toBeNull();
  });

  test("an unrecorded dose has none", async () => {
    renderAt(`/today/${ID}`, {
      doses: [
        recorded({
          effective_state: "overdue",
          head_record_id: null,
          head_entry_type: null,
          outcome: null,
        }),
      ],
    });
    await screen.findByText(sheet.sentence);
    expect(screen.queryByText(words.title)).toBeNull();
  });
});

describe("correcting a record", () => {
  test("nothing is filled in, and everything is asked for", async () => {
    const user = userEvent.setup();
    const backend = renderAt(`/today/${ID}`);
    await press(user, words.correct);
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).not.toBeChecked();
    }
    expect(screen.getByLabelText(sheet.happenedLabel)).toHaveValue("");
    expect(screen.getByLabelText(sheet.reasonLabel)).toHaveValue("");
    await press(user, words.saveCorrection);
    expect(await screen.findByText(words.invalid.outcome)).toBeVisible();
    expect(screen.getByText(sheet.invalid.reasonMissing)).toBeVisible();
    expect(sent(backend, CORRECT)).toHaveLength(0);
  });

  test("it is saved against the record on screen, and the first entry stays beside it", async () => {
    const user = userEvent.setup();
    const backend = renderAt(`/today/${ID}`);
    await press(user, words.correct);
    await fillCorrection(user);
    await press(user, words.saveCorrection);

    expect(await screen.findByText(words.savedCorrection)).toBeVisible();
    expect(sent(backend, CORRECT)).toHaveLength(1);
    expect(sent(backend, CORRECT)[0]).toMatchObject({
      p_dose_event_id: ID,
      p_expected_head_id: FIRST,
      p_outcome: "given",
      p_quantity_given: "0.5",
      p_reason: "DEMO half only",
    });
    const chain = within(
      await screen.findByRole("region", { name: chainWords.title }),
    );
    const items = (await chain.findAllByRole("listitem")).map(
      (item) => item.textContent,
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toContain(chainWords.original);
    expect(items[0]).toContain(chainWords.replaced);
    expect(items[0]).toContain("DEMO Caregiver");
    expect(items[1]).toContain(chainWords.correction);
    expect(items[1]).toContain(chainWords.standsNow);
    expect(items[1]).toContain("DEMO half only");
  });

  test("someone else changed it: nothing saved, said plainly", async () => {
    const user = userEvent.setup();
    renderAt(`/today/${ID}`, { recordError: "STALE_RECORD" });
    await press(user, words.correct);
    await fillCorrection(user);
    await press(user, words.saveCorrection);
    expect(await screen.findByText(words.problem.stale)).toBeVisible();
    expect(screen.queryByText(/internal/)).toBeNull();
  });

  test("a second try after no answer sends the same key", async () => {
    const user = userEvent.setup();
    const backend = renderAt(`/today/${ID}`, { writeUnreachable: true });
    await press(user, words.correct);
    await fillCorrection(user);
    await press(user, words.saveCorrection);
    await screen.findByText(words.problem.unsure);
    await press(user, words.saveCorrection);
    await vi.waitFor(() => expect(sent(backend, CORRECT)).toHaveLength(2));
    const [one, two] = sent(backend, CORRECT);
    expect(two!.p_idempotency_key).toBe(one!.p_idempotency_key);
    expect(two!.p_reported_at).toBe(one!.p_reported_at);
  });
});

describe("removing a record, then entering it again", () => {
  test("it says what will happen, needs a reason, and keeps the entry", async () => {
    const user = userEvent.setup();
    const backend = renderAt(`/today/${ID}`);
    await press(user, words.remove);
    expect(screen.getByText(words.removeEffect)).toBeVisible();
    await press(user, words.yesRemove);
    expect(await screen.findByText(sheet.invalid.reasonMissing)).toBeVisible();
    expect(sent(backend, REMOVE)).toHaveLength(0);

    await user.type(screen.getByLabelText(sheet.reasonLabel), "DEMO wrong one");
    await press(user, words.yesRemove);
    expect(await screen.findByText(words.savedRemoval)).toBeVisible();
    expect(sent(backend, REMOVE)[0]).toMatchObject({
      p_expected_head_id: FIRST,
      p_reason: "DEMO wrong one",
    });
    const chain = within(
      screen.getByRole("region", { name: chainWords.title }),
    );
    expect(await chain.findByText(`2. ${chainWords.removal}`)).toBeVisible();
    expect(chain.getByText(/1\. First entry/)).toBeVisible();

    // Now only a new entry, by the supervisor.
    expect(screen.queryByRole("button", { name: words.remove })).toBeNull();
    await press(user, words.enterAgain);
    await fillCorrection(user);
    await press(user, words.saveAgain);
    expect(await screen.findByText(words.savedAgain)).toBeVisible();
    expect(sent(backend, CORRECT)).toHaveLength(1);
  });

  test("the earlier entries that cannot be read are said, not left out", async () => {
    renderAt(`/today/${ID}`, {
      doses: [recorded({ head_entry_type: "correction" })],
      chainDown: true,
    });
    expect(await screen.findByText(chainWords.loadFailed)).toBeVisible();
  });
});

describe("the history", () => {
  const corrected = recorded({ head_entry_type: "correction" });
  const entries = [
    first(),
    demoEntry({
      record_id: "00000000-0000-4000-e000-000000000002",
      dose_event_id: ID,
      sequence_no: 2,
      entry_type: "correction",
      quantity_given: 0.5,
      reason: "DEMO half only",
      recorded_by_name: "DEMO Supervisor",
    }),
  ];

  test("shows the first entry beside the correction", async () => {
    renderAt(`/residents/${DOSE_RESIDENT}`, {
      doses: [corrected],
      chain: entries,
    });
    expect(await screen.findByText(/1\. First entry/)).toBeVisible();
    expect(screen.getByText(/2\. Correction/)).toBeVisible();
    expect(screen.getByText(/DEMO half only/)).toBeVisible();
    expect(
      screen.getByRole("link", { name: new RegExp(en.doses.history.open) }),
    ).toHaveAttribute("href", `/today/${ID}`);
  });

  test("a caregiver reads the same entries and has no link to change them", async () => {
    renderAt(`/residents/${DOSE_RESIDENT}`, {
      role: "caregiver",
      doses: [corrected],
      chain: entries,
    });
    expect(await screen.findByText(/2\. Correction/)).toBeVisible();
    expect(
      screen.queryByRole("link", { name: new RegExp(en.doses.history.open) }),
    ).toBeNull();
  });
});
