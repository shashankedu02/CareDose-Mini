import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signedInAs, type Backend } from "./backend";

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

let backend: Backend;

test.beforeEach(async ({ context }) => {
  backend = await signedInAs(context, "caregiver");
});

/** One online visit by a signed-in person, whose role the app then keeps. */
async function visitSignedIn(page: Page) {
  await visitOnce(page);
  await page.goto("/today");
  await expect(heading(page)).toHaveText("Today");
}

async function goOffline(context: BrowserContext) {
  backend.offline = true;
  await context.setOffline(true);
}

test("after one online visit, /today reloads offline", async ({
  page,
  context,
}) => {
  await visitSignedIn(page);
  await goOffline(context);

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
    await visitSignedIn(page);
    await goOffline(context);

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
