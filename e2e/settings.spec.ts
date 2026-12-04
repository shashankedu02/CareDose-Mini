import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signedInAs } from "./backend";

// The admin settings screen at 360 px, against mocked network responses.
test.use({ serviceWorkers: "block" });

async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  const targets = await page
    .locator("a:visible, button:visible, input:not([type=checkbox]):visible")
    .all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
  }
}

test("an admin moves a round time and saves settings, at 360 px", async ({
  page,
  context,
}) => {
  const backend = await signedInAs(context, "admin");
  await page.goto("/admin/settings");
  await expect(page.getByText(/8:00 AM, In use/)).toBeVisible();
  await expect(page.getByLabel("Home name")).toHaveValue("DEMO Home");
  await expectAccessibleAndFitting(page);

  await page.getByRole("button", { name: "Change: Morning (DEMO)" }).click();
  await page.getByLabel("Time", { exact: true }).fill("07:30");
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Move this round to 7:30 AM from tomorrow?"),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Yes, from tomorrow" }).click();
  await expect(page.getByText(/7:30 AM, In use/)).toBeVisible();

  await page.getByLabel("Overdue after this many minutes").fill("45");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Yes, save" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  expect(backend.settings.overdue_after_minutes).toBe(45);
});
