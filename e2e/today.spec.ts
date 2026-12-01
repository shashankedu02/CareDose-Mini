import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { demoDose } from "../src/test/fake-doses";
import { demoPrescription } from "../src/test/fake-prescriptions";
import { signedInAs } from "./backend";

// The Today screen and the record sheet at 360 px, against mocked network
// responses (TC-V-01, TC-V-07, TC-V-09, TC-D-11, TC-S-02).
test.use({ serviceWorkers: "block" });

const BALA = "00000000-0000-4000-c000-000000000001";
const DAY = 86_400_000;

const india = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(Date.now() + offsetDays * DAY),
  );
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const id = (n: number) =>
  `00000000-0000-4000-f000-0000000003${String(n).padStart(2, "0")}`;

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** No axe violation, no sideways scroll, and targets of at least 48 px. */
async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  const targets = await page
    .locator(
      "a:visible, button:visible, input:not([type=checkbox]):visible, " +
        "select:visible, textarea:visible",
    )
    .all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

test("a caregiver reads Today and records a dose, at 360 px", async ({
  page,
  context,
}) => {
  const long = "DEMO" + "x".repeat(96);
  const backend = await signedInAs(context, "caregiver", {
    doses: [
      demoDose({
        dose_event_id: id(1),
        local_date: india(-1),
        scheduled_at: at(-900),
        slot_label: "Evening (DEMO)",
        effective_state: "missed",
        medicine_name: "DEMO Yesterday",
      }),
      demoDose({
        dose_event_id: id(2),
        local_date: india(),
        scheduled_at: at(-40),
        slot_label: "Noon (DEMO)",
        effective_state: "overdue",
        medicine_name: long,
        prescription_status: "stopped",
        prescription_stop_effective_on: india(),
      }),
      demoDose({
        dose_event_id: id(3),
        local_date: india(),
        scheduled_at: at(-10),
        opens_at: at(-70),
        slot_label: "Noon (DEMO)",
        effective_state: "due",
        medicine_name: "DEMO Open",
        strength_text: "DEMO 5 mg",
        instruction_note: "DEMO take with water",
        prescription_status: "stopped",
        prescription_stop_effective_on: india(4),
      }),
      demoDose({
        dose_event_id: id(4),
        local_date: india(),
        scheduled_at: at(300),
        slot_label: "Night (DEMO)",
        effective_state: "scheduled",
        medicine_name: "DEMO Later",
      }),
    ],
    prescriptions: [
      demoPrescription({
        id: "00000000-0000-4000-d000-000000000301",
        resident_id: BALA,
        medicine_name: "DEMO Waiting",
        awaiting_confirmation_since: "2026-01-10T00:00:00Z",
      }),
    ],
  });

  await page.goto("/today");
  await expect(
    page.getByRole("heading", { level: 1, name: "Today" }),
  ).toBeVisible();
  await expect(page.getByText("DEMO Yesterday")).toBeVisible();

  // Waiting prescriptions first with their count, then Earlier, then the rounds.
  const headings = await page
    .getByRole("heading", { level: 2 })
    .allTextContents();
  expect(headings).toEqual([
    "Awaiting supervisor confirmation: 1",
    "Earlier",
    "Rounds",
  ]);
  await expect(page.getByText(/^Prescription stopped on /)).toBeVisible();
  await expect(page.getByText(/^Will stop on /)).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: /DEMO Open/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Record dose" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "You are confirming what you did. CareDose cannot check that the medicine was taken.",
    ),
  ).toBeVisible();
  await expect(page.getByText("DEMO take with water")).toBeVisible();
  await expect(button(page, "Given")).toBeEnabled();
  await expectAccessibleAndFitting(page);

  await button(page, "Different quantity").click();
  await page.getByLabel("Quantity given").fill("0.5");
  await expect(page.getByLabel("Reason")).toBeVisible();
  await button(page, "Save as Given").click();
  await expect(page.getByText("Write a reason.")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByLabel("Reason").fill("DEMO half the dose");
  await button(page, "Save as Given").click();
  await expect(
    page.getByText("Saved. This dose is now recorded."),
  ).toBeVisible();
  await expect(
    page.getByText("Recorded by DEMO Staff", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Different quantity given")).toBeVisible();
  await expectAccessibleAndFitting(page);
  expect(
    backend.doses.find((row) => row.dose_event_id === id(3)),
  ).toMatchObject({
    effective_state: "recorded",
    outcome: "given",
    quantity_given: 0.5,
    quantity_differs: true,
  });

  await page.getByRole("link", { name: "Back to Today" }).click();
  await expect(page.getByText("Given").first()).toBeVisible();
  await expectAccessibleAndFitting(page);
});

test("offline, the record buttons are disabled", async ({ page, context }) => {
  await signedInAs(context, "caregiver", {
    doses: [
      demoDose({
        dose_event_id: id(5),
        scheduled_at: at(-10),
        opens_at: at(-70),
        effective_state: "due",
      }),
    ],
  });
  await page.goto(`/today/${id(5)}`);
  await expect(button(page, "Given")).toBeEnabled();

  await context.setOffline(true);

  await expect(button(page, "Given")).toBeDisabled();
  await expect(
    page.getByText("You are offline. Nothing can be recorded."),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);
});
