import { expect, test } from "@playwright/test";
import { checkPhoneLayout } from "./layout";

// Spec 018: the QR is big enough to scan and the page does not scroll sideways, at 360 and 1280.
test("donate page: QR large and fully loaded, no sideways scroll", async ({ page }) => {
  await page.goto("/ung-ho");
  await checkPhoneLayout(page);
  const qr = page.getByRole("img", { name: /Mã QR VietQR/ });
  await expect(qr).toBeInViewport();
  const { w, natural } = await qr.evaluate((e) => ({
    w: e.getBoundingClientRect().width,
    natural: (e as HTMLImageElement).naturalWidth,
  }));
  expect(natural).toBeGreaterThan(0);
  expect(w).toBeGreaterThanOrEqual(240);
});

test("home page: the QR block is there and loads", async ({ page }) => {
  await page.goto("/");
  const qr = page.getByRole("img", { name: /Mã QR VietQR/ });
  await qr.scrollIntoViewIfNeeded();
  await expect
    .poll(() => qr.evaluate((e) => (e as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await checkPhoneLayout(page);
});
