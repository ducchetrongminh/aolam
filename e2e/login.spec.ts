import { expect, test } from "@playwright/test";

// L1, L7 through the browser, using the test login (ADR 0008; Google is not involved).
test("log in, stay logged in on reload, log out", async ({ page }) => {
  await page.goto("/test-dang-nhap?email=ht@example.com");
  await expect(page.getByText("Đã đăng nhập: ht@example.com")).toBeVisible();
  await page.screenshot({ path: "test-results/home-logged-in.png" });

  await page.reload();
  await expect(page.getByText("ht@example.com")).toBeVisible();

  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("link", { name: "Đăng nhập" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("ht@example.com")).toBeHidden();
});
