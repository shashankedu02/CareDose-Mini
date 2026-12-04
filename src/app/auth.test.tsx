import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test } from "vitest";
import { KNOWN_ROLE_KEY } from "../features/auth";
import { en } from "../shared/i18n/en";
import {
  FAKE_EMAIL,
  FAKE_USER_ID,
  fakeBackend,
  type FakeBackendOptions,
} from "../test/fake-backend";
import { App } from "./App";
import { Providers } from "./Providers";

// Sign-in, session, sign-out and the account screens against mocked network
// responses (TC-A-01, TC-A-02 unit part).

beforeEach(() => window.localStorage.clear());

function renderApp(options: FakeBackendOptions = {}, path = "/sign-in") {
  const backend = fakeBackend(options);
  render(
    <Providers supabase={backend.client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  return backend;
}

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const emailBox = () => screen.getByLabelText(en.signIn.email);
const passwordBox = () => screen.getByLabelText(en.signIn.password);
const submitButton = () =>
  screen.getByRole("button", { name: en.signIn.submit });

async function signIn(email = FAKE_EMAIL, password = "typed in a test") {
  const user = userEvent.setup();
  await heading(en.signIn.title);
  if (email) await user.type(emailBox(), email);
  if (password) await user.type(passwordBox(), password);
  await user.click(submitButton());
  return user;
}

const signOutButton = () => screen.getByRole("button", { name: en.signOut });
const remember = (userId: string, role: string) =>
  window.localStorage.setItem(KNOWN_ROLE_KEY, JSON.stringify({ userId, role }));

describe("sign-in form (SC-01)", () => {
  test("empty fields are named and nothing is sent", async () => {
    const backend = renderApp();
    await signIn("", "");

    expect(
      await screen.findByText(en.signIn.emailRequired),
    ).toBeInTheDocument();
    expect(screen.getByText(en.signIn.passwordRequired)).toBeInTheDocument();
    expect(emailBox()).toHaveAccessibleDescription(en.signIn.emailRequired);
    expect(emailBox()).toHaveAttribute("aria-invalid", "true");
    expect(backend.requests).toEqual([]);
  });

  test("an incomplete email address is not sent", async () => {
    const backend = renderApp();
    await signIn("demo-staff");

    expect(await screen.findByText(en.signIn.emailInvalid)).toBeInTheDocument();
    expect(backend.requests).toEqual([]);
  });

  test.each([
    ["invalid_credentials", en.signIn.invalidCredentials],
    ["over_request_rate_limit", en.genericError],
  ])("%s shows only catalogue text", async (signInError, message) => {
    renderApp({ signInError });
    await signIn();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(message),
    );
    expect(document.body).not.toHaveTextContent("internal auth text");
    expect(await heading(en.signIn.title)).toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });

  test("the button is disabled while the request is pending", async () => {
    let release = () => {};
    const holdSignIn = new Promise<void>((resolve) => {
      release = resolve;
    });
    const backend = renderApp({ holdSignIn });
    await signIn();

    const pending = await screen.findByRole("button", {
      name: en.signIn.submitting,
    });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    release();

    await heading("Today");
    expect(backend.calls("/auth/v1/token")).toHaveLength(1);
  });

  test.each([
    ["caregiver", "Today"],
    ["supervisor", "Today"],
    ["admin", "Staff"],
  ] as const)("a %s who signs in lands on %s", async (role, title) => {
    const backend = renderApp({ role });
    await signIn(`  ${FAKE_EMAIL}  `);

    expect(await heading(title)).toBeInTheDocument();
    expect(backend.hasStoredSession()).toBe(true);
    const [request] = backend.calls("/auth/v1/token");
    expect(JSON.parse(request?.body ?? "{}")).toMatchObject({
      email: FAKE_EMAIL,
    });
  });

  test("only the person's own role and state are asked for", async () => {
    const backend = renderApp({ signedIn: true });
    await heading("Today");

    const [request] = backend.calls("/rest/v1/staff_profiles");
    const query = new URLSearchParams(request?.search);
    expect(request?.method).toBe("GET");
    expect(query.get("select")).toBe("role,active,must_change_password");
    expect(query.get("id")).toBe(`eq.${FAKE_USER_ID}`);
  });

  test("without backend settings it says so and has no form", async () => {
    render(
      <Providers supabase={null}>
        <MemoryRouter initialEntries={["/today"]}>
          <App />
        </MemoryRouter>
      </Providers>,
    );

    await heading(en.signIn.title);
    expect(screen.getByText(en.signIn.notConfigured)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("session and sign-out", () => {
  test("a stored session opens the app without signing in", async () => {
    const backend = renderApp({ signedIn: true, role: "supervisor" });

    expect(await heading("Today")).toBeInTheDocument();
    expect(backend.calls("/auth/v1/token")).toEqual([]);
  });

  test("sign-out returns to sign-in and leaves nothing behind", async () => {
    const backend = renderApp({ signedIn: true });
    await heading("Today");
    expect(window.localStorage.getItem(KNOWN_ROLE_KEY)).not.toBeNull();

    await userEvent.click(signOutButton());

    expect(await heading(en.signIn.title)).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(backend.hasStoredSession()).toBe(false);
    expect(window.localStorage.getItem(KNOWN_ROLE_KEY)).toBeNull();
    // This phone only, not the person's other devices (D-042).
    await waitFor(() =>
      expect(backend.calls("/auth/v1/logout")).toHaveLength(1),
    );
    expect(backend.calls("/auth/v1/logout")[0]?.search).toBe("?scope=local");
  });

  test("sign-out works when the server cannot be reached", async () => {
    const backend = renderApp({ signedIn: true, signOutUnreachable: true });
    await heading("Today");

    await userEvent.click(signOutButton());

    expect(await heading(en.signIn.title)).toBeInTheDocument();
    expect(backend.hasStoredSession()).toBe(false);
    expect(window.localStorage.getItem(KNOWN_ROLE_KEY)).toBeNull();
  });

  test("the next person on the phone gets their own screens", async () => {
    // Starts on Residents: Today reads the server time itself, which would add
    // calls to the count below.
    const backend = renderApp(
      { signedIn: true, role: "caregiver" },
      "/residents",
    );
    await heading("Residents");
    await userEvent.click(signOutButton());
    backend.server.role = "admin";

    await signIn();

    expect(await heading("Staff")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: en.navLabel });
    expect(within(nav).getAllByRole("link")).toHaveLength(2);
    // Both the profile and the clock were asked for again.
    // Own-profile reads only: the Staff screen reads the whole list as well.
    expect(
      backend
        .calls("/rest/v1/staff_profiles")
        .filter((call) => call.search.includes("id=eq.")),
    ).toHaveLength(2);
    await waitFor(() =>
      expect(backend.calls("/rest/v1/rpc/get_server_time")).toHaveLength(2),
    );
  });
});

describe("deactivated or not set up", () => {
  test("no visible profile row shows the deactivated screen", async () => {
    remember(FAKE_USER_ID, "caregiver");
    const backend = renderApp({ signedIn: true, role: null }, "/today");

    await heading(en.accountInactive.title);
    expect(screen.getByText(en.accountInactive.body)).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(KNOWN_ROLE_KEY)).toBeNull();
    expect(backend.calls("/rest/v1/rpc/get_server_time")).toEqual([]);

    await userEvent.click(signOutButton());
    expect(await heading(en.signIn.title)).toBeInTheDocument();
  });

  test("a deactivation is noticed when the app comes back to front", async () => {
    const backend = renderApp({ signedIn: true });
    await heading("Today");
    backend.server.role = null;

    fireEvent(window, new Event("visibilitychange"));

    expect(await heading(en.accountInactive.title)).toBeInTheDocument();
  });
});

describe("a profile that cannot be read", () => {
  test("a server error offers to try again, with no internal text", async () => {
    const backend = renderApp({ signedIn: true, profile: "server-error" });

    await heading(en.accountUnavailable.title);
    expect(document.body).not.toHaveTextContent("internal database text");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(signOutButton()).toBeInTheDocument();

    backend.server.profile = undefined;
    await userEvent.click(
      screen.getByRole("button", { name: en.accountUnavailable.retry }),
    );

    expect(await heading("Today")).toBeInTheDocument();
  });

  test("with no answer, the remembered role opens the app", async () => {
    remember(FAKE_USER_ID, "supervisor");
    const backend = renderApp({ signedIn: true, profile: "no-answer" });

    expect(await heading("Today")).toBeInTheDocument();
    // No waiting between retries.
    expect(backend.calls("/rest/v1/staff_profiles")).toHaveLength(1);
  });

  test.each([
    ["nothing is remembered", null, "no-answer"],
    ["another person is remembered", "someone-else", "no-answer"],
    ["the server answered with an error", FAKE_USER_ID, "server-error"],
  ] as const)("no remembered role is used when %s", async (_why, id, mode) => {
    if (id) remember(id, "admin");
    renderApp({ signedIn: true, profile: mode });

    expect(await heading(en.accountUnavailable.title)).toBeInTheDocument();
  });

  test("a damaged remembered value is ignored", async () => {
    window.localStorage.setItem(KNOWN_ROLE_KEY, "{not json");
    renderApp({ signedIn: true, profile: "no-answer" });

    expect(await heading(en.accountUnavailable.title)).toBeInTheDocument();
  });
});

describe("the role remembered for an offline start (D-042)", () => {
  const stored = () => window.localStorage.getItem(KNOWN_ROLE_KEY);
  const comeToFront = () => fireEvent(window, new Event("visibilitychange"));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  test("it holds only the id and the role, and sign-out removes both", async () => {
    renderApp({ signedIn: true, role: "supervisor" });
    await heading("Today");
    expect(JSON.parse(stored() ?? "null")).toEqual({
      userId: FAKE_USER_ID,
      role: "supervisor",
    });

    await userEvent.click(signOutButton());
    await heading(en.signIn.title);

    // Nothing at all is left in the browser's storage.
    expect(Object.keys(window.localStorage)).toEqual([]);
  });

  test("a profile reply that arrives after sign-out is not stored", async () => {
    const backend = renderApp({ signedIn: true });
    await heading("Today");
    let release = () => {};
    backend.server.holdProfile = new Promise<void>((resolve) => {
      release = resolve;
    });
    comeToFront();
    await waitFor(() =>
      expect(backend.calls("/rest/v1/staff_profiles")).toHaveLength(2),
    );

    await userEvent.click(signOutButton());
    await heading(en.signIn.title);
    release();
    await settle();

    expect(stored()).toBeNull();
  });

  test.each([
    ["no profile row", { role: null }],
    ["a row that says not active", { profileActive: false }],
  ] as const)(
    "%s removes it, also for a later offline start",
    async (_why, answer) => {
      remember(FAKE_USER_ID, "caregiver");
      const first = renderApp({ signedIn: true, ...answer });
      await heading(en.accountInactive.title);
      expect(stored()).toBeNull();

      // The connection is lost while that screen is open.
      first.server.profile = "no-answer";
      comeToFront();
      await settle();
      expect(await heading(en.accountInactive.title)).toBeInTheDocument();

      // And on the next start, offline.
      cleanup();
      renderApp({ signedIn: true, profile: "no-answer" });
      expect(await heading(en.accountUnavailable.title)).toBeInTheDocument();
    },
  );

  test.each([401, 403, 404, 503])(
    "it is not used when the server answers %i",
    async (profileStatus) => {
      remember(FAKE_USER_ID, "supervisor");
      renderApp({ signedIn: true, profileStatus });

      expect(await heading(en.accountUnavailable.title)).toBeInTheDocument();
    },
  );

  test("it is not used when a reply is cut off part way", async () => {
    remember(FAKE_USER_ID, "supervisor");
    renderApp({ signedIn: true, profile: "cut-off" });

    expect(await heading(en.accountUnavailable.title)).toBeInTheDocument();
  });
});

describe("the real get_server_time call (TC-S-06)", () => {
  test("a server clock 10 minutes away shows the warning", async () => {
    // On Residents, so that the count is the session's own check.
    const backend = renderApp(
      { signedIn: true, clockOffsetMs: 10 * 60_000 },
      "/residents",
    );

    expect(await screen.findByText(en.clockWarning)).toBeInTheDocument();
    const calls = backend.calls("/rest/v1/rpc/get_server_time");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
  });
});
