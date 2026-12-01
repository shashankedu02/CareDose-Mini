import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { demoPrescription } from "../src/test/fake-prescriptions";
import { signedInAs } from "./backend";

// The prescription list, add form and stop screen at 360 px, against mocked
// network responses.
test.use({ serviceWorkers: "block" });

const BALA = "00000000-0000-4000-c000-000000000001";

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
      "a:visible, button:visible, input:not([type=checkbox]):visible, " +
        "select:visible, textarea:visible, label:has(input):visible",
    )
    .all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

test("a supervisor adds a prescription and stops it, at 360 px", async ({
  page,
  context,
}) => {
  const long = "DEMO" + "x".repeat(96);
  const backend = await signedInAs(context, "supervisor", {
    prescriptions: [
      demoPrescription({
        id: "00000000-0000-4000-d000-000000000901",
        resident_id: BALA,
        medicine_name: long,
        status: "stopped",
        stop_effective_on: "2026-01-20",
        stop_reason: "r".repeat(500),
      }),
    ],
  });
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  await page.goto(`/residents/${BALA}`);
  await expect(page.getByRole("heading", { name: long })).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: "Add prescription" }).click();
  await expect(page.getByLabel("Medicine name")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await button(page, "Review").click();
  await expect(page.getByText("Choose at least one round time.")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByLabel("Medicine name").fill("DEMO Medicine B");
  await page.getByLabel("Quantity each time").fill("0.5");
  await page.getByLabel("Unit").selectOption("tablet");
  await page.getByLabel("Doctor's name").fill("DEMO Doctor");
  await page.getByLabel("Date on the doctor's note").fill(today);
  await page.getByLabel("Start date").fill(today);
  await page.getByLabel("Morning (DEMO), 8:00 AM").check();
  await button(page, "Review").click();
  await expect(
    page.getByRole("heading", { name: "Check against the doctor's note" }),
  ).toBeFocused();
  await expectAccessibleAndFitting(page);

  await button(page, "Save").click();
  await expect(
    page.getByRole("heading", { name: "DEMO Medicine B" }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Stop prescription: DEMO Medicine B" })
    .click();
  await expect(page.getByLabel("Stop from")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByLabel("Stop from").fill(today);
  await page.getByLabel("Reason for stopping").fill("DEMO course ended");
  await button(page, "Continue").click();
  await expect(button(page, "Cancel")).toBeFocused();
  // The form is only hidden while the question is open.
  await expect(page.getByLabel("Reason for stopping")).toBeHidden();
  await expectAccessibleAndFitting(page);
  await button(page, "Cancel").click();
  await expect(button(page, "Continue")).toBeFocused();
  await button(page, "Continue").click();
  await button(page, "Yes, stop").click();

  await expect(page.getByText("DEMO course ended")).toBeVisible();
  expect(backend.prescriptions.at(-1)).toMatchObject({
    medicine_name: "DEMO Medicine B",
    dose_quantity: 0.5,
    status: "stopped",
    stop_effective_on: today,
  });
});

test("after a reactivation, a supervisor confirms, at 360 px", async ({
  page,
  context,
}) => {
  const long = "DEMO" + "x".repeat(96);
  const backend = await signedInAs(context, "supervisor", {
    prescriptions: [
      demoPrescription({
        id: "00000000-0000-4000-d000-000000000902",
        resident_id: BALA,
        medicine_name: long,
      }),
    ],
  });
  await page.goto(`/residents/${BALA}`);
  await expect(page.getByRole("heading", { name: long })).toBeVisible();
  const waiting = page.getByText("Awaiting supervisor confirmation");

  await button(page, "Deactivate").click();
  await button(page, "Yes, deactivate").click();
  await expect(waiting).toHaveCount(2);
  await expect(
    page.getByText("Reactivate the resident before confirming."),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);

  await button(page, "Reactivate").click();
  await expect(
    page.getByText("Doses do not restart on their own."),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);
  await button(page, "Yes, reactivate").click();
  await expect(button(page, "Deactivate")).toBeVisible();
  await expect(waiting).toHaveCount(2);
  await expectAccessibleAndFitting(page);

  await button(page, `Confirm: ${long}`).click();
  await expect(button(page, "Cancel")).toBeFocused();
  await expectAccessibleAndFitting(page);
  await button(page, "Yes, confirm").click();
  await expect(waiting).toHaveCount(0);
  expect(backend.prescriptions[0]?.awaiting_confirmation_since).toBeNull();
});
