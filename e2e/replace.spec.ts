import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { demoDose, DOSE_RESIDENT } from "../src/test/fake-doses";
import { demoPrescription } from "../src/test/fake-prescriptions";
import { signedInAs } from "./backend";

// The replacement screen at 360 px, against mocked network responses (T-038).
test.use({ serviceWorkers: "block" });

const OLD = "00000000-0000-4000-d000-000000000401";
const at = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
}).format(new Date());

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
  }
}

test("a supervisor replaces a prescription, at 360 px", async ({
  page,
  context,
}) => {
  const dose = (n: number, change: Record<string, unknown>) =>
    demoDose({
      dose_event_id: `00000000-0000-4000-f000-00000000041${n}`,
      prescription_id: OLD,
      local_date: today,
      ...change,
    });
  const backend = await signedInAs(context, "supervisor", {
    prescriptions: [
      demoPrescription({
        id: OLD,
        resident_id: DOSE_RESIDENT,
        medicine_name: "DEMO Old " + "x".repeat(80),
      }),
    ],
    doses: [
      dose(1, { effective_state: "scheduled", scheduled_at: at(300) }),
      dose(2, { effective_state: "overdue", scheduled_at: at(-60) }),
    ],
  });

  await page.goto(`/residents/${DOSE_RESIDENT}`);
  await page.getByRole("link", { name: /^Replace: DEMO Old/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Replace prescription" }),
  ).toBeVisible();
  await expect(page.getByLabel("Medicine name")).toHaveValue("");
  await expectAccessibleAndFitting(page);

  await page.getByLabel("Medicine name").fill("DEMO New");
  await page.getByLabel("Quantity each time").fill("1");
  await page.getByLabel("Unit").selectOption("tablet");
  await page.getByLabel("Doctor's name").fill("DEMO Doctor");
  await page.getByLabel("Date on the doctor's note").fill("2026-01-05");
  await page.getByRole("checkbox", { name: /Morning/ }).check();
  await page.getByRole("button", { name: "Review" }).click();

  await expect(page.getByText("Will be cancelled: 1")).toBeVisible();
  await expect(page.getByText("Will stay: 1")).toBeVisible();
  await expectAccessibleAndFitting(page);

  await page.getByRole("button", { name: "Replace prescription" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Prescriptions" }),
  ).toBeVisible();
  expect(backend.prescriptions).toHaveLength(2);
});
