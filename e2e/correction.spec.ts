import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { demoDose, demoEntry, DOSE_RESIDENT } from "../src/test/fake-doses";
import { signedInAs } from "./backend";

// Correction and removal at 360 px, against mocked network responses (T-029).
test.use({ serviceWorkers: "block" });

const ID = "00000000-0000-4000-f000-000000000b01";
const FIRST = "00000000-0000-4000-e000-000000000001";
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const india = (minutes: number) =>
  new Date(Date.now() + (minutes + 330) * 60_000).toISOString().slice(0, 16);

async function expectAccessibleAndFitting(page: Page) {
  expect(page.viewportSize()?.width).toBe(360);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  const targets = await page
    .locator(
      "a:visible, button:visible, input:not([type=radio]):visible, textarea:visible",
    )
    .all();
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
  }
}

test("a supervisor corrects, removes and sees every entry, at 360 px", async ({
  page,
  context,
}) => {
  const backend = await signedInAs(context, "supervisor", {
    doses: [
      demoDose({
        dose_event_id: ID,
        local_date: india(0).slice(0, 10),
        scheduled_at: at(-60),
        opens_at: at(-120),
        effective_state: "recorded",
        outcome: "given",
        quantity_given: 1,
        quantity_differs: false,
        head_record_id: FIRST,
        head_entry_type: "original",
        recorded_by_name: "DEMO Caregiver",
        recorded_at: at(-50),
        recorded_after_missed: false,
      }),
    ],
    chain: [demoEntry({ record_id: FIRST, dose_event_id: ID })],
  });

  await page.goto(`/today/${ID}`);
  await page.getByRole("button", { name: "Correct this record" }).click();
  await expectAccessibleAndFitting(page);
  await page.getByRole("radio", { name: "Given" }).check();
  await page.getByLabel(/^Quantity given/).fill("0.5");
  await page.getByLabel("When did this happen?").fill(india(-55));
  await page.getByLabel("Reason").fill("DEMO " + "y".repeat(80));
  await page.getByRole("button", { name: "Save correction" }).click();

  await expect(
    page.getByText("Saved. The correction now counts."),
  ).toBeVisible();
  await expect(page.getByText(/1\. First entry/)).toBeVisible();
  await expect(page.getByText(/2\. Correction/)).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("button", { name: "Remove this record" }).click();
  await page.getByLabel("Reason").fill("DEMO wrong dose");
  await expectAccessibleAndFitting(page);
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByText(/3\. Record removed/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enter this dose again" }),
  ).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.goto(`/residents/${DOSE_RESIDENT}`);
  await expect(page.getByText(/3\. Record removed/)).toBeVisible();
  await expectAccessibleAndFitting(page);
  expect(backend.chain).toHaveLength(3);
});
