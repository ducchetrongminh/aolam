import { copyFileSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 009 T3–T5, T8, T9 through the browser, as a first-time user: số danh bộ settings, a Đoàn sinh's
// lý lịch and tu học, a Huynh trưởng's, "Xuất hồ sơ". SHOTS=<folder> saves one screenshot per
// screen (fake data only; never committed).
const SHOTS = process.env.SHOTS;

test("hồ sơ: số danh bộ, lý lịch, tu học, xuất hồ sơ", async ({ browser }, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-rec-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Hồ sơ ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  const troop = (
    await db.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Thiện Minh', 'thieu', 'nam') returning id`,
      [id],
    )
  ).rows[0].id as string;
  await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
  const kid = (
    await db.query(
      `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id, vow_on, current_level)
       values ($1, 'doan_sinh', 'Nguyễn Văn An', '2012-05-01', 'nam', $2, '2022-08-15', 'huong_thien') returning id`,
      [id, troop],
    )
  ).rows[0].id as string;
  const leader = (
    await db.query(`select id from member where unit_id = $1 and kind = 'huynh_truong'`, [id])
  ).rows[0].id as string;
  await db.end();

  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  const shot = async (name: string) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${p}-${name}.png`, fullPage: true });
  };
  await page.goto(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(MGR)}`);

  // Số danh bộ: format, preview, fill the empty ones.
  await page.goto(`/don-vi/${id}/thong-tin`);
  await page.getByLabel("Tiền tố").fill("ĐS-");
  await page.getByRole("button", { name: "Cập nhật định dạng" }).click();
  await expect(page.getByText("ĐS-001 · ĐS-002 · ĐS-003")).toBeVisible();
  await shot("1-so-danh-bo");
  await checkPhoneLayout(page);
  await page.getByRole("link", { name: "Điền số danh bộ cho người chưa có" }).click();
  await expect(page.getByRole("button", { name: "Điền số cho 1 người" })).toBeVisible();
  await shot("1b-dien-so");
  await page.getByRole("button", { name: "Điền số cho 1 người" }).click();

  // Đoàn sinh: detail shows the number; the form has the new fields; tu học has decision numbers.
  await page.goto(`/don-vi/${id}/doan-sinh/${kid}`);
  await expect(page.getByText("ĐS-001")).toBeVisible();
  await page.goto(`/don-vi/${id}/doan-sinh/${kid}/sua`);
  await page.getByLabel("Nơi sinh").fill("Huế");
  await page.getByLabel("Tên cha").fill("Nguyễn Văn Bảo");
  await page.getByLabel("Tên mẹ").fill("Lê Thị Hoa");
  await shot("2-doan-sinh-form");
  await checkPhoneLayout(page);
  await page.getByRole("button", { name: "Lưu" }).click();
  await page.goto(`/don-vi/${id}/doan-sinh/${kid}/tu-hoc`);
  await page.getByLabel("Ngày lên bậc").first().fill("12/09/2024");
  await page.getByLabel("Số quyết định").first().fill("12/QĐ-2024");
  await shot("2b-doan-sinh-tu-hoc");
  await checkPhoneLayout(page);
  await page.getByRole("button", { name: "Lưu" }).click();
  await page.goto(`/don-vi/${id}/doan-sinh/${kid}`);
  await expect(page.getByText("QĐ số 12/QĐ-2024")).toBeVisible();
  await shot("2c-doan-sinh-chi-tiet");
  await checkPhoneLayout(page);

  // Xuất hồ sơ: warning, then a .docx.
  await page.getByRole("link", { name: "Xuất hồ sơ" }).click();
  await expect(page.getByText("Tệp chứa dữ liệu cá nhân")).toBeVisible();
  await shot("5-xuat-ho-so");
  await checkPhoneLayout(page);
  const pdfDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Tải tệp PDF" }).click();
  const pdf = await pdfDownload;
  expect(pdf.suggestedFilename()).toMatch(/^Nguyen-Van-An-\d{4}-\d{2}-\d{2}\.pdf$/);
  const pdfPath = await pdf.path();
  expect(pdfPath && readFileSync(pdfPath).subarray(0, 5).toString()).toBe("%PDF-");
  if (SHOTS && pdfPath) copyFileSync(pdfPath, `${SHOTS}/${p}-doan-sinh.pdf`);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Tải tệp Word" }).click();
  const docx = await download;
  expect(docx.suggestedFilename()).toMatch(/^Nguyen-Van-An-\d{4}-\d{2}-\d{2}\.docx$/);
  const docxPath = await docx.path();
  expect(docxPath && readFileSync(docxPath).subarray(0, 2).toString()).toBe("PK");

  // Huynh trưởng: lý lịch and tu học.
  await page.goto(`/don-vi/${id}/huynh-truong/${leader}/ly-lich`);
  await page.getByLabel("Ngày sinh").fill("03/02/1990");
  await page.getByLabel("Nơi sinh").fill("Huế");
  await shot("3-huynh-truong-ly-lich");
  await checkPhoneLayout(page);
  await page.getByRole("button", { name: "Lưu" }).click();
  await page.goto(`/don-vi/${id}/huynh-truong/${leader}/tu-hoc`);
  await page.getByLabel("Ngày lên bậc").first().fill("20/05/2013");
  await page.getByLabel("Số quyết định").first().fill("03/QĐ-BHD");
  await shot("3b-huynh-truong-tu-hoc");
  await checkPhoneLayout(page);
  await page.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByText("QĐ số 03/QĐ-BHD")).toBeVisible();
  await expect(page.getByText("Huế")).toBeVisible();
  await shot("3c-huynh-truong-chi-tiet");
  await checkPhoneLayout(page);

  // Huynh trưởng's own record as PDF.
  await page.getByRole("link", { name: "Xuất hồ sơ" }).click();
  await shot("6-xuat-ho-so-huynh-truong");
  await checkPhoneLayout(page);
  const leaderPdf = page.waitForEvent("download");
  await page.getByRole("link", { name: "Tải tệp PDF" }).click();
  const lp = await leaderPdf;
  expect(lp.suggestedFilename()).toMatch(/^Le-Quan-Ly-\d{4}-\d{2}-\d{2}\.pdf$/);
  const lpPath = await lp.path();
  if (SHOTS && lpPath) copyFileSync(lpPath, `${SHOTS}/${p}-huynh-truong.pdf`);
});
