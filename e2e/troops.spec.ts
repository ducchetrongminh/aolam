import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout, openManage } from "./layout";

// Spec 001 T1 through the browser: Đoàn list, create, rename, gender change, groups.
// Set SHOTS=<dir> to save a screenshot of every step (fake data only; never committed).
test("Đoàn and Đội/Chúng/Đàn screens", async ({ browser }, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-doan-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Chánh Hạnh ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
  const shot = async (page: import("@playwright/test").Page, name: string) => {
    await checkPhoneLayout(page);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/${p}-${name}.png`, fullPage: true });
  };
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await openManage(page);
    await page.getByRole("link", { name: "Đoàn / Đội / Chúng / Đàn" }).click();
    await expect(page.getByText("Đơn vị chưa có Đoàn nào.")).toBeVisible();
    await shot(page, "1-list-empty");

    await page.getByRole("link", { name: "Thêm Đoàn" }).click();
    await page.getByRole("button", { name: "Thêm Đoàn" }).click();
    await expect(page.getByText("Hãy nhập tên Đoàn.")).toBeVisible();
    await shot(page, "2-create-errors");
    await page.getByLabel("Tên Đoàn").fill("Đoàn Thiện Minh");
    await page.getByLabel("Ngành").selectOption("thieu");
    await page.getByLabel("Giới tính").selectOption("nam");
    await page.getByRole("button", { name: "Thêm Đoàn" }).click();

    await expect(page.getByRole("heading", { name: "Đoàn Thiện Minh" })).toBeVisible();
    await expect(page.getByText("Đoàn chưa có Đội nào.")).toBeVisible();
    await shot(page, "3-troop-empty");

    await page.getByRole("link", { name: "Thêm Đội" }).click();
    await page.getByLabel("Tên", { exact: true }).fill("Đội Sư Tử");
    await shot(page, "4-add-group");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(page.getByText("Đội Sư Tử")).toBeVisible();
    await shot(page, "5-troop-with-group");

    await page.getByRole("link", { name: /Đội Sư Tử/ }).click();
    await page.getByLabel("Tên", { exact: true }).fill("Đội Hổ");
    await shot(page, "6-rename-group");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Đội Hổ")).toBeVisible();

    await page.getByRole("link", { name: "Sửa Đoàn" }).click();
    await page.getByLabel("Giới tính").selectOption("chung");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByRole("heading", { name: "Đổi giới tính của Đoàn?" })).toBeVisible();
    await shot(page, "7-gender-confirm");
    await page.getByRole("button", { name: "Đổi giới tính" }).click();
    await expect(page.getByRole("heading", { name: "Đội/Chúng", exact: true })).toBeVisible();
    await shot(page, "8-troop-after-gender");

    await page.getByRole("link", { name: "Xóa Đoàn" }).click();
    await shot(page, "9-delete-confirm");
    await page.getByRole("button", { name: "Xóa Đoàn" }).click();
    await expect(page.getByText("Đơn vị chưa có Đoàn nào.")).toBeVisible();
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
