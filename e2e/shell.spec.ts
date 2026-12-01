import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

type Role = "caregiver" | "supervisor" | "admin" | "signed-out";

const careStaff = ["/today", "/handover", "/residents", "/notifications"];
const adminOnly = ["/admin/staff", "/admin/settings"];

// Stub sign-in until T-011.
async function useRole(page: Page, role: Role) {
  await page.addInitScript((value) => {
    window.localStorage.setItem("caredose.stubRole", value);
  }, role);
}

async function expectAccessibleAndFitting(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  for (const link of await page.getByRole("link").all()) {
    const box = await link.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

const screensByRole: Record<Role, string[]> = {
  caregiver: [...careStaff, "/admin/staff", "/nowhere"],
  supervisor: [...careStaff, "/admin/settings"],
  admin: [...adminOnly, "/today"],
  "signed-out": ["/sign-in", "/nowhere"],
};

for (const [role, paths] of Object.entries(screensByRole)) {
  test(`${role}: axe, 360 px fit and 48 px targets on each screen`, async ({
    page,
  }) => {
    await useRole(page, role as Role);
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

test("keyboard focus moves along the navigation in visual order", async ({
  page,
}) => {
  await useRole(page, "caregiver");
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  const names = ["Today", "Handover", "Residents", "Notifications"];
  const links = names.map((name) => page.getByRole("link", { name }));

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
  await expect(page.getByText("DEMO DATA")).toBeVisible();
  await expect(banner).toBeHidden();

  await context.setOffline(true);
  await expect(banner).toBeVisible();
  await expectAccessibleAndFitting(page);

  await context.setOffline(false);
  await expect(banner).toBeHidden();
});

test("the shell calls no other server", async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(String(baseURL))) outside.push(request.url());
  });
  await useRole(page, "supervisor");
  await page.goto("/today");
  await page.getByRole("link", { name: "Residents" }).click();
  await expect(page.getByRole("heading", { name: "Residents" })).toBeVisible();

  expect(outside).toEqual([]);
});
