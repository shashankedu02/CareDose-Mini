import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { en } from "../shared/i18n/en";
import { fakeBackend, type FakeBackendOptions } from "../test/fake-backend";
import { demoPrescription } from "../test/fake-prescriptions";
import { demoResidents } from "../test/fake-residents";
import { App } from "./App";
import { Providers } from "./Providers";

// SC-04 and the shell of SC-05 against mocked network responses (TC-R-01,
// TC-R-03 message, TC-R-05 resident part). The database rules are pgTAP's.

const [bala, asha, chitra] = demoResidents() as [
  ReturnType<typeof demoResidents>[number],
  ReturnType<typeof demoResidents>[number],
  ReturnType<typeof demoResidents>[number],
];
const LIST = "/residents";
const CREATE = "/rest/v1/rpc/create_resident";
const UPDATE = "/rest/v1/rpc/update_resident";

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
  const row = (id: string) =>
    backend.server.residents.find((item) => item.id === id)!;
  return { ...backend, sent, row };
}

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const link = (name: RegExp | string) => screen.queryByRole("link", { name });
const button = (name: string) => screen.getByRole("button", { name });
const nameBox = () => screen.getByLabelText(en.residents.name);
const roomBox = () => screen.getByLabelText(en.residents.roomOptional);
const noteBox = () => screen.getByLabelText(en.residents.allergyNoteOptional);
const listed = () =>
  within(screen.getByRole("main"))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

function hold() {
  let release = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release: () => release() };
}

async function openAddForm(options: FakeBackendOptions = {}) {
  const backend = renderAt("/residents/new", options);
  await heading(en.residents.addTitle);
  return backend;
}

async function openEditForm(options: FakeBackendOptions = {}) {
  const backend = renderAt(`${LIST}/${bala.id}/edit`, options);
  await screen.findByLabelText(en.residents.name);
  return backend;
}

describe("the list (SC-04)", () => {
  test("active residents in name order, with room", async () => {
    const backend = renderAt(LIST);
    await screen.findByText(asha.display_name);

    expect(listed()).toEqual([
      "DEMO Resident Asha",
      "DEMO Resident BalaRoom: 12",
    ]);
    const [request] = backend.calls("/rest/v1/residents");
    expect(new URLSearchParams(request?.search).get("active")).toBe("eq.true");
  });

  test("a supervisor can show inactive ones, marked in words", async () => {
    renderAt(LIST);
    await screen.findByText(asha.display_name);

    await userEvent.click(screen.getByLabelText(en.residents.showInactive));

    await screen.findByText(chitra.display_name);
    expect(listed()[2]).toBe("DEMO Resident ChitraRoom: 3Inactive");
  });

  test("a caregiver reads active residents and cannot manage", async () => {
    const backend = renderAt(LIST, { role: "caregiver" });
    await screen.findByText(asha.display_name);

    expect(link(en.residents.add)).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.residents.showInactive),
    ).not.toBeInTheDocument();
    for (const call of backend.calls("/rest/v1/residents")) {
      expect(new URLSearchParams(call.search).get("active")).toBe("eq.true");
    }
  });

  test("an admin has no residents screen", async () => {
    const backend = renderAt(LIST, { role: "admin" });

    await heading(en.notAllowed.title);
    expect(backend.calls("/rest/v1/residents")).toEqual([]);
  });

  test.each([
    ["caregiver", "/residents/new"],
    ["caregiver", `${LIST}/${bala.id}/edit`],
    ["admin", "/residents/new"],
    ["admin", `${LIST}/${bala.id}`],
    ["admin", `${LIST}/${bala.id}/edit`],
  ] as const)("a %s opening %s sees Not allowed", async (role, path) => {
    const backend = renderAt(path, { role });

    await heading(en.notAllowed.title);
    expect(backend.calls("/rest/v1/residents")).toEqual([]);
  });

  test("no residents says so", async () => {
    renderAt(LIST, { residents: [] });

    expect(await screen.findByText(en.residents.empty)).toBeInTheDocument();
  });

  test("a failed load hides internal text and can be retried", async () => {
    const backend = renderAt(LIST, { residentsDown: true });
    await screen.findByText(en.residents.loadFailed);
    expect(document.body).not.toHaveTextContent("internal database text");
    // One attempt, not a series of hidden retries.
    expect(backend.calls("/rest/v1/residents")).toHaveLength(1);

    backend.server.residentsDown = false;
    await userEvent.click(button(en.residents.retry));

    expect(await screen.findByText(asha.display_name)).toBeInTheDocument();
  });
});

describe("the detail shell (SC-05) and the allergy note (TC-R-05)", () => {
  test("shows the note exactly as written, as text", async () => {
    const note = "  DEMO line one\n<b>not bold</b> & <img src=x>\nlast  ";
    renderAt(`${LIST}/${bala.id}`, {
      residents: [{ ...bala, allergy_note: note }],
    });
    await heading(bala.display_name);

    const value = screen.getByText(en.residents.allergyNote).nextElementSibling;
    expect(value?.textContent).toBe(note);
    expect(value?.children).toHaveLength(0);
  });

  test("a missing note and room are said in words", async () => {
    renderAt(`${LIST}/${asha.id}`);
    await heading(asha.display_name);

    // Not "no allergies": the app knows only that nothing was typed.
    expect(screen.getByText(en.residents.noAllergyNote)).toBeInTheDocument();
    expect(screen.getByText(en.residents.noRoom)).toBeInTheDocument();
    expect(screen.getByText(en.residents.activeStatus)).toBeInTheDocument();
  });

  test("a caregiver sees the note and no controls", async () => {
    renderAt(`${LIST}/${bala.id}`, { role: "caregiver" });
    await heading(bala.display_name);

    expect(screen.getByText(bala.allergy_note!)).toBeInTheDocument();
    expect(link(en.residents.edit)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.residents.deactivate }),
    ).not.toBeInTheDocument();
  });

  test.each([
    ["an unknown id", "supervisor", `${LIST}/not-a-resident`],
    ["a caregiver and an inactive one", "caregiver", `${LIST}/${chitra.id}`],
  ] as const)("%s shows not found", async (_why, role, path) => {
    renderAt(path, { role });

    expect(await screen.findByText(en.errors.NOT_FOUND)).toBeInTheDocument();
    expect(screen.queryByText(chitra.display_name)).not.toBeInTheDocument();
  });
});

describe("adding a resident (TC-R-01, TC-R-03)", () => {
  test.each([
    ["1 character", "A"],
    ["1 character inside spaces", "   A \t "],
    ["101 characters", "A".repeat(101)],
    ["nothing", ""],
  ])("a name of %s is refused with a message", async (_what, name) => {
    const backend = await openAddForm();
    if (name) fireEvent.change(nameBox(), { target: { value: name } });
    await userEvent.click(button(en.residents.save));

    expect(
      await screen.findByText(en.residents.nameLength),
    ).toBeInTheDocument();
    expect(nameBox()).toHaveAttribute("aria-invalid", "true");
    expect(nameBox()).toHaveAccessibleDescription(en.residents.nameLength);
    expect(backend.sent(CREATE)).toEqual([]);
  });

  test("sends what was typed, then shows the new resident", async () => {
    const backend = await openAddForm();
    await userEvent.type(nameBox(), "  DEMO Resident Devi ");
    await userEvent.type(roomBox(), "7");
    await userEvent.type(noteBox(), "DEMO note{Enter}second line");
    await userEvent.click(button(en.residents.save));

    await heading("DEMO Resident Devi");
    expect(backend.sent(CREATE)).toEqual([
      {
        p_display_name: "  DEMO Resident Devi ",
        p_room: "7",
        p_allergy_note: "DEMO note\nsecond line",
      },
    ]);
  });

  test("two taps while saving send one request", async () => {
    const holdWrite = hold();
    const backend = await openAddForm({ holdWrite: holdWrite.promise });
    await userEvent.type(nameBox(), "DEMO Resident Devi");

    await userEvent.dblClick(button(en.residents.save));
    await userEvent.type(nameBox(), "{Enter}");

    expect(button(en.residents.saving)).toBeDisabled();
    holdWrite.release();
    await heading("DEMO Resident Devi");
    expect(backend.sent(CREATE)).toHaveLength(1);
  });

  test("the database's refusal is shown in catalogue words", async () => {
    await openAddForm({ writeError: "VALIDATION_FAILED" });
    await userEvent.type(nameBox(), "DEMO Resident Devi");
    await userEvent.click(button(en.residents.save));

    expect(
      await screen.findByText(en.errors.VALIDATION_FAILED),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("internal detail text");
    expect(document.body).not.toHaveTextContent(en.residents.checkBeforeRetry);
    expect(nameBox()).toHaveValue("DEMO Resident Devi");
  });

  test("with no answer it asks to check before trying again", async () => {
    const backend = await openAddForm({ writeUnreachable: true });
    await userEvent.type(nameBox(), "DEMO Resident Devi");
    await userEvent.click(button(en.residents.save));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        `${en.genericError} ${en.residents.checkBeforeRetry}`,
      ),
    );
    // Not sent again by itself: that could add the resident twice.
    expect(backend.sent(CREATE)).toHaveLength(1);
    expect(nameBox()).toHaveValue("DEMO Resident Devi");
    expect(button(en.residents.save)).toBeEnabled();
  });

  test("offline, saving is off and nothing is queued", async () => {
    const backend = await openAddForm();
    await userEvent.type(nameBox(), "DEMO Resident Devi");
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fireEvent(window, new Event("offline"));

    expect(button(en.residents.save)).toBeDisabled();
    expect(screen.getByText(en.residents.offlineSave)).toBeInTheDocument();
    // Even a submit that gets past the disabled button sends nothing.
    fireEvent.submit(nameBox().closest("form")!);
    await new Promise((resolve) => setTimeout(resolve, 30));

    onLine.mockReturnValue(true);
    fireEvent(window, new Event("online"));
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(backend.sent(CREATE)).toEqual([]);
    expect(button(en.residents.save)).toBeEnabled();
  });
});

describe("editing a resident (TC-R-01)", () => {
  test("starts from the stored values and saves the change", async () => {
    const backend = await openEditForm();
    expect(nameBox()).toHaveValue(bala.display_name);
    expect(roomBox()).toHaveValue("12");
    expect(noteBox()).toHaveValue(bala.allergy_note);

    await userEvent.clear(roomBox());
    await userEvent.type(roomBox(), "14");
    await userEvent.click(button(en.residents.save));

    await heading(bala.display_name);
    expect(backend.sent(UPDATE)).toEqual([
      {
        p_resident_id: bala.id,
        p_display_name: bala.display_name,
        p_room: "14",
        p_allergy_note: bala.allergy_note,
        p_active: true,
      },
    ]);
    expect(screen.getByText("14")).toBeInTheDocument();
  });

  test("an old form does not undo someone else's later changes", async () => {
    const backend = await openEditForm();
    // Meanwhile another supervisor changes the note and deactivates.
    Object.assign(backend.row(bala.id), {
      allergy_note: "DEMO newer note",
      active: false,
    });

    await userEvent.type(roomBox(), "B");
    await userEvent.click(button(en.residents.save));

    await heading(bala.display_name);
    expect(backend.sent(UPDATE)[0]).toMatchObject({
      p_room: "12B",
      p_allergy_note: "DEMO newer note",
      p_active: false,
    });
  });

  test("a note the person changed is the one saved", async () => {
    const backend = await openEditForm();
    await userEvent.clear(noteBox());
    await userEvent.click(button(en.residents.save));

    await heading(bala.display_name);
    expect(backend.sent(UPDATE)[0]).toMatchObject({ p_allergy_note: "" });
    expect(screen.getByText(en.residents.noAllergyNote)).toBeInTheDocument();
  });

  test("a bad name is refused before anything is sent", async () => {
    const backend = await openEditForm();
    await userEvent.clear(nameBox());
    await userEvent.type(nameBox(), "A");
    await userEvent.click(button(en.residents.save));

    await screen.findByText(en.residents.nameLength);
    expect(backend.sent(UPDATE)).toEqual([]);
  });

  test("a refusal keeps the form and its text", async () => {
    await openEditForm({ writeError: "FORBIDDEN" });
    await userEvent.type(roomBox(), "B");
    await userEvent.click(button(en.residents.save));

    expect(await screen.findByText(en.errors.FORBIDDEN)).toBeInTheDocument();
    expect(roomBox()).toHaveValue("12B");
  });

  test("an unknown resident has no form", async () => {
    renderAt(`${LIST}/not-a-resident/edit`);

    await screen.findByText(en.errors.NOT_FOUND);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});

describe("deactivating and reactivating (D-045)", () => {
  async function openDetail(id: string, options: FakeBackendOptions = {}) {
    const backend = renderAt(`${LIST}/${id}`, options);
    await screen.findByRole("link", { name: en.residents.edit });
    return backend;
  }

  test("asks first, and Cancel changes nothing", async () => {
    const backend = await openDetail(bala.id);
    await userEvent.click(button(en.residents.deactivate));

    expect(
      screen.getByRole("group", { name: en.residents.confirmDeactivate }),
    ).toBeInTheDocument();
    expect(button(en.residents.cancel)).toHaveFocus();
    expect(backend.sent(UPDATE)).toEqual([]);

    await userEvent.click(button(en.residents.cancel));

    expect(button(en.residents.deactivate)).toHaveFocus();
    expect(backend.sent(UPDATE)).toEqual([]);
  });

  test("deactivating sends the latest stored fields", async () => {
    const backend = await openDetail(bala.id);
    // Changed by someone else after this screen was loaded.
    backend.row(bala.id).allergy_note = "DEMO newer note";
    await userEvent.click(button(en.residents.deactivate));
    await userEvent.click(button(en.residents.yesDeactivate));

    expect(
      await screen.findByRole("button", { name: en.residents.reactivate }),
    ).toBeInTheDocument();
    expect(backend.sent(UPDATE)).toEqual([
      {
        p_resident_id: bala.id,
        p_display_name: bala.display_name,
        p_room: "12",
        p_allergy_note: "DEMO newer note",
        p_active: false,
      },
    ]);
    expect(screen.getByText(en.residents.inactive)).toBeInTheDocument();
  });

  test("reactivating says plainly that doses do not restart", async () => {
    await openDetail(chitra.id);
    await userEvent.click(button(en.residents.reactivate));

    expect(
      screen.getByRole("group", {
        name: "Reactivate this resident? Doses do not restart on their own. A supervisor must confirm each prescription on this screen. Until a prescription is confirmed, no new doses are created for it, so no new dose will show as due, Overdue or Missed. The resident returns to the active list.",
      }),
    ).toBeInTheDocument();
  });

  test("prescriptions show as waiting at once, and stay so", async () => {
    const backend = await openDetail(bala.id, {
      prescriptions: [
        demoPrescription({
          id: "00000000-0000-4000-d000-000000000201",
          resident_id: bala.id,
        }),
      ],
    });
    await screen.findByRole("heading", { name: "DEMO Medicine A" });
    expect(screen.queryByText(en.prescriptions.awaiting)).toBeNull();

    await userEvent.click(button(en.residents.deactivate));
    await userEvent.click(button(en.residents.yesDeactivate));
    // On the same screen, with no reload by hand.
    expect(await screen.findAllByText(en.prescriptions.awaiting)).toHaveLength(
      2,
    );

    await userEvent.click(button(en.residents.reactivate));
    await userEvent.click(button(en.residents.yesReactivate));
    await screen.findByRole("button", {
      name: `${en.prescriptions.confirm}: DEMO Medicine A`,
    });
    expect(screen.getAllByText(en.prescriptions.awaiting)).toHaveLength(2);
    expect(backend.calls("/rest/v1/rpc/confirm_prescription")).toEqual([]);
  });

  test("an inactive resident can be reactivated", async () => {
    const backend = await openDetail(chitra.id);
    await userEvent.click(button(en.residents.reactivate));
    await userEvent.click(button(en.residents.yesReactivate));

    await screen.findByRole("button", { name: en.residents.deactivate });
    expect(backend.sent(UPDATE)[0]).toMatchObject({
      p_resident_id: chitra.id,
      p_active: true,
    });
  });

  test("the confirm button is disabled while pending", async () => {
    const holdWrite = hold();
    const backend = await openDetail(bala.id, {
      holdWrite: holdWrite.promise,
    });
    await userEvent.click(button(en.residents.deactivate));
    await userEvent.dblClick(button(en.residents.yesDeactivate));

    expect(
      await screen.findByRole("button", { name: en.residents.saving }),
    ).toBeDisabled();
    expect(button(en.residents.cancel)).toBeDisabled();
    holdWrite.release();
    await screen.findByRole("button", { name: en.residents.reactivate });
    expect(backend.sent(UPDATE)).toHaveLength(1);
  });

  test("a refusal is shown and the resident stays active", async () => {
    const backend = await openDetail(bala.id, { writeError: "FORBIDDEN" });
    await userEvent.click(button(en.residents.deactivate));
    await userEvent.click(button(en.residents.yesDeactivate));

    expect(await screen.findByText(en.errors.FORBIDDEN)).toBeInTheDocument();
    expect(backend.row(bala.id).active).toBe(true);
  });

  test("if the resident cannot be read again, nothing is written", async () => {
    const backend = await openDetail(bala.id);
    await userEvent.click(button(en.residents.deactivate));
    backend.server.residentsDown = true;
    await userEvent.click(button(en.residents.yesDeactivate));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(en.genericError),
    );
    expect(backend.sent(UPDATE)).toEqual([]);
  });
});
