import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signedInAs } from "./backend";

// The admin staff screen at 360 px, against mocked network responses.
test.use({ serviceWorkers: "block" });

async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  const targets = await page
    .locator("a:visible, button:visible, input:visible, select:visible")
    .all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
  }
}

test("an admin adds and deactivates staff, at 360 px", async ({
  page,
  context,
}) => {
  await signedInAs(context, "admin");
  await page.goto("/admin/staff");
  await expect(page.getByText("DEMO Caregiver")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("button", { name: "Add a staff member" }).click();
  await page.getByLabel("Full name").fill("DEMO " + "z".repeat(80));
  await page.getByLabel("Email").fill("demo-long@example.test");
  await page.getByLabel("Role", { exact: true }).selectOption("caregiver");
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("It is shown only now.")).toBeVisible();
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Done" }).click();

  await page
    .getByRole("button", { name: "Deactivate: DEMO Caregiver" })
    .click();
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Yes, deactivate" }).click();
  await expect(page.getByText("Caregiver, Deactivated")).toBeVisible();
});
