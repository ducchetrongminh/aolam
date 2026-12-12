import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 011 through the browser: tabs, add, quantity, delete, delete a Đoàn that has assets, and the
// layout of every new page at 360 and 1280 (the two projects). Fake data only.
test("Khí mãnh: add, change quantity, tabs, delete, delete a Đoàn with assets", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;
  const phone = p === "phone";
  const MGR = `e2e-km-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Khí mãnh ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  const oanh = (
    await db.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Oanh Vũ', 'dong', 'chung') returning id`,
      [id],
    )
  ).rows[0]?.id;
  await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
  const base = `/don-vi/${id}`;
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);

    // Home row, then the empty list.
    await page.goto(`${base}/`);
    await page.getByRole("link", { name: "Khí mãnh" }).click();
    await expect(page.getByText("Chưa có khí mãnh nào.")).toBeVisible();
    await checkPhoneLayout(page);

    // Add one for Cả đơn vị, with a wrong quantity first: the input stays.
    await page.getByRole("link", { name: "Thêm khí mãnh" }).first().click();
    await page.getByLabel("Tên").fill("Trống lớn");
    await page.getByLabel("Số lượng").fill("2,5");
    await page.getByLabel("Vị trí").fill("Kho sau chùa");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Số lượng phải là số nguyên")).toBeVisible();
    await expect(page.getByLabel("Vị trí")).toHaveValue("Kho sau chùa");
    await checkPhoneLayout(page);
    await page.getByLabel("Số lượng").fill("1");
    await page.getByLabel("Loại").selectOption({ label: "Nghi lễ" });
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByRole("heading", { name: "Khí mãnh" })).toBeVisible();

    // One for the Đoàn, from its tab.
    await page.getByRole("link", { name: /^Đoàn Oanh Vũ/ }).click();
    await page.getByRole("link", { name: "Thêm khí mãnh" }).click();
    await expect(page.getByLabel("Thuộc về")).toHaveValue(String(oanh));
    await page.getByLabel("Tên").fill("Lều 4 người");
    await page.getByLabel("Loại").selectOption({ label: "Trại và ngoài trời" });
    await page.getByLabel("Số lượng").fill("6");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByRole("link", { name: /^Đoàn Oanh Vũ \(1\)/ })).toBeVisible();

    // Cả đơn vị tab: change the quantity in place.
    await page.getByRole("link", { name: /^Cả đơn vị/ }).click();
    await expect(page.getByText("Nghi lễ").locator("visible=true").first()).toBeVisible();
    await checkPhoneLayout(page);
    if (phone) {
      await page.getByRole("button", { name: "Tăng Trống lớn" }).click();
      await expect(page.getByLabel("Số lượng Trống lớn")).toHaveValue("2");
    } else {
      await page.getByRole("textbox", { name: "Số lượng", exact: true }).fill("3");
      await page.getByRole("button", { name: "Lưu", exact: true }).click();
      await expect(page.getByText("Đã lưu 1 khí mãnh.")).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Số lượng", exact: true })).toHaveValue("3");
    }
    await expect(page.getByText("Lê Quản Lý").locator("visible=true").first()).toBeVisible();

    // Search.
    await page.getByLabel("Tìm theo tên").fill("TRONG");
    await page.getByRole("button", { name: "Tìm" }).click();
    if (phone)
      await expect(page.getByText("Trống lớn").locator("visible=true").first()).toBeVisible();
    else
      await expect(page.getByRole("textbox", { name: "Tên", exact: true })).toHaveValue(
        "Trống lớn",
      );
    await page.getByLabel("Tìm theo tên").fill("zzz");
    await page.getByRole("button", { name: "Tìm" }).click();
    await expect(page.getByText("Không có khí mãnh khớp")).toBeVisible();

    // Delete one asset after the confirmation page.
    await page.goto(`${base}/khi-manh`);
    if (phone) {
      await page.getByRole("link", { name: "Sửa" }).first().click();
      await checkPhoneLayout(page);
      await page.getByRole("link", { name: "Xóa khí mãnh" }).click();
    } else {
      await page.getByRole("link", { name: "Xóa" }).first().click();
    }
    await expect(page.getByText("Xóa hẳn, không hoàn lại được")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Xóa", exact: true }).click();
    await expect(page.getByText("Chưa có khí mãnh nào ở đây.")).toBeVisible();

    // Delete the Đoàn: its asset moves to Cả đơn vị.
    await page.goto(`${base}/doan/${oanh}/xoa`);
    await expect(page.getByLabel("Chuyển 1 khí mãnh sang")).toHaveValue("");
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Xóa Đoàn" }).click();
    await page.goto(`${base}/khi-manh`);
    if (phone)
      await expect(page.getByText("Lều 4 người").locator("visible=true").first()).toBeVisible();
    else
      await expect(page.getByRole("textbox", { name: "Tên", exact: true })).toHaveValue(
        "Lều 4 người",
      );
  } finally {
    await db.query(`delete from asset where unit_id = $1`, [id]);
    await db.end();
  }
});
