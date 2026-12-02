import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { demoDose, DOSE_RESIDENT } from "../src/test/fake-doses";
import { signedInAs } from "./backend";

// A resident's history at 360 px, against mocked network responses (TC-V-03).
test.use({ serviceWorkers: "block" });

const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
}).format(new Date());

test("a supervisor reads a resident's history, at 360 px", async ({
  page,
  context,
}) => {
  await signedInAs(context, "supervisor", {
    doses: [
      demoDose({
        dose_event_id: "00000000-0000-4000-f000-000000000901",
        local_date: today,
        scheduled_at: at(-60),
        effective_state: "recorded",
        outcome: "given",
        quantity_given: 0.5,
        quantity_differs: true,
        recorded_by_name: "DEMO Caregiver",
        recorded_at: at(-50),
        medicine_name: "DEMO Half " + "x".repeat(80),
      }),
      demoDose({
        dose_event_id: "00000000-0000-4000-f000-000000000902",
        local_date: today,
        scheduled_at: at(-300),
        effective_state: "missed",
        medicine_name: "DEMO Gone",
      }),
    ],
  });

  await page.goto(`/residents/${DOSE_RESIDENT}`);
  await expect(
    page.getByRole("heading", { level: 2, name: "History" }),
  ).toBeVisible();
  await expect(page.getByText(/DEMO Gone/)).toBeVisible();
  await expect(page.getByText(/Different quantity given: 0.5/)).toBeVisible();

  expect(page.viewportSize()?.width).toBe(360);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  for (const name of ["From", "To", "Show"]) {
    const target = page
      .getByLabel(name, { exact: true })
      .or(page.getByRole("button", { name, exact: true }))
      .first();
    const box = await target.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
  }
});
