import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signedInAs } from "./backend";

// SC-04 and the shell of SC-05 at 360 px, against mocked network responses.
test.use({ serviceWorkers: "block" });

const BALA = "00000000-0000-4000-c000-000000000001";

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** No axe violation, no sideways scroll, and targets of at least 48 px. */
async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  // A checkbox is tapped through its label, so the label is measured.
  const targets = await page
    .locator(
      "a, button, input:not([type=checkbox]), textarea, label:has(input)",
    )
    .all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

test("TC-R-01: a supervisor adds, edits, deactivates and reactivates", async ({
  page,
  context,
}) => {
  const backend = await signedInAs(context, "supervisor");
  await page.goto("/residents");
  await expect(page.getByText("DEMO Resident Asha")).toBeVisible();
  await expect(page.getByText("DEMO Resident Chitra")).toHaveCount(0);
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: "Add resident" }).click();
  await expect(heading(page, "Add resident")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByLabel("Name").fill("A");
  await button(page, "Save").click();
  await expect(
    page.getByText("Enter a name of 2 to 100 characters."),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByLabel("Name").fill("DEMO Resident Devi");
  await page.getByLabel("Room (optional)").fill("7");
  await page.getByLabel("Allergy note (optional)").fill("DEMO note\nline two");
  await button(page, "Save").click();
  await expect(heading(page, "DEMO Resident Devi")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("DEMO Resident Devi");
  await expectAccessibleAndFitting(page);
  await page.getByLabel("Room (optional)").fill("8");
  await button(page, "Save").click();
  await expect(page.getByText("8", { exact: true })).toBeVisible();

  await button(page, "Deactivate").click();
  await expect(button(page, "Cancel")).toBeFocused();
  await expectAccessibleAndFitting(page);
  await button(page, "Yes, deactivate").click();
  await expect(button(page, "Reactivate")).toBeVisible();

  await page.getByRole("link", { name: "All residents" }).click();
  await expect(page.getByText("DEMO Resident Asha")).toBeVisible();
  await expect(page.getByText("DEMO Resident Devi")).toHaveCount(0);

  await page.getByLabel("Show inactive").check();
  await page.getByRole("link", { name: /DEMO Resident Devi/ }).click();
  await button(page, "Reactivate").click();
  await button(page, "Yes, reactivate").click();
  await expect(button(page, "Deactivate")).toBeVisible();

  expect(backend.residents.at(-1)).toMatchObject({
    display_name: "DEMO Resident Devi",
    room: "8",
    allergy_note: "DEMO note\nline two",
    active: true,
  });
});

test("a caregiver gets a read-only list and detail", async ({
  page,
  context,
}) => {
  await signedInAs(context, "caregiver");
  await page.goto("/residents");
  await expect(page.getByText("DEMO Resident Bala")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add resident" })).toHaveCount(0);
  await expect(page.getByLabel("Show inactive")).toHaveCount(0);
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: /DEMO Resident Bala/ }).click();
  await expect(heading(page, "DEMO Resident Bala")).toBeVisible();
  await expect(page.getByText("DEMO note: peanuts")).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
  await expect(button(page, "Deactivate")).toHaveCount(0);
  await expectAccessibleAndFitting(page);

  await page.goto(`/residents/${BALA}/edit`);
  await expect(heading(page, "Not allowed")).toBeVisible();
});

test("very long text stays inside a 360 px screen", async ({
  page,
  context,
}) => {
  const long = "DEMO" + "x".repeat(96);
  await signedInAs(context, "supervisor", {
    residents: [
      {
        id: BALA,
        display_name: long,
        room: "r".repeat(300),
        allergy_note: "n".repeat(600),
        active: true,
      },
    ],
  });
  await page.goto("/residents");
  await expect(page.getByText(long)).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: new RegExp(long) }).click();
  await expect(heading(page, long)).toBeVisible();
  await expectAccessibleAndFitting(page);
});

test("offline, the form says it cannot save", async ({ page, context }) => {
  await signedInAs(context, "supervisor");
  await page.goto("/residents/new");
  await page.getByLabel("Name").fill("DEMO Resident Devi");

  await context.setOffline(true);

  await expect(button(page, "Save")).toBeDisabled();
  await expect(
    page.getByText("You are offline. Changes cannot be saved."),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);
});
