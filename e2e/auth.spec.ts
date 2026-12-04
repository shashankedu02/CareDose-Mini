import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { EMAIL, mockBackend, signedInAs } from "./backend";

// TC-A-01, TC-A-02 and the browser part of TC-S-06, against mocked network
// responses. They do not show that a real Supabase project accepts a sign-in.
test.use({ serviceWorkers: "block" });

const WARNING = "This phone's clock looks wrong.";
const SERVER_TIME = "/rest/v1/rpc/get_server_time";

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name });
const signOut = (page: Page) => page.getByRole("button", { name: "Sign out" });

async function fillAndSubmit(page: Page) {
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill("typed in a test");
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** No axe violation, no sideways scroll, and targets of at least 48 px. */
async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  const targets = await page.locator("main").locator("input, button, a").all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

test("the sign-in screen passes axe at 360 px, also with errors", async ({
  page,
  context,
}) => {
  await mockBackend(context, { rejectSignIn: true });
  // Axe must not measure contrast while the card is still fading in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sign-in");
  await expect(heading(page, "Sign in")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await fillAndSubmit(page);
  await expect(page.getByRole("alert")).toHaveText(
    "The email or password is not correct.",
  );
  await expectAccessibleAndFitting(page);
});

test("sign in with the keyboard alone", async ({ page, context }) => {
  await mockBackend(context);
  await page.goto("/sign-in");

  await page.getByLabel("Email").focus();
  await page.keyboard.type(EMAIL);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password")).toBeFocused();
  await page.keyboard.type("typed in a test");
  await page.keyboard.press("Enter");

  await expect(heading(page, "Today")).toBeVisible();
});

test("TC-A-01: the session survives a reload; sign-out ends it", async ({
  page,
  context,
}) => {
  const backend = await mockBackend(context, { role: "supervisor" });
  await page.goto("/sign-in");
  await fillAndSubmit(page);
  await expect(heading(page, "Today")).toBeVisible();

  await page.reload();
  await expect(heading(page, "Today")).toBeVisible();
  expect(
    backend.paths.filter((path) => path === "/auth/v1/token"),
  ).toHaveLength(1);

  await signOut(page).click();
  await expect(heading(page, "Sign in")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);

  await page.reload();
  await expect(heading(page, "Sign in")).toBeVisible();
  const stored = await page.evaluate(() => Object.keys(window.localStorage));
  expect(stored).toEqual([]);
});

for (const [role, allowed, forbidden] of [
  [
    "caregiver",
    ["Today", "Handover", "Residents", "Notifications"],
    ["/admin/staff", "/admin/settings"],
  ],
  [
    "supervisor",
    ["Today", "Handover", "Residents", "Notifications"],
    ["/admin/staff", "/admin/settings"],
  ],
  // `/today` is where the app opens; an admin is sent on to Staff (D-043).
  ["admin", ["Staff", "Settings"], ["/handover", "/residents"]],
] as const) {
  test(`TC-A-02: a ${role} sees only allowed screens`, async ({
    page,
    context,
  }) => {
    await signedInAs(context, role);
    await page.goto("/sign-in");

    await expect(page.getByRole("navigation").getByRole("link")).toHaveText([
      ...allowed,
    ]);
    for (const path of forbidden) {
      await page.goto(path);
      await expect(heading(page, "Not allowed")).toBeVisible();
    }
  });
}

test("a deactivated account gets its own screen", async ({ page, context }) => {
  await signedInAs(context, null);
  await page.goto("/today");

  await expect(heading(page, "Account deactivated")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expectAccessibleAndFitting(page);

  await signOut(page).click();
  await expect(heading(page, "Sign in")).toBeVisible();
});

test("TC-S-06: a phone clock 10 minutes wrong shows a warning", async ({
  page,
  context,
}) => {
  const backend = await signedInAs(context, "caregiver", {
    clockOffsetMs: 10 * 60_000,
  });
  await page.goto("/today");

  await expect(page.getByText(WARNING, { exact: false })).toBeVisible();
  expect(backend.paths).toContain(SERVER_TIME);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test("TC-S-06: a right clock shows no warning, asked once", async ({
  page,
  context,
}) => {
  const backend = await signedInAs(context, "caregiver");
  const answered = page.waitForResponse((response) =>
    response.url().endsWith(SERVER_TIME),
  );
  // Starts on Residents and moves to Notifications: Today and Handover read the
  // server time themselves.
  await page.goto("/residents");
  await answered;

  await page.getByRole("link", { name: "Notifications" }).click();
  await expect(heading(page, "Notifications")).toBeVisible();

  await expect(page.getByText(WARNING, { exact: false })).toHaveCount(0);
  expect(backend.paths.filter((path) => path === SERVER_TIME)).toHaveLength(1);
});
