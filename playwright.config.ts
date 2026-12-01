import { defineConfig, devices } from "@playwright/test";
import { BACKEND_URL } from "./e2e/backend";

const baseURL = "http://localhost:4173";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL },
  projects: [
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } },
    },
  ],
  // Tests run against a fresh production build, never a stale server.
  webServer: {
    command: "npm run build && npm run preview -- --port 4173 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
    // These win over any .env.local, so the tests never reach a real project.
    env: {
      ...(process.env as Record<string, string>),
      VITE_SUPABASE_URL: BACKEND_URL,
      VITE_SUPABASE_ANON_KEY: "not-a-real-key",
    },
  },
});
