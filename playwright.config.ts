import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: {
    // Optional: a preinstalled Chromium (CI downloads its own with `playwright install`).
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    baseURL: "http://localhost:8787",
  },
  // Phone first, then a laptop (constitution IX).
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    // The built Worker running locally (ADR 0007).
    command:
      "wrangler dev --port 8787 --var DATABASE_URL:postgres://aolam_app:aolam_app@localhost:5432/aolam --var TEST_LOGIN:1",
    url: "http://localhost:8787",
    reuseExistingServer: !process.env.CI,
  },
});
