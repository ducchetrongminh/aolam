import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 001 T3–T8 through the browser, as a first-time user would: list, detail, add, edit. Set
// SHOTS to a folder to also save one screenshot per screen (fake data only; never committed).
const SHOTS = process.env.SHOTS;

test("Đoàn sinh: list, detail, add, edit, tu học, transfer, status, delete", async ({
  browser,
}, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-ds-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Đoàn sinh ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  const troop = async (name: string, branch: string, gender: string) =>
    (
      await db.query(
        `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
        [id, name, branch, gender],
      )
    ).rows[0].id as string;
  const t1 = await troop("Đoàn Thiện Minh", "thieu", "nam");
  const t2 = await troop("Đoàn Oanh Vũ", "dong", "chung");
  const s1 = (
    await db.query(
      `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, 'Sen Hồng', 'doi') returning id`,
      [id, t1],
    )
  ).rows[0].id as string;
  await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
  const kid = async (name: string, troopId: string, o: Record<string, unknown> = {}) =>
    (
      await db.query(
        `insert into member (unit_id, kind, full_name, dharma_name, birth_date, gender, troop_id, squad_id, squad_role,
           joined_on, current_level, guardian_name, guardian_phone)
         values ($1, 'doan_sinh', $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Phụ huynh Thử', '0901 234 567') returning id`,
        [
          id,
          name,
          o.dharma ?? null,
          o.birth ?? "2012-05-01",
          o.gender ?? "nam",
          troopId,
          o.squad ?? null,
          o.role ?? null,
          o.joined ?? null,
          o.level ?? "huong_thien",
        ],
      )
    ).rows[0].id as string;
  await kid("Nguyễn Văn An", t1, {
    dharma: "Thiện Minh",
    squad: s1,
    role: "leader",
    level: "so_thien",
  });
  await kid("Trần Đức Minh Hoàng Gia Bảo Khánh Nguyên Phúc Thịnh Vượng", t1, {
    dharma: "Diệu Hạnh Nguyện Tâm An Lạc Thanh Tịnh",
    squad: s1,
    joined: "2020-01-01",
  });
  await kid("Lê Thị Bình", t1, { gender: "nu" });
  await kid("Bé Oanh Vũ", t2, { birth: "2018-03-03", level: "mo_mat" });
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    const shot = async (name: string) => {
      await checkPhoneLayout(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${p}-${name}.png`, fullPage: true });
    };
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await shot("1-home");
    await page.getByRole("link", { name: /^Đoàn sinh/ }).click();
    await expect(page.getByText("Sen Hồng · 2")).toBeVisible();
    await expect(page.getByText("Đủ 3 tháng, chưa phát nguyện")).toBeVisible();
    await shot("2-list");
    if (p === "desktop") {
      await page.getByRole("link", { name: "Xem dạng bảng" }).click();
      await expect(page.locator("table")).toBeVisible();
      await shot("2b-table");
      // The panels close on a click outside and on Escape.
      await page.getByLabel("Lọc", { exact: true }).click();
      await expect(page.locator("select[name=bac]")).toBeVisible();
      await page.getByRole("heading", { name: "Đoàn sinh" }).click();
      await expect(page.locator("select[name=bac]")).toBeHidden();
      await page.getByLabel("Lọc", { exact: true }).click();
      await page.keyboard.press("Escape");
      await expect(page.locator("select[name=bac]")).toBeHidden();
      await page.getByLabel("Chọn cột").click();
      await page.getByLabel("Ngày gia nhập").check();
      await shot("2c-table-columns");
      await page.getByRole("button", { name: "Áp dụng" }).click();
      await expect(page.getByRole("columnheader", { name: "Ngày gia nhập" })).toBeVisible();
      await page.getByRole("link", { name: /^Tuổi/ }).click();
      await shot("2d-table-sorted");
      await page.getByRole("link", { name: "Xem dạng danh sách" }).click();
    } else {
      // A phone has no table: the toggle is not offered, and a remembered table choice shows the list.
      await expect(page.getByRole("link", { name: "Xem dạng bảng" })).toBeHidden();
    }
    await page.getByLabel("Tìm theo tên, pháp danh, số danh bộ hoặc điện thoại").fill("duc");
    await page.getByRole("button", { name: "Tìm" }).click();
    await expect(page.getByText("Nguyễn Văn An")).toHaveCount(0);
    await shot("3-search");
    await page.getByLabel("Tìm theo tên, pháp danh, số danh bộ hoặc điện thoại").fill("zzz");
    await page.getByRole("button", { name: "Tìm" }).click();
    await shot("4-search-empty");
    await page.getByRole("link", { name: "Thêm", exact: true }).click();
    await expect(page.getByText("Thêm vào Đoàn nào?")).toBeVisible();
    await shot("5-add-pick");
    await page.getByRole("link", { name: /Đoàn Thiện Minh/ }).click();
    await shot("6-add-form");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(page.getByText("Hãy nhập họ và tên")).toBeVisible();
    await shot("7-add-errors");
    await page.getByLabel("Họ và tên").fill("Phạm Văn Mới");
    // The calendar fills the field as dd/mm/yyyy (the popup itself cannot be driven here).
    await expect(page.getByRole("button", { name: "Chọn ngày từ lịch" }).first()).toBeVisible();
    await page
      .locator("[data-native]")
      .first()
      .evaluate((el: HTMLInputElement) => {
        el.value = "2000-01-31";
        el.dispatchEvent(new Event("change"));
      });
    await expect(page.getByLabel("Ngày sinh")).toHaveValue("31/01/2000");
    await page.getByLabel("Ngày sinh").fill("01/01/2000");
    await page.getByLabel("Nam", { exact: true }).check();
    await page.getByLabel("Số điện thoại phụ huynh").fill("0912 345 678");
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    await expect(page.getByText("ngoài độ tuổi của ngành")).toBeVisible();
    await shot("8-detail-warning");
    await page.getByRole("link", { name: "Sửa hồ sơ" }).click();
    await shot("9-edit");
    await page.getByLabel("Ngày sinh").fill("01/01/2012");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("ngoài độ tuổi")).toHaveCount(0);
    await shot("10-detail");
    // T6: quá trình tu học, then the proposal for the bậc đang học.
    await page.getByRole("link", { name: "Sửa", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Quá trình tu học" })).toBeVisible();
    await shot("11-tu-hoc");
    await page.locator("#huong_thien_exam").fill("01/01/2099");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Chưa lưu được")).toBeVisible();
    await shot("12-tu-hoc-errors");
    await page.locator("#huong_thien_on").fill("15/08/2022");
    await page.locator("#huong_thien_exam").fill("01/06/2023");
    await page.locator("#anoma_ni_lien_on").fill("10/07/2023");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Đổi bậc đang học thành Sơ Thiện?")).toBeVisible();
    await shot("13-propose-level");
    await page.getByRole("button", { name: "Đổi thành Sơ Thiện" }).click();
    await expect(page.getByText("trúng cách 01/06/2023")).toBeVisible();
    // T8: chuyển Đoàn (a boy: only Nam or Chung Đoàn are offered).
    await page.getByRole("link", { name: "Chuyển Đoàn" }).click();
    await shot("14-transfer-pick");
    await page.getByRole("link", { name: /Đoàn Oanh Vũ/ }).click();
    await expect(page.getByText("ngoài độ tuổi của ngành")).toBeVisible();
    await shot("15-transfer-form");
    await page.getByRole("button", { name: "Chuyển Đoàn" }).click();
    await expect(page.getByText("Đoàn Oanh Vũ · Nam Oanh Vũ")).toBeVisible();
    // T7: status, then delete for good.
    await page.getByRole("button", { name: "Đánh dấu đã nghỉ" }).click();
    await expect(page.getByRole("button", { name: "Đưa lại sinh hoạt" })).toBeVisible();
    await shot("16-detail-resting");
    await page.getByRole("link", { name: "Xóa hẳn" }).click();
    await shot("17-delete");
    await page.getByRole("button", { name: "Xóa hẳn" }).click();
    await expect(page.getByRole("heading", { name: "Đã nghỉ / chuyển đi" })).toBeVisible();
  } finally {
    await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [id]);
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
