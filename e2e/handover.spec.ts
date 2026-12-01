import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { demoDose } from "../src/test/fake-doses";
import { signedInAs } from "./backend";

// The Handover screen at 360 px, against mocked network responses (TC-V-02).
test.use({ serviceWorkers: "block" });

const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const id = (n: number) =>
  `00000000-0000-4000-f000-0000000006${String(n).padStart(2, "0")}`;

/** No axe violation, no sideways scroll, and targets of at least 48 px. */
async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  const targets = await page.locator("a:visible, button:visible").all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
}

test("a supervisor reads Handover and opens a dose, at 360 px", async ({
  page,
  context,
}) => {
  await signedInAs(context, "supervisor", {
    doses: [
      demoDose({
        dose_event_id: id(1),
        scheduled_at: at(-40),
        opens_at: at(-100),
        effective_state: "overdue",
        medicine_name: "DEMO Late " + "x".repeat(80),
      }),
      demoDose({
        dose_event_id: id(2),
        scheduled_at: at(-300),
        opens_at: at(-360),
        effective_state: "recorded",
        outcome: "given",
        recorded_after_missed: true,
        recorded_by_name: "DEMO Supervisor",
        recorded_at: at(-20),
        medicine_name: "DEMO After",
      }),
      demoDose({
        dose_event_id: id(3),
        scheduled_at: at(-60),
        opens_at: at(-120),
        effective_state: "recorded",
        outcome: "given",
        quantity_given: 0.5,
        quantity_differs: true,
        recorded_by_name: "DEMO Caregiver",
        recorded_at: at(-50),
        medicine_name: "DEMO Half",
      }),
    ],
  });

  await page.goto("/handover");
  await expect(
    page.getByRole("heading", { level: 1, name: "Handover" }),
  ).toBeVisible();
  await expect(page.getByText(/DEMO After/)).toBeVisible();
  const headings = await page
    .getByRole("heading", { level: 2 })
    .allTextContents();
  expect(headings).toEqual([
    "Not recorded: 1",
    "Recorded after it was Missed: 1",
    "Recorded with a different quantity: 1",
  ]);
  await expectAccessibleAndFitting(page);

  await page.getByRole("link", { name: /DEMO Late/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Record dose" }),
  ).toBeVisible();
});
