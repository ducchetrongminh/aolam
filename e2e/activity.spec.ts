import { expect, type Page, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 012 through the browser: create a hoạt động, record attendance of a 150-person unit on a
// phone (44px rows, live count, Đoàn and Đội boxes with a partial state, search, Đoàn filter,
// a network error that keeps the choices), the detail page, the profile section and the layout.
// Set SHOTS=<dir> to save a screenshot of every step (fake data only; never committed).
test("hoạt động: create, attend 150 people, errors, detail, profile", async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const p = testInfo.project.name;
  const MGR = `e2e-hd-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Chánh Pháp ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  await seedLeaders(db, id, [{ email: MGR, name: "Nguyễn Văn An", admin: true }]);
  const troops: number[] = [];
  for (const [name, branch, gender] of [
    ["Oanh Vũ Nam", "dong", "nam"],
    ["Thiếu Nữ", "thieu", "nu"],
  ] as const)
    troops.push(
      Number(
        (
          await db.query(
            `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
            [id, name, branch, gender],
          )
        ).rows[0]?.id,
      ),
    );
  const squads: number[] = [];
  for (const [i, name] of ["Sen", "Cúc"].entries())
    squads.push(
      Number(
        (
          await db.query(
            `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, $3, 'dan') returning id`,
            [id, troops[0], name],
          )
        ).rows[0]?.id,
      ) +
        0 * i,
    );
  // 150 Đoàn sinh: 75 per Đoàn; the first Đoàn has two Đàn of 25 and 25 with none.
  for (const [i, t] of troops.entries())
    for (let n = 1; n <= 75; n++)
      await db.query(
        `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id, squad_id)
         values ($1, 'doan_sinh', $2, '2014-01-01', $3, $4, $5)`,
        [
          id,
          `Em ${i}${String(n).padStart(2, "0")}`,
          i === 0 ? "nam" : "nu",
          t,
          i === 0 && n <= 50 ? squads[n <= 25 ? 0 : 1] : null,
        ],
      );
  const shot = async (page: Page, name: string) => {
    await checkPhoneLayout(page);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/${p}-hd-${name}.png`, fullPage: true });
  };
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.goto(`/don-vi/${id}/`);
    await page.getByRole("link", { name: "Hoạt động", exact: true }).click();
    await expect(page.getByText("Chưa có hoạt động nào")).toBeVisible();
    await shot(page, "0-empty");

    await page.getByRole("link", { name: "Thêm hoạt động" }).first().click();
    await page.getByLabel("Ngày bắt đầu").fill("13/07/2026");
    await page.getByLabel("Ngày kết thúc").fill("10/07/2026");
    await page.getByRole("button", { name: "Lưu hoạt động" }).click();
    await expect(page.getByText("Nhập tên hoạt động.")).toBeVisible();
    await expect(page.getByText("Ngày kết thúc không được trước ngày bắt đầu.")).toBeVisible();
    await expect(page.getByLabel("Ngày bắt đầu")).toHaveValue("13/07/2026");
    await shot(page, "1-form-errors");
    await page.getByLabel(/Tên hoạt động/).fill("Trại hè Lộc Uyển");
    await page.getByLabel("Loại").selectOption({ label: "Trại" });
    await page.getByLabel("Ngày kết thúc").fill("15/07/2026");
    await page.getByRole("button", { name: "Lưu hoạt động" }).click();
    await expect(page.getByRole("heading", { name: "Trại hè Lộc Uyển" })).toBeVisible();
    await expect(page.getByText("Chưa điểm danh")).toBeVisible();
    await shot(page, "2-detail-new");

    await page.getByRole("link", { name: "Điểm danh", exact: true }).click();
    await expect(page.getByText("Tham dự 0 người")).toBeVisible();
    await shot(page, "3-attendance");
    // A row is at least 44px tall (checkpoint of the layout check, here on a person row).
    const row = page.locator("label", { hasText: "Em 001" });
    expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await row.click();
    await expect(page.getByText("Tham dự 1 người (Đoàn sinh 1, Huynh trưởng 0)")).toBeVisible();
    // A Đàn box ticks its 25 people; unticking one leaves it partial.
    await page.getByLabel("Chọn cả Đàn Sen").check();
    await expect(page.getByText("Tham dự 25 người (Đoàn sinh 25, Huynh trưởng 0)")).toBeVisible();
    await page.locator("label", { hasText: "Em 002" }).click();
    expect(
      await page.getByLabel("Chọn cả Đàn Sen").evaluate((e: HTMLInputElement) => e.indeterminate),
    ).toBe(true);
    await expect(page.getByText("Tham dự 24 người")).toBeVisible();
    // The Đoàn box ticks everyone of the Đoàn (50 + 25 unsorted = 75).
    await page.getByLabel("Chọn cả Oanh Vũ Nam").check();
    await expect(page.getByText("Tham dự 75 người")).toBeVisible();
    await shot(page, "4-attendance-troop");
    // Search and Đoàn filter hide people but the count still holds them.
    await page.getByLabel("Tìm theo tên").fill("em 1");
    await expect(page.locator("label", { hasText: "Em 001" })).toBeHidden();
    await expect(page.locator("label", { hasText: "Em 101" })).toBeVisible();
    await expect(page.getByText("Tham dự 75 người")).toBeVisible();
    await page.getByLabel("Tìm theo tên").fill("");
    await page.getByLabel("Đoàn", { exact: true }).selectOption({ label: "Thiếu Nữ" });
    await expect(page.locator("label", { hasText: "Em 001" })).toBeHidden();
    await expect(page.getByText("Tham dự 75 người")).toBeVisible();
    await page.getByLabel("Chọn cả Thiếu Nữ").check();
    await expect(page.getByText("Tham dự 150 người")).toBeVisible();
    await page.getByLabel("Đoàn", { exact: true }).selectOption({ label: "Mọi Đoàn" });
    await page.getByLabel("Khách, người ngoài đơn vị").fill("4");

    // A network error keeps every choice and says so; saving again works.
    await page.route("**/diem-danh", (r) => r.abort());
    await page.getByRole("button", { name: "Lưu điểm danh" }).click();
    await expect(page.getByText("Kiểm tra mạng rồi bấm Lưu lại")).toBeVisible();
    await expect(page.getByText("Tham dự 150 người")).toBeVisible();
    await expect(page.getByLabel("Khách, người ngoài đơn vị")).toHaveValue("4");
    await shot(page, "5-network-error");
    await page.unroute("**/diem-danh");
    await page.getByRole("button", { name: "Lưu điểm danh" }).click();
    await expect(
      page.getByText("Tham dự 150 người (Đoàn sinh 150, Huynh trưởng 0), khách 4"),
    ).toBeVisible();
    await shot(page, "6-detail-recorded");

    // The list, the delete confirm and a person's profile.
    await page.getByRole("link", { name: "‹ Hoạt động" }).click();
    await expect(page.getByText("Tham dự 150")).toBeVisible();
    await shot(page, "7-list");
    await page.getByRole("link", { name: /Trại hè Lộc Uyển/ }).click();
    await page.getByRole("link", { name: "Xóa hoạt động" }).click();
    await expect(page.getByText("danh sách 150 người tham dự sẽ bị xóa")).toBeVisible();
    await shot(page, "8-delete");
    await page.goto(`/don-vi/${id}/doan-sinh`);
    await page
      .getByRole("link", { name: /Em 001/ })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: "Hoạt động đã tham dự" })).toBeVisible();
    await expect(page.getByText("Trại hè Lộc Uyển")).toBeVisible();
    await shot(page, "9-profile");
  } finally {
    await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [id]);
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
