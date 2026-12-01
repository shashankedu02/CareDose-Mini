import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, test, vi } from "vitest";
import type { StubRole } from "../features/auth";
import { en } from "../shared/i18n/en";
import type { GetServerTime } from "../shared/lib/server-time";
import { App } from "./App";
import { Providers } from "./Providers";

function renderApp(
  role: StubRole,
  path: string,
  getServerTime?: GetServerTime,
) {
  render(
    <Providers role={role} getServerTime={getServerTime}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
}

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

const navLabels = () =>
  within(screen.getByRole("navigation", { name: en.navLabel }))
    .getAllByRole("link")
    .map((link) => link.textContent);

const careStaffScreens = ["Today", "Handover", "Residents", "Notifications"];

describe("role-aware navigation (FR-02)", () => {
  test.each([
    ["caregiver", careStaffScreens, "Today"],
    ["supervisor", careStaffScreens, "Today"],
    ["admin", ["Staff", "Settings"], "Staff"],
  ] as const)("%s sees only its screens", (role, labels, home) => {
    renderApp(role, "/");

    expect(navLabels()).toEqual(labels);
    expect(heading()).toBe(home);
  });

  test.each([
    ["caregiver", "/admin/staff"],
    ["supervisor", "/admin/settings"],
    ["admin", "/today"],
    ["admin", "/handover"],
    ["admin", "/residents"],
    ["admin", "/notifications"],
  ] as const)("%s opening %s sees Not allowed", (role, path) => {
    renderApp(role, path);

    expect(heading()).toBe(en.notAllowed.title);
  });

  test.each(["/", "/today", "/admin/staff"])(
    "signed out, %s shows sign-in with no navigation",
    (path) => {
      renderApp("signed-out", path);

      expect(heading()).toBe(en.signIn.title);
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    },
  );

  test("signed in, the sign-in address goes to the start screen", () => {
    renderApp("caregiver", "/sign-in");

    expect(heading()).toBe("Today");
  });

  test("an unknown address shows Page not found", () => {
    renderApp("caregiver", "/nowhere");

    expect(heading()).toBe(en.notFound.title);
  });
});

describe("clock warning (TC-S-06)", () => {
  const serverClock = (offsetMs: number) =>
    vi.fn<GetServerTime>(() =>
      Promise.resolve({
        now: new Date(Date.now() + offsetMs).toISOString(),
        timezone: "Asia/Kolkata",
      }),
    );
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const minute = 60_000;

  test.each([
    ["10 minutes ahead of the phone", 10 * minute],
    ["10 minutes behind the phone", -10 * minute],
    ["just over the limit", 2 * minute + 5_000],
  ])("warns when the server is %s", async (_label, offset) => {
    renderApp("caregiver", "/today", serverClock(offset));

    expect(await screen.findByText(en.clockWarning)).toBeInTheDocument();
  });

  test.each([
    ["matches", 0],
    ["is just within the limit", 2 * minute - 5_000],
  ])("stays quiet when the server clock %s", async (_label, offset) => {
    const getServerTime = serverClock(offset);
    renderApp("caregiver", "/today", getServerTime);
    await settle();

    expect(getServerTime).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(en.clockWarning)).not.toBeInTheDocument();
  });

  test.each([
    ["is unavailable", () => Promise.resolve(null)],
    ["fails", () => Promise.reject(new Error("network"))],
    [
      "returns an unreadable time",
      () => Promise.resolve({ now: "soon", timezone: "Asia/Kolkata" }),
    ],
  ])("stays quiet when the server time %s", async (_label, getServerTime) => {
    renderApp("caregiver", "/today", getServerTime);
    await settle();

    expect(screen.queryByText(en.clockWarning)).not.toBeInTheDocument();
  });

  test("asks once per session, not once per screen", async () => {
    const getServerTime = serverClock(0);
    renderApp("caregiver", "/today", getServerTime);
    await settle();
    fireEvent.click(screen.getByRole("link", { name: "Handover" }));
    await settle();

    expect(heading()).toBe("Handover");
    expect(getServerTime).toHaveBeenCalledTimes(1);
  });

  test("does not ask when signed out", async () => {
    const getServerTime = serverClock(10 * minute);
    renderApp("signed-out", "/", getServerTime);
    await settle();

    expect(getServerTime).not.toHaveBeenCalled();
  });
});
