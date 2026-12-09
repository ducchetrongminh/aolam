import { expect, test } from "@playwright/test";
import { checkPhoneLayout } from "./layout";

// Logged-out screens. Logged-in screens are checked in login.spec.ts.
for (const path of ["/", "/dang-nhap", "/dieu-khoan"]) {
  test(`layout of ${path}`, async ({ page }) => {
    await page.goto(path);
    await checkPhoneLayout(page);
  });
}

// Spec 004 A5, A7, A8: the intro page at 360×740 and 1280×800 (the two projects).
test("intro page: unofficial line without scrolling, 16px text, terms link", async ({ page }) => {
  await page.goto("/");
  const line = page.getByText("không phải sản phẩm chính thức").first();
  await expect(line).toBeInViewport({ ratio: 1 });
  const small = await page.evaluate(
    () =>
      [...document.querySelectorAll("main p, main li")].filter(
        (e) => Number.parseFloat(getComputedStyle(e).fontSize) < 16,
      ).length,
  );
  expect(small).toBe(0);
  await page.getByRole("link", { name: "Đọc điều khoản về dữ liệu" }).click();
  await expect(page).toHaveURL(/\/dieu-khoan$/);
});
