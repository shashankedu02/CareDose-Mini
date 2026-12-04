import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test } from "vitest";
import { en } from "../shared/i18n/en";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { MORNING } from "../test/fake-prescriptions";
import { App } from "./App";
import { Providers } from "./Providers";

// SC-10 against mocked network responses. Who may, what is refused and what
// happens to doses is pgTAP's.

const words = en.admin;
const ADD = "/rest/v1/rpc/create_round_slot";
const CHANGE = "/rest/v1/rpc/update_round_slot";
const SAVE = "/rest/v1/rpc/update_settings";

beforeEach(() => window.localStorage.clear());

function renderSettings(options: FakeBackendOptions = {}) {
  const backend = fakeBackend({ signedIn: true, role: "admin", ...options });
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={["/admin/settings"]}>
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

const times = () =>
  within(screen.getByRole("region", { name: words.slots.title }));
const home = () =>
  within(screen.getByRole("region", { name: words.settings.title }));

async function openMorning(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole("button", {
      name: `${words.slots.change}: Morning (DEMO)`,
    }),
  );
}

describe("who sees it", () => {
  test.each(["caregiver", "supervisor"] as const)(
    "a %s is not allowed",
    async (role) => {
      renderSettings({ role });
      expect(
        await screen.findByRole("heading", { name: en.notAllowed.title }),
      ).toBeVisible();
    },
  );
});

describe("round times", () => {
  test("the list shows each time, on or off", async () => {
    renderSettings();
    expect(await screen.findByText(/8:00 AM, In use/)).toBeVisible();
    expect(screen.getByText(/11:00 AM, Switched off/)).toBeVisible();
  });

  test("adding one sends the name, time and position", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    await user.click(
      await screen.findByRole("button", { name: words.slots.add }),
    );
    await user.click(screen.getByRole("button", { name: words.slots.saveNew }));
    expect(await screen.findByText(words.invalid.label)).toBeVisible();
    expect(screen.getByText(words.invalid.time)).toBeVisible();

    await user.type(times().getByLabelText(words.slots.label), "DEMO Noon");
    await user.type(times().getByLabelText(words.slots.time), "13:00");
    await user.click(screen.getByRole("button", { name: words.slots.saveNew }));
    expect(await screen.findByText("DEMO Noon")).toBeVisible();
    expect(sent(backend, ADD)).toEqual([
      { p_label: "DEMO Noon", p_slot_time: "13:00", p_sort_order: 0 },
    ]);
  });

  test("a new time is saved only after saying what it does from tomorrow", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    await openMorning(user);
    const time = times().getByLabelText(words.slots.time);
    await user.clear(time);
    await user.type(time, "07:30");
    await user.click(screen.getByRole("button", { name: words.slots.save }));

    expect(
      await screen.findByText("Move this round to 7:30 AM from tomorrow?"),
    ).toBeVisible();
    expect(screen.getByText(words.slots.effect)).toBeVisible();
    expect(sent(backend, CHANGE)).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: words.slots.yes }));
    expect(await screen.findByText(/7:30 AM, In use/)).toBeVisible();
    expect(sent(backend, CHANGE)[0]).toMatchObject({
      p_slot_id: MORNING,
      p_slot_time: "07:30",
      p_active: true,
    });
  });

  test("'no' keeps what was typed and sends nothing", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    await openMorning(user);
    await user.click(
      times().getByRole("checkbox", { name: words.slots.inUse }),
    );
    await user.click(screen.getByRole("button", { name: words.slots.save }));
    expect(await screen.findByText(words.slots.offQuestion)).toBeVisible();
    await user.click(screen.getByRole("button", { name: words.slots.no }));
    expect(
      times().getByRole("checkbox", { name: words.slots.inUse }),
    ).not.toBeChecked();
    expect(sent(backend, CHANGE)).toHaveLength(0);
  });

  test("a rename saves at once", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    await openMorning(user);
    await user.type(times().getByLabelText(words.slots.label), " new");
    await user.click(screen.getByRole("button", { name: words.slots.save }));
    expect(await screen.findByText("Morning (DEMO) new")).toBeVisible();
    expect(sent(backend, CHANGE)).toHaveLength(1);
  });

  test.each([
    ["SLOT_IN_USE", undefined, en.errors.SLOT_IN_USE],
    [
      "VALIDATION_FAILED",
      "p_slot_time: another round time in use has this time.",
      words.problem.timeTaken,
    ],
  ])("a refusal %s is said in plain words", async (code, detail, message) => {
    const user = userEvent.setup();
    renderSettings({ writeError: code, writeErrorDetail: detail });
    await openMorning(user);
    await user.click(
      times().getByRole("checkbox", { name: words.slots.inUse }),
    );
    await user.click(screen.getByRole("button", { name: words.slots.save }));
    await user.click(
      await screen.findByRole("button", { name: words.slots.yes }),
    );
    expect(await screen.findByText(message)).toBeVisible();
    expect(
      screen.queryByText(/internal|another round time in use has/),
    ).toBeNull();
  });
});

describe("home settings", () => {
  test("they show what is stored", async () => {
    renderSettings();
    expect(await screen.findByLabelText(words.settings.homeName)).toHaveValue(
      "DEMO Home",
    );
    expect(home().getByLabelText(words.settings.missed)).toHaveValue("120");
  });

  test("Missed must come after Overdue", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    const missed = await screen.findByLabelText(words.settings.missed);
    await user.clear(missed);
    await user.type(missed, "30");
    await user.click(screen.getByRole("button", { name: words.settings.save }));
    expect(
      await screen.findByText(words.invalid.missedAfterOverdue),
    ).toBeVisible();
    expect(sent(backend, SAVE)).toHaveLength(0);
  });

  test("new minutes ask first and say which doses they reach", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    const overdue = await screen.findByLabelText(words.settings.overdue);
    await user.clear(overdue);
    await user.type(overdue, "45");
    await user.click(screen.getByRole("button", { name: words.settings.save }));
    expect(await screen.findByText(words.settings.effectTimes)).toBeVisible();
    expect(sent(backend, SAVE)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: words.settings.yes }));
    expect(await screen.findByText(words.settings.saved)).toBeVisible();
    expect(sent(backend, SAVE)[0]).toMatchObject({
      p_overdue_after_minutes: 45,
      p_missed_after_minutes: 120,
      p_home_name: "DEMO Home",
    });
  });

  test("a new name saves at once", async () => {
    const user = userEvent.setup();
    const backend = renderSettings();
    await user.type(
      await screen.findByLabelText(words.settings.homeName),
      " 2",
    );
    await user.click(screen.getByRole("button", { name: words.settings.save }));
    expect(await screen.findByText(words.settings.saved)).toBeVisible();
    expect(sent(backend, SAVE)).toHaveLength(1);
  });
});
