import { expect, test } from "@playwright/test";
import pg from "pg";
import { checkPhoneLayout } from "./layout";

const OWNER = "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";

// C1 through the browser: province → commune → form → the new unit's home page.
test("create a unit end to end", async ({ page }, testInfo) => {
  const EMAIL = `e2e-create-${testInfo.project.name}@example.com`;
  const NAME = `GĐPT E2E ${testInfo.project.name}`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${EMAIL}`);
    await expect(page).toHaveURL("/don-vi-cua-toi");
    await page.getByRole("link", { name: "Tạo đơn vị mới" }).click();

    await page.getByLabel("Tỉnh / thành phố").selectOption({ label: "Thành phố Hà Nội" });
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByLabel("Phường / xã").selectOption({ label: "Phường Ba Đình" });
    await page.getByRole("button", { name: "Tiếp tục" }).click();

    await expect(page.getByRole("heading", { name: "Phường Ba Đình" })).toBeVisible();
    await expect(page.getByText("Đơn vị của bạn đã có?")).toBeVisible();
    await page.screenshot({ path: `test-results/create-top-${testInfo.project.name}.png` });
    await checkPhoneLayout(page);

    // Errors first: nothing filled in, terms not ticked.
    await page.getByRole("button", { name: "Tạo đơn vị" }).click();
    await expect(page.getByText("Hãy nhập tên đơn vị.")).toBeVisible();
    await page.screenshot({
      path: `test-results/create-errors-${testInfo.project.name}.png`,
      fullPage: true,
    });
    await checkPhoneLayout(page);

    await page.getByLabel("Tên đơn vị").fill(NAME);
    await page.getByLabel("Địa chỉ tự viện").fill("12 Hàng Bài");
    await page.getByLabel("Họ và tên").fill("Nguyễn Văn An");
    await page.getByLabel("Thư ký").check();
    await page.getByLabel("Tôi đồng ý").check();
    await page.getByRole("button", { name: "Tạo đơn vị" }).click();

    await expect(page).toHaveURL(/\/don-vi\/[0-9a-f-]{36}\/$/);
    await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
    const n = await db.query(
      `select count(*)::int n from troop t join unit u on u.id = t.unit_id where u.name = $1`,
      [NAME],
    );
    expect(n.rows[0].n).toBe(6);
  } finally {
    await db.query(`delete from unit where name = $1`, [NAME]);
    await db.end();
  }
});
