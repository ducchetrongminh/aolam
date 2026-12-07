import { test } from "@playwright/test";
import { checkPhoneLayout } from "./layout";

// Logged-out screens. Logged-in screens are checked in login.spec.ts.
for (const path of ["/", "/dang-nhap"]) {
  test(`phone layout of ${path}`, async ({ page }) => {
    await page.goto(path);
    await checkPhoneLayout(page);
  });
}
