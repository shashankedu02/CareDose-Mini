import { expect, test, type Page } from "@playwright/test";

/** One online visit, finished when the service worker has cached the app. */
async function visitOnce(page: Page) {
  await page.goto("/");
  await page.evaluate(async () => {
    const { active } = await navigator.serviceWorker.ready;
    if (active && active.state !== "activated") {
      await new Promise<void>((resolve) => {
        active.addEventListener("statechange", () => {
          if (active.state === "activated") resolve();
        });
      });
    }
  });
}

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const offlineBanner = (page: Page) =>
  page.getByText("You are offline.", { exact: false });

test.beforeEach(async ({ page }) => {
  // Stub sign-in until T-011.
  await page.addInitScript(() => {
    window.localStorage.setItem("caredose.stubRole", "caregiver");
  });
});

test("after one online visit, /today reloads offline", async ({
  page,
  context,
}) => {
  await visitOnce(page);
  await page.goto("/today");
  await context.setOffline(true);

  await page.reload();

  await expect(heading(page)).toHaveText("Today");
  await expect(offlineBanner(page)).toBeVisible();
});

for (const [path, title] of [
  // The manifest start address, never opened while online.
  ["/today", "Today"],
  ["/", "Today"],
  ["/no/such/screen", "Page not found"],
  ["/today?date=2026-12-17&slot=08:00", "Today"],
] as const) {
  test(`opens ${path} offline`, async ({ page, context }) => {
    await visitOnce(page);
    await context.setOffline(true);

    const response = await page.goto(path);

    expect(response?.fromServiceWorker()).toBe(true);
    await expect(heading(page)).toHaveText(title);
    await expect(offlineBanner(page)).toBeVisible();
  });
}

test("a file address is not replaced by the app page", async ({ page }) => {
  await visitOnce(page);

  const response = await page.goto("/manifest.webmanifest");

  expect(response?.headers()["content-type"]).toContain("manifest+json");
});
