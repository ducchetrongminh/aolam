import { defineConfig } from "@playwright/test";

// Defaults are the local ones; parallel sessions set E2E_PORT, DATABASE_URL (the app) and
// MIGRATE_DATABASE_URL (the specs' seeding, see e2e/env.ts) to stay apart.
const PORT = process.env.E2E_PORT ?? "8787";
const APP_DB = process.env.DATABASE_URL ?? "postgres://aolam_app:aolam_app@localhost:5432/aolam";

export default defineConfig({
  testDir: "e2e",
  use: {
    // Optional: a preinstalled Chromium (CI downloads its own with `playwright install`).
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    baseURL: `http://localhost:${PORT}`,
  },
  // Phone first, then a laptop (constitution IX).
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    // The built Worker running locally (ADR 0007).
    command: `wrangler dev --port ${PORT} --var DATABASE_URL:${APP_DB} --var TEST_LOGIN:1`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
