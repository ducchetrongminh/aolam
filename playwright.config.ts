import { defineConfig } from "@playwright/test";

// Defaults are the local ones; parallel sessions set E2E_PORT, DATABASE_URL (the app) and
// MIGRATE_DATABASE_URL (the specs' seeding, see e2e/env.ts) to stay apart.
const PORT = process.env.E2E_PORT ?? "8787";
const APP_DB = process.env.DATABASE_URL ?? "postgres://aolam_app:aolam_app@localhost:5432/aolam";

const DRIVE_PORT = process.env.FAKE_DRIVE_PORT ?? "8791";
// 32 bytes of 5, base64: the same key the specs encrypt the seeded refresh token with (e2e/env.ts).
const DRIVE_KEY = "BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU=";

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
  webServer: [
    {
      // The built Worker running locally (ADR 0007), talking to the fake Drive below (spec 013).
      command: `wrangler dev --port ${PORT} --var DATABASE_URL:${APP_DB} --var TEST_LOGIN:1 --var DRIVE_TOKEN_KEY:${DRIVE_KEY} --var GOOGLE_CLIENT_ID:e2e --var GOOGLE_CLIENT_SECRET:e2e --var DRIVE_FAKE_BASE:http://localhost:${DRIVE_PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "tsx e2e/fake-drive-server.ts",
      url: `http://localhost:${DRIVE_PORT}/__fake/items`,
      reuseExistingServer: !process.env.CI,
      env: { FAKE_DRIVE_PORT: DRIVE_PORT },
    },
  ],
});
