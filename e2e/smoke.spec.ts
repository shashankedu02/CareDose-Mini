import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the app loads signed out on a phone and passes axe", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Sign in" }),
  ).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
