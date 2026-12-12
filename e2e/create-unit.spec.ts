import { expect, test } from "@playwright/test";
import pg from "pg";
import { OWNER } from "./env";
import { checkPhoneLayout } from "./layout";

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

    // One page: tỉnh, then phường/xã appears on the same page, then the unit info.
    await expect(page.getByRole("heading", { name: "Đơn vị ở đâu?" })).toBeVisible();
    await expect(page.getByLabel("Phường / xã")).toBeHidden();
    await checkPhoneLayout(page);
    await page.getByLabel("Tỉnh / thành phố").selectOption({ label: "Thành phố Huế" });
    await expect(page.getByLabel("Phường / xã")).toBeVisible();
    await page.getByLabel("Phường / xã").selectOption({ label: "Phường Thuận Hóa" });
    await expect(
      page.getByText("Đơn vị của bạn đã có?").or(page.getByText("Chưa có đơn vị")),
    ).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Tạo đơn vị mới" }).click();

    // Step 2: unit info. Errors first: nothing filled in.
    await expect(page.getByRole("heading", { name: "Thông tin đơn vị" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByText("Hãy nhập tên đơn vị.")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByLabel("Tên đơn vị").fill(NAME);
    await page.getByLabel("Tên tự viện").fill("Chùa Quán Sứ");
    await page.getByLabel("Địa chỉ tự viện").fill("12 Hàng Bài");
    await page.getByRole("button", { name: "Tiếp tục" }).click();

    // Step 3: the six Đoàn.
    await expect(page.getByRole("heading", { name: "Các Đoàn" })).toBeVisible();
    await checkPhoneLayout(page);
    // Open one Đoàn in place, remove it and bring it back.
    await expect(page.locator("#troop_name_2")).toBeHidden();
    await page.locator("#troop-2").getByText("Sửa").click();
    await expect(page.locator("#troop_name_2")).toHaveValue("Thiếu Nam");
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Bỏ Đoàn này" }).click();
    await expect(page.locator("s", { hasText: "Thiếu Nam" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Hoàn lại" }).click();
    await expect(page.locator("s")).toHaveCount(0);
    // Add a seventh Đoàn without a name: the error opens it and says what is missing.
    await page.getByText("+ Thêm Đoàn").first().click();
    await page.locator("#troop_gender_6").selectOption({ label: "Chung" });
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByText("Hãy nhập tên cho Đoàn này.")).toBeVisible();
    await expect(page.getByText("Hãy chọn ngành cho Đoàn này.")).toBeVisible();
    await checkPhoneLayout(page);
    await page.locator("#troop_name_6").fill("Gia đình Mới");
    await page.locator("#troop_branch_6").selectOption({ label: "Thanh" });
    await page.getByRole("button", { name: "Tiếp tục" }).click();

    // Step 4: about me; Đoàn trưởng shows the Đoàn picker.
    await expect(page.getByRole("heading", { name: "Về bạn" })).toBeVisible();
    await page.getByLabel("Họ và tên").fill("Nguyễn Văn An");
    await page.getByLabel("Thư ký").check();
    await expect(page.getByLabel("Đoàn nào?")).toBeHidden();
    await page.getByLabel("Chức vụ ở Đoàn").selectOption({ label: "Đoàn trưởng" });
    await expect(page.getByLabel("Đoàn nào?")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByText("Hãy nhập pháp danh của bạn.")).toBeVisible();
    await page.getByLabel("Pháp danh").fill("Thiện An");
    await page.getByLabel("Đoàn nào?").selectOption({ label: "Thiếu Nam" });
    await page.screenshot({ path: `test-results/create-ban-${testInfo.project.name}.png` });
    await page.getByRole("button", { name: "Tiếp tục" }).click();

    // Step 5: confirm.
    await expect(page.getByRole("heading", { name: "Xem lại và tạo đơn vị" })).toBeVisible();
    await expect(page.getByText("Đoàn trưởng Thiếu Nam")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByLabel("Tôi đồng ý").check();
    await page.getByRole("button", { name: "Tạo đơn vị" }).click();

    await expect(page).toHaveURL(/\/don-vi\/[1-9][0-9]*\/$/);
    await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
    const n = await db.query(
      `select count(*)::int n from troop t join unit u on u.id = t.unit_id where u.name = $1`,
      [NAME],
    );
    expect(n.rows[0].n).toBe(7);
  } finally {
    await db.query(`delete from unit where name = $1`, [NAME]);
    await db.end();
  }
});
