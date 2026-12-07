import { expect, test } from "@playwright/test";
import pg from "pg";
import { OWNER } from "./env";
import { checkPhoneLayout } from "./layout";

// T7 through the browser: the leaders list, editing a name, Đã nghỉ and back, leaving, unit info.
test("leaders list, edit, Đã nghỉ, leave, unit info", async ({ browser }, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-lmgr-${p}@example.com`;
  const AN = `e2e-lan-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = crypto.randomUUID();
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Huynh trưởng ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  await db.query(
    `insert into leader (unit_id, email, full_name, dharma_name, is_admin) values ($1, $2, 'Lê Quản Lý', 'Diệu Lý', true), ($1, $3, 'Trần Văn An', null, false)`,
    [id, MGR, AN],
  );
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.getByRole("link", { name: "Huynh trưởng", exact: true }).click();
    await expect(page.getByText("Trần Văn An")).toBeVisible();
    await checkPhoneLayout(page);

    await page.getByRole("link", { name: /Trần Văn/ }).click();
    await expect(page.getByRole("heading", { name: "Trần Văn An" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Sửa tên" }).click();
    await checkPhoneLayout(page);
    await page.getByLabel("Họ và tên").fill("");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Hãy nhập họ và tên.")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByLabel("Họ và tên").fill("Trần Văn Bình");
    await page.getByRole("button", { name: "Lưu" }).click();
    // Back on the leader's page, with the new name.
    await expect(page.getByRole("heading", { name: "Trần Văn Bình" })).toBeVisible();
    await page.getByRole("link", { name: "Sửa tên" }).click();
    await page.getByRole("link", { name: "Hủy" }).click();
    await expect(page.getByRole("heading", { name: "Trần Văn Bình" })).toBeVisible();
    await page.getByRole("link", { name: "Xóa hẳn" }).click();
    await expect(page.getByRole("heading", { name: "Xóa hẳn Huynh trưởng?" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Hủy" }).click();

    // Positions: give Thủ quỹ, then remove it; a second manager lifts the single-manager reminder.
    const remove = (n: string) => page.getByRole("button", { name: `Gỡ ${n}` });
    await page.getByRole("link", { name: "Thêm chức vụ" }).click();
    await page.getByLabel("Thêm chức vụ").selectOption({ label: "Thủ quỹ" });
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(remove("Thủ quỹ")).toBeVisible(); // stays in the edit view
    await page.getByRole("link", { name: "Xong" }).click();
    await expect(page.getByText("Thủ quỹ")).toBeVisible();
    await checkPhoneLayout(page);
    await page.goto(`/don-vi/${id}/`);
    await expect(page.getByText("Đơn vị chỉ có một người quản lý")).toHaveCount(0);
    await page.getByRole("link", { name: "Huynh trưởng", exact: true }).click();
    await page.getByRole("link", { name: /Trần Văn/ }).click();
    await page.getByRole("link", { name: "Sửa chức vụ" }).click();
    await remove("Thủ quỹ").click();
    await page.getByRole("link", { name: "Xong" }).click();
    await page.getByRole("link", { name: "Cho nghỉ" }).click();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Cho nghỉ" }).click();
    await expect(page.getByText("Đã cho Trần Văn Bình nghỉ.")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Đã nghỉ" }).click();
    await expect(page.getByText("Trần Văn Bình")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("button", { name: "Đưa lại" }).click();
    await expect(page.getByText("Chưa có ai nghỉ.")).toBeVisible();
    await expect(page.getByText(/Đã đưa Trần Văn Bình lại sinh hoạt/)).toBeVisible();
    await checkPhoneLayout(page);

    await page.goto(`/don-vi/${id}/thong-tin`);
    await checkPhoneLayout(page);
    await page.getByLabel("Tên đơn vị").fill("GĐPT Tên Mới");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Đã lưu.")).toBeVisible();
    await expect(page.getByText("GĐPT Tên Mới", { exact: true })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Quay lại" }).click();

    // The last manager cannot leave.
    await page.getByRole("link", { name: "Rời đơn vị" }).click();
    await checkPhoneLayout(page);
    await expect(page.getByRole("heading", { name: "Chưa rời được" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Chọn người quản lý" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Rời đơn vị" })).toHaveCount(0);
    await checkPhoneLayout(page);

    // Delete the unit: warning, then type the name.
    await page.getByRole("link", { name: "Xóa đơn vị" }).click();
    await expect(page.getByRole("heading", { name: "Xóa đơn vị?" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Tiếp tục" }).click();
    await checkPhoneLayout(page);
    await page.getByLabel(/Gõ lại tên đơn vị/).fill("sai tên");
    await page.getByRole("button", { name: "Xóa đơn vị" }).click();
    await expect(page.getByText("Tên chưa khớp")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByLabel(/Gõ lại tên đơn vị/).fill("GĐPT Tên Mới");
    await page.getByRole("button", { name: "Xóa đơn vị" }).click();
    await expect(page.getByText("Đã xóa đơn vị.")).toBeVisible();
    await checkPhoneLayout(page);
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
