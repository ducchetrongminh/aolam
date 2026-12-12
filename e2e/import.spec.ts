import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout, openManage } from "./layout";

// Spec 003 T3 and T4 through the browser, as a first-time manager would: home → start page → template →
// a refused file → preview → cancel → confirm and result; a file with nothing to add; a unit without Đoàn. Set SHOTS to
// a folder to also save one screenshot per screen (fake data only; never committed).
const SHOTS = process.env.SHOTS;
const fixture = (name: string) => new URL(`../test/fixtures/${name}`, import.meta.url).pathname;

test("Nhập Đoàn sinh từ file: start, template, refused file, preview, cancel", async ({
  browser,
}, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-import-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const unit = async (name: string) => {
    const id = await newUnitId(db);
    await db.query(
      `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
       values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
      [id, name, crypto.randomUUID().replaceAll("-", ""), MGR],
    );
    await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
    return id;
  };
  const A = await unit(`GĐPT Diệu Pháp ${p}`);
  const empty = await unit(`GĐPT Chưa Có Đoàn ${p}`);
  const troop = async (name: string, branch: string, gender: string) =>
    (
      await db.query(
        `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
        [A, name, branch, gender],
      )
    ).rows[0].id as string;
  await troop("Oanh Vũ Nam", "dong", "nam");
  const ovNu = await troop("Oanh Vũ Nữ", "dong", "nu");
  const thNam = await troop("Thiếu Nam", "thieu", "nam");
  await troop("Thiếu Nữ", "thieu", "nu");
  await troop("Thanh Chung", "thanh", "chung");
  await db.query(
    `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, 'Đàn Hoa', 'dan'), ($1, $3, 'Đội Bạch Hổ', 'doi')`,
    [A, ovNu, thNam],
  );
  await db.query(
    `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id, current_level)
     values ($1, 'doan_sinh', 'Nguyễn Văn Đức', '2012-08-15', 'nam', $2, 'huong_thien')`,
    [A, thNam],
  );
  try {
    const ctx = await browser.newContext({
      ...testInfo.project.use,
      ...(SHOTS ? { deviceScaleFactor: 2 } : {}),
    });
    const page = await ctx.newPage();
    const shot = async (name: string) => {
      await checkPhoneLayout(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${p}-${name}.png`, fullPage: true });
    };
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.goto(`/don-vi/${A}/`);
    await shot("1-home");
    await openManage(page);
    await page.getByRole("link", { name: "Nhập Đoàn sinh từ file" }).click();
    await expect(page.getByRole("heading", { name: "Nhập Đoàn sinh từ file" })).toBeVisible();
    await shot("2a-start");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Tải file mẫu" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("mau-nhap-doan-sinh.xlsx");

    const file = page.locator('input[type="file"]');
    await file.setInputFiles(fixture("windows-1258.csv"));
    await expect(page.getByText("windows-1258.csv")).toBeVisible(); // the chosen file's name
    await page.getByRole("button", { name: "Xem trước" }).click();
    await expect(page.getByRole("alert")).toContainText("không phải dạng UTF-8");
    await shot("2b-start-file-error");

    await page.locator('input[type="file"]').setInputFiles({
      name: "thieu-cot.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Họ và tên,Giới tính\nAn,Nam\n"),
    });
    await page.getByRole("button", { name: "Xem trước" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "File thiếu cột bắt buộc: Ngày sinh, Đoàn.",
    );
    await shot("2c-start-column-error");

    await page.locator('input[type="file"]').setInputFiles(fixture("edge-cases.xlsx"));
    await page.getByRole("button", { name: "Xem trước" }).click();
    await expect(page.getByRole("heading", { name: "Xem trước" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sẽ tạo Đội/Chúng/Đàn" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Thêm \d+ Đoàn sinh/ })).toBeVisible();
    await shot("3a-preview");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${p}-3a-preview-screen.png` });

    await page.getByRole("link", { name: "Hủy" }).click();
    await expect(page.getByRole("status")).toHaveText("Đã hủy, không có gì được thêm.");
    await shot("2d-start-cancelled");

    await page.locator('input[type="file"]').setInputFiles({
      name: "da-co.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Họ và tên,Ngày sinh,Giới tính,Đoàn\nNguyễn Văn Đức,15/08/2012,Nam,Thiếu Nam\nLê Thị Mai,,Nữ,Thiếu Nữ\n",
      ),
    });
    await page.getByRole("button", { name: "Xem trước" }).click();
    await expect(page.getByText("Không có Đoàn sinh nào để thêm.")).toBeVisible();
    await shot("3b-preview-nothing-to-add");

    // Confirm: upload again, add everyone "Sẽ thêm", see the result and the list.
    await page.goto(`/don-vi/${A}/nhap-doan-sinh`);
    await page.locator('input[type="file"]').setInputFiles(fixture("edge-cases.xlsx"));
    await page.getByRole("button", { name: "Xem trước" }).click();
    const addBtn = page.getByRole("button", { name: /Thêm \d+ Đoàn sinh/ });
    const added = Number(/Thêm (\d+)/.exec((await addBtn.textContent()) ?? "")?.[1]);
    await addBtn.click();
    await expect(page.getByText(`Đã thêm ${added} Đoàn sinh`)).toBeVisible();
    await shot("4-result");
    await page.getByRole("link", { name: "Xem danh sách Đoàn sinh" }).click();
    await expect(page.getByText("Trần Văn An").first()).toBeVisible();
    const count = await db.query(
      `select count(*)::int as n from member where unit_id = $1 and kind = 'doan_sinh'`,
      [A],
    );
    expect(count.rows[0].n).toBe(1 + added);

    await page.goto(`/don-vi/${empty}/nhap-doan-sinh`);
    await expect(page.getByText("Đơn vị chưa có Đoàn nào.")).toBeVisible();
    await shot("2e-start-no-troop");

    expect(
      readFileSync(await download.path())
        .subarray(0, 2)
        .toString(),
    ).toBe("PK");
  } finally {
    await db.query(`delete from member where unit_id in ($1, $2) and kind = 'doan_sinh'`, [
      A,
      empty,
    ]);
    await db.query(`delete from unit where id in ($1, $2)`, [A, empty]);
    await db.end();
  }
});
