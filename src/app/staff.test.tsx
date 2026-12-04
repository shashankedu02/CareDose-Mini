import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test } from "vitest";
import { en } from "../shared/i18n/en";
import {
  FAKE_USER_ID,
  fakeBackend,
  type FakeBackendOptions,
} from "../test/fake-backend";
import { DEMO_PASSWORD, demoStaff } from "../test/fake-staff";
import { App } from "./App";
import { Providers } from "./Providers";

// SC-09 and the forced password change, against mocked network responses. The
// database rules are pgTAP's; the Edge Function's steps have their own test.

const words = en.admin.staff;
const password = en.passwordChange;
const CREATE = "/functions/v1/admin-create-staff";
const SET = "/rest/v1/rpc/set_staff_active";
const NOTE = "/rest/v1/rpc/complete_password_change";
const AUTH = "/auth/v1/user";

beforeEach(() => window.localStorage.clear());

function renderAt(path: string, options: FakeBackendOptions = {}) {
  const backend = fakeBackend({
    signedIn: true,
    role: "admin",
    staff: demoStaff(FAKE_USER_ID),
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

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: words.add }));
  await user.type(screen.getByLabelText(words.name), "DEMO New Person");
  await user.type(screen.getByLabelText(words.email), "demo-new@example.test");
  await user.selectOptions(screen.getByLabelText(words.role), "supervisor");
  await user.click(screen.getByRole("button", { name: words.create }));
}

describe("the staff list", () => {
  test("shows name, role and state; nobody can deactivate themselves or delete", async () => {
    renderAt("/admin/staff");
    expect(await screen.findByText("DEMO Caregiver")).toBeVisible();
    expect(screen.getByText("Caregiver, Active")).toBeVisible();
    expect(screen.getByText(words.you)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: `${words.deactivate}: DEMO Admin` }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
  });

  test("a supervisor is not allowed", async () => {
    renderAt("/admin/staff", { role: "supervisor" });
    expect(
      await screen.findByRole("heading", { name: en.notAllowed.title }),
    ).toBeVisible();
  });

  test("deactivating asks first", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/admin/staff");
    await user.click(
      await screen.findByRole("button", {
        name: `${words.deactivate}: DEMO Caregiver`,
      }),
    );
    expect(screen.getByText(words.deactivateQuestion)).toBeVisible();
    expect(sent(backend, SET)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: words.yesDeactivate }));
    expect(await screen.findByText("Caregiver, Deactivated")).toBeVisible();
    expect(sent(backend, SET)[0]).toMatchObject({ p_active: false });
  });
});

describe("adding a staff member", () => {
  test("nothing is chosen for the admin, and everything is asked for", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/admin/staff");
    await user.click(await screen.findByRole("button", { name: words.add }));
    expect(screen.getByLabelText(words.role)).toHaveValue("");
    await user.click(screen.getByRole("button", { name: words.create }));
    expect(await screen.findByText(en.admin.invalid.fullName)).toBeVisible();
    expect(screen.getByText(en.admin.invalid.email)).toBeVisible();
    expect(screen.getByText(en.admin.invalid.role)).toBeVisible();
    expect(sent(backend, CREATE)).toHaveLength(0);
  });

  test("the temporary password is shown once and is gone after Done", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/admin/staff");
    await fill(user);
    expect(await screen.findByText(DEMO_PASSWORD)).toBeVisible();
    expect(sent(backend, CREATE)[0]).toEqual({
      email: "demo-new@example.test",
      full_name: "DEMO New Person",
      role: "supervisor",
    });
    await user.click(screen.getByRole("button", { name: words.done }));
    expect(screen.queryByText(DEMO_PASSWORD)).toBeNull();
    expect(await screen.findByText("DEMO New Person")).toBeVisible();
  });

  test.each([
    ["EMAIL_EXISTS", en.errors.EMAIL_EXISTS],
    ["STAFF_CREATE_FAILED", en.errors.STAFF_CREATE_FAILED],
    ["FORBIDDEN", en.errors.FORBIDDEN],
  ])("a refusal %s is said in plain words", async (code, message) => {
    const user = userEvent.setup();
    renderAt("/admin/staff", { createStaffError: code });
    await fill(user);
    expect(await screen.findByText(message)).toBeVisible();
  });

  test("no answer: it is not known whether the account was made", async () => {
    const user = userEvent.setup();
    renderAt("/admin/staff", { writeUnreachable: true });
    await fill(user);
    expect(
      await screen.findByText(`${en.genericError} ${en.admin.problem.unsure}`),
    ).toBeVisible();
  });
});

describe("a temporary password must be replaced (FR-04)", () => {
  const type = async (
    user: ReturnType<typeof userEvent.setup>,
    first: string,
    second = first,
  ) => {
    await user.type(await screen.findByLabelText(password.password), first);
    await user.type(screen.getByLabelText(password.again), second);
    await user.click(screen.getByRole("button", { name: password.save }));
  };

  test("it stands in place of every screen", async () => {
    renderAt("/today", { role: "caregiver", mustChangePassword: true });
    expect(
      await screen.findByRole("heading", { name: password.title }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Today" })).toBeNull();
    expect(screen.getByRole("button", { name: en.signOut })).toBeVisible();
  });

  test("short or different passwords are refused", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/today", {
      role: "caregiver",
      mustChangePassword: true,
    });
    await type(user, "short", "other");
    expect(await screen.findByText(password.short)).toBeVisible();
    expect(screen.getByText(password.different)).toBeVisible();
    expect(sent(backend, AUTH)).toHaveLength(0);
  });

  test("after saving, the app opens", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/today", {
      role: "caregiver",
      mustChangePassword: true,
    });
    await type(user, "DEMO-new-pass-1");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Today" }),
    ).toBeVisible();
    expect(sent(backend, AUTH)).toHaveLength(1);
    expect(sent(backend, NOTE)).toHaveLength(1);
  });

  test("Auth refusing the password is said with our words only", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/today", {
      role: "caregiver",
      mustChangePassword: true,
      passwordError: "same_password",
    });
    await type(user, "DEMO-new-pass-1");
    expect(await screen.findByText(password.same)).toBeVisible();
    expect(screen.queryByText(/internal/)).toBeNull();
    expect(sent(backend, NOTE)).toHaveLength(0);
  });

  test("changed but not noted: a second try only notes it", async () => {
    const user = userEvent.setup();
    const backend = renderAt("/today", {
      role: "caregiver",
      mustChangePassword: true,
      writeError: "FORBIDDEN",
    });
    await type(user, "DEMO-new-pass-1");
    expect(await screen.findByText(password.notNoted)).toBeVisible();
    backend.server.writeError = undefined;
    await user.click(screen.getByRole("button", { name: password.save }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Today" }),
    ).toBeVisible();
    expect(sent(backend, AUTH)).toHaveLength(1);
    expect(within(document.body).queryByText(password.notNoted)).toBeNull();
  });
});
