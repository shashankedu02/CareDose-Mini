import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { BACKEND_URL, mockBackend, signedInAs, type Role } from "./backend";

// Mocked requests are only seen reliably without a service worker.
test.use({ serviceWorkers: "block" });

const careStaff = ["/today", "/handover", "/residents", "/notifications"];
const adminOnly = ["/admin/staff", "/admin/settings"];

type Visitor = Role | "signed-out";

async function useRole(page: Page, role: Visitor) {
  if (role === "signed-out") await mockBackend(page.context());
  else await signedInAs(page.context(), role);
}

async function expectAccessibleAndFitting(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  const targets = [
    ...(await page.getByRole("link").all()),
    ...(await page.getByRole("button").all()),
  ];
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

const screensByRole: Record<Visitor, string[]> = {
  caregiver: [...careStaff, "/admin/staff", "/nowhere"],
  supervisor: [...careStaff, "/admin/settings"],
  admin: [...adminOnly, "/today"],
  "signed-out": ["/sign-in", "/nowhere"],
};

for (const [role, paths] of Object.entries(screensByRole)) {
  test(`${role}: axe, 360 px fit and 48 px targets on each screen`, async ({
    page,
  }) => {
    await useRole(page, role as Visitor);
    // Axe must not measure contrast while the sign-in card is still fading in.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const path of paths) {
      await test.step(path, async () => {
        await page.goto(path);
        await expectAccessibleAndFitting(page);
      });
    }
  });
}

test("a forbidden address shows Not allowed and a way back", async ({
  page,
}) => {
  await useRole(page, "caregiver");
  await page.goto("/admin/staff");

  await expect(
    page.getByRole("heading", { name: "Not allowed" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Go to the start screen" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
});

test("an admin who opens the start address lands on Staff", async ({
  page,
}) => {
  await useRole(page, "admin");
  await page.goto("/today");

  await expect(page.getByRole("heading", { name: "Staff" })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/staff$/);
});

test("keyboard focus moves along the navigation in visual order", async ({
  page,
}) => {
  await useRole(page, "caregiver");
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  const names = ["Today", "Handover", "Residents", "Notifications"];
  const links = names.map((name) => page.getByRole("link", { name }));

  // Sign out sits at the top of the screen, so it comes first.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeFocused();

  let previousX = -1;
  for (const link of links) {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS("outline-style", "solid");
    const x = (await link.boundingBox())?.x ?? -1;
    expect(x).toBeGreaterThan(previousX);
    previousX = x;
  }

  for (const link of links.slice(0, -1).reverse()) {
    await page.keyboard.press("Shift+Tab");
    await expect(link).toBeFocused();
  }

  // Today is focused: move to Handover and open it from the keyboard.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Handover" })).toBeVisible();
  await expect(links[1]!).toBeFocused();
  await expect(links[1]!).toHaveAttribute("aria-current", "page");
});

test("the offline banner follows the connection", async ({ page, context }) => {
  await useRole(page, "caregiver");
  await page.goto("/today");
  const banner = page.getByText("You are offline.", { exact: false });
  // The page renders, with no demo banner (D-088).
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByText("DEMO DATA")).toHaveCount(0);
  await expect(banner).toBeHidden();

  await context.setOffline(true);
  await expect(banner).toBeVisible();
  await expectAccessibleAndFitting(page);

  await context.setOffline(false);
  await expect(banner).toBeHidden();
});

test("the shell calls no server but the app's and the backend", async ({
  page,
  baseURL,
}) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (![String(baseURL), BACKEND_URL].some((own) => url.startsWith(own))) {
      outside.push(url);
    }
  });
  await useRole(page, "supervisor");
  await page.goto("/today");
  await page.getByRole("link", { name: "Residents" }).click();
  await expect(page.getByRole("heading", { name: "Residents" })).toBeVisible();

  expect(outside).toEqual([]);
});
