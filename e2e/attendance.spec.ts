import { expect, type Page, test } from "@playwright/test";
import pg from "pg";
import { todayVN } from "../src/member-rules";
import { defaultWeek } from "../src/week";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 007 part 1 through the browser: meeting day, sĩ số gia đình of 8 Đoàn, history.
// Set SHOTS=<dir> to save a screenshot of every step (fake data only; never committed).
const TROOPS = [
  ["Oanh Vũ Nam", "dong", "nam"],
  ["Oanh Vũ Nữ", "dong", "nu"],
  ["Thiếu Nam", "thieu", "nam"],
  ["Thiếu Nữ", "thieu", "nu"],
  ["Thanh Nam", "thanh", "nam"],
  ["Thanh Nữ", "thanh", "nu"],
  ["Nam Phật tử", "thanh", "nam"],
  ["Nữ Phật tử", "thanh", "nu"],
] as const;

test("sĩ số gia đình: 8 Đoàn on one page, errors, save, history, meeting day", async ({
  browser,
}, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-siso-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Chánh Pháp ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  await seedLeaders(db, id, [{ email: MGR, name: "Nguyễn Văn An", admin: true }]);
  const troopIds: number[] = [];
  for (const [name, branch, gender] of TROOPS)
    troopIds.push(
      Number(
        (
          await db.query(
            `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
            [id, name, branch, gender],
          )
        ).rows[0]?.id,
      ),
    );
  // 12 Đoàn sinh per Đoàn (Sĩ số is prefilled with them) and one Thường vụ.
  for (const [i, t] of troopIds.entries())
    for (let n = 1; n <= 12; n++)
      await db.query(
        `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id)
         values ($1, 'doan_sinh', $2, '2014-01-01', $3, $4)`,
        [id, `Đoàn Sinh ${i}-${n}`, TROOPS[i]?.[2], t],
      );
  await db.query(
    `insert into "position" (unit_id, member_id, kind)
     select $1, member_id, 'secretary' from account where unit_id = $1`,
    [id],
  );
  const shot = async (page: Page, name: string) => {
    await checkPhoneLayout(page);
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/${p}-siso-${name}.png`, fullPage: true });
  };
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.goto(`/don-vi/${id}/`);
    await shot(page, "0-home");
    await page.getByRole("link", { name: "Sĩ số", exact: true }).click();
    await expect(page.getByText("Tuần này chưa ghi sĩ số.")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /^Sĩ số Chủ nhật \d{2}\/\d{2}\/\d{4}$/ }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Tuần sau ›" })).toHaveCount(0);
    await shot(page, "1-week-empty");

    await page.getByRole("link", { name: "Ghi sĩ số" }).click();
    // Every Đoàn on one page; numbers open the numeric keyboard.
    for (const [name] of TROOPS) await expect(page.getByRole("heading", { name })).toBeVisible();
    const fields = page.locator('input[name^="cu_"], input[name^="moi_"], input[name^="ht_"]');
    await expect(fields).toHaveCount(24);
    for (const f of await fields.all()) await expect(f).toHaveAttribute("inputmode", "numeric");
    await shot(page, "2-entry-empty");

    const group = (name: string) => page.getByRole("group", { name });
    await group("Oanh Vũ Nam").getByLabel("Đoàn sinh cũ").fill("-1");
    await group("Oanh Vũ Nam").getByLabel("Huynh trưởng").fill("2,5");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Chưa lưu. Sửa ô báo đỏ ở Đoàn Oanh Vũ Nam.")).toBeVisible();
    await expect(group("Oanh Vũ Nam").getByLabel("Huynh trưởng")).toHaveValue("2,5");
    await shot(page, "3-entry-errors");

    for (const [i, [name]] of TROOPS.entries()) {
      if (name === "Thanh Nữ") {
        for (const l of ["Đoàn sinh cũ", "Huynh trưởng"]) await group(name).getByLabel(l).fill("");
        continue; // left empty: Chưa ghi
      }
      await group(name)
        .getByLabel("Đoàn sinh cũ")
        .fill(String(10 + i));
      await group(name)
        .getByLabel("Đoàn sinh mới")
        .fill(i === 0 ? "1" : "0");
      await group(name).getByLabel("Huynh trưởng").fill("2");
    }
    // Sĩ số is a quiet line; opening it shows the field.
    await group("Thiếu Nam").getByText("Sĩ số Đoàn sinh: 12").click();
    await page.getByLabel("Sĩ số Đoàn sinh Thiếu Nam").fill("18");
    await page.getByLabel("Có mặt").fill("1");
    await shot(page, "4-entry-filled");
    await page.getByRole("button", { name: "Lưu" }).click();

    await expect(page.getByText("Đã lưu.")).toBeVisible();
    // Đoàn sinh 10+11+12+13+14+16+17 + 1 mới = 94 of 6 × 12 + 18, Huynh trưởng 7 × 2, Ban Thường vụ 1.
    await expect(page.locator("[data-total]")).toHaveText("109");
    await expect(
      page.getByText("Đoàn sinh 94/90 · Huynh trưởng 14 · Ban Thường vụ 1/1"),
    ).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Thanh Nữ" })).toContainText(
      "Chưa ghi",
    );
    await expect(page.getByText(/^Lưu lần cuối: Nguyễn Văn An, \d{2}:\d{2} /)).toBeVisible();
    await shot(page, "5-week-saved");

    await page.getByRole("link", { name: "‹ Tuần trước" }).click();
    await expect(page.getByText("Tuần này chưa ghi sĩ số.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Tuần sau ›" })).toBeVisible();
    await shot(page, "6-week-before");

    await page.getByRole("link", { name: "Lịch sử sinh hoạt" }).click();
    await expect(page.getByRole("link", { name: /Chủ nhật .* 109/ })).toBeVisible();
    await shot(page, "7-history");
    await page.getByRole("link", { name: /Chủ nhật .* 109/ }).click();
    await expect(page.locator("[data-total]")).toHaveText("109");

    await page.goto(`/don-vi/${id}/thong-tin`);
    await page.getByLabel("Ngày sinh hoạt hằng tuần").selectOption({ label: "Thứ Bảy" });
    await shot(page, "8-unit-info");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText("Đã lưu.")).toBeVisible();
    // The saved week keeps its Chủ nhật; an unsaved week takes the new day. Open the saved week
    // by date: on a Saturday the default week moves on to the new meeting day's week.
    await page.goto(`/don-vi/${id}/si-so?tuan=${defaultWeek(todayVN(), 7)}`);
    await expect(page.getByRole("heading", { name: /^Sĩ số Chủ nhật / })).toBeVisible();

    // A unit with no saved week yet: the history says so.
    await db.query(`delete from headcount where unit_id = $1`, [id]);
    await page.goto(`/don-vi/${id}/si-so/lich-su`);
    await expect(page.getByText("Chưa ghi sĩ số tuần nào.")).toBeVisible();
    await shot(page, "9-history-empty");
    await page.goto(`/don-vi/${id}/si-so`);
    await expect(page.getByRole("heading", { name: /^Sĩ số Thứ Bảy / })).toBeVisible();

    // No Đoàn: only Ban Thường vụ.
    await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [id]);
    await db.query(`delete from troop where unit_id = $1`, [id]);
    await page.goto(`/don-vi/${id}/si-so`);
    await expect(page.getByText("Đơn vị chưa có Đoàn. Chỉ ghi được Ban Thường vụ.")).toBeVisible();
    await shot(page, "10-week-no-troop");
    await page.getByRole("link", { name: "Ghi sĩ số" }).click();
    await shot(page, "11-entry-no-troop");
  } finally {
    await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [id]);
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});

// Spec 007 part 2 through the browser: a 40-person roll call, live counts, "Tất cả có mặt",
// a refused save, a network error that keeps the marks, history and the profile.
test("điểm danh Đoàn: 40 người trên một trang, đếm trực tiếp, lỗi mạng giữ lựa chọn", async ({
  browser,
}, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-diemdanh-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Chánh Pháp ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  await seedLeaders(db, id, [{ email: MGR, name: "Nguyễn Văn An", admin: true }]);
  const troop = Number(
    (
      await db.query(
        `insert into troop (unit_id, name, branch, gender) values ($1, 'Thiếu Nam', 'thieu', 'nam') returning id`,
        [id],
      )
    ).rows[0]?.id,
  );
  await db.query(
    `insert into troop_assignment (unit_id, member_id, troop_id)
     select $1, member_id, $2 from account where unit_id = $1`,
    [id, troop],
  );
  const squad = Number(
    (
      await db.query(
        `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, 'Hùng', 'doi') returning id`,
        [id, troop],
      )
    ).rows[0]?.id,
  );
  for (let n = 1; n <= 40; n++)
    await db.query(
      `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id, squad_id)
       values ($1, 'doan_sinh', $2, '2014-01-01', 'nam', $3, $4)`,
      [id, `Đoàn Sinh ${String(n).padStart(2, "0")}`, troop, n <= 20 ? squad : null],
    );
  const shot = async (page: Page, name: string) => {
    await checkPhoneLayout(page);
    if (process.env.SHOTS)
      await page.screenshot({
        path: `${process.env.SHOTS}/${p}-diemdanh-${name}.png`,
        fullPage: true,
      });
  };
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.goto(`/don-vi/${id}/`);
    await page.getByRole("link", { name: "Điểm danh", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Điểm danh", exact: true })).toBeVisible();
    await expect(page.getByText("Chưa điểm danh")).toBeVisible();
    await shot(page, "1-overview");

    await page.getByRole("link", { name: /Thiếu Nam/ }).click();
    // 40 Đoàn sinh and 1 Huynh trưởng on one page, one row each, no row too small.
    const rows = page.locator("[data-row]");
    await expect(rows).toHaveCount(41);
    await expect(page.getByText("Có mặt 0/41")).toBeVisible();
    for (const r of await rows.all()) {
      const box = await r.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
    await shot(page, "2-unmarked");

    // A tap cycles: Có mặt, Vắng có phép, Vắng không phép, Có mặt; counts follow.
    const first = rows.filter({ hasText: "Đoàn Sinh 01" });
    await first.click();
    await expect(first).toContainText("✓ Có mặt");
    await expect(page.getByText("Có mặt 1/41")).toBeVisible();
    await first.click();
    await expect(first).toContainText("– Vắng có phép");
    await expect(page.getByText("Có mặt 0/41")).toBeVisible();
    await first.click();
    await expect(first).toContainText("✕ Vắng không phép");
    await first.click();
    await expect(first).toContainText("✓ Có mặt");

    // Save with people unmarked: refused, the count shown, the mark kept.
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.getByText("Chưa lưu: còn 40 người chưa chọn.")).toBeVisible();
    await expect(rows.filter({ hasText: "Đoàn Sinh 01" })).toContainText("✓ Có mặt");
    await shot(page, "3-refused");

    // "Tất cả có mặt" marks only the unmarked.
    await rows.filter({ hasText: "Đoàn Sinh 02" }).click();
    await rows.filter({ hasText: "Đoàn Sinh 02" }).click();
    await expect(rows.filter({ hasText: "Đoàn Sinh 02" })).toContainText("– Vắng có phép");
    await page.getByRole("button", { name: "Tất cả có mặt" }).click();
    await expect(page.getByText("Có mặt 40/41")).toBeVisible();
    await expect(rows.filter({ hasText: "Đoàn Sinh 02" })).toContainText("– Vắng có phép");
    await rows.filter({ hasText: "Đoàn Sinh 03" }).click();
    await rows.filter({ hasText: "Đoàn Sinh 03" }).click();
    await expect(page.getByText("Có mặt 39/41")).toBeVisible();
    await shot(page, "4-marked");

    // A network error: the marks stay and a retry message shows; then it saves.
    await page.route("**/diem-danh/doan/*", (route) =>
      route.request().method() === "POST" ? route.abort("failed") : route.continue(),
    );
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.getByText("Không lưu được.")).toBeVisible();
    await expect(page.getByText("Có mặt 39/41")).toBeVisible();
    await expect(rows.filter({ hasText: "Đoàn Sinh 03" })).toContainText("✕ Vắng không phép");
    await shot(page, "5-network-error");
    await page.unroute("**/diem-danh/doan/*");
    await page.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(page.getByText("Đoàn sinh có mặt 38/40 · Huynh trưởng có mặt 1/1")).toBeVisible();
    await shot(page, "6-overview-saved");

    // Reopen: marks and who/when; history; profile.
    await page.getByRole("link", { name: /Thiếu Nam/ }).click();
    await expect(page.getByText(/Nguyễn Văn An lưu lúc \d{2}:\d{2} /)).toBeVisible();
    await expect(page.locator("[data-row]").filter({ hasText: "Đoàn Sinh 03" })).toContainText(
      "✕ Vắng không phép",
    );
    await expect(page.getByText("Có mặt 39/41")).toBeVisible();
    await shot(page, "7-reopened");
    await page.getByRole("link", { name: "Lịch sử ›" }).click();
    await expect(page.getByText("Đoàn sinh 38/40 · Huynh trưởng 1/1")).toBeVisible();
    await shot(page, "8-history");
    await page.goto(`/don-vi/${id}/doan-sinh`);
    await page
      .getByRole("link", { name: /Đoàn Sinh 03/ })
      .first()
      .click();
    await expect(
      page.getByText("1 buổi gần nhất: 0 có mặt · 0 vắng có phép · 1 vắng không phép"),
    ).toBeVisible();
    await shot(page, "9-profile");

    // Read-only for a Huynh trưởng who is not in charge: only looking, no controls.
    const READER = `e2e-diemdanh-doc-${p}@example.com`;
    await seedLeaders(db, id, [{ email: READER, name: "Trần Văn Xem" }]);
    const reader = await (await browser.newContext(testInfo.project.use)).newPage();
    await reader.goto(`/dang-nhap-thu-nghiem?email=${READER}`);
    await reader.goto(`/don-vi/${id}/diem-danh/doan/${troop}`);
    await expect(
      reader.getByText("Chỉ Đoàn trưởng, Đoàn phó hoặc người quản lý sửa được."),
    ).toBeVisible();
    await expect(reader.locator("[data-row]")).toHaveCount(0);
    await expect(reader.getByRole("button", { name: "Lưu", exact: true })).toHaveCount(0);
    await shot(reader, "10-read-only");

    // No Đoàn: the overview says so.
    await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [id]);
    await db.query(`delete from troop where unit_id = $1`, [id]);
    await page.goto(`/don-vi/${id}/diem-danh`);
    await expect(page.getByText("Đơn vị chưa có Đoàn.")).toBeVisible();
    await shot(page, "11-no-troop");
  } finally {
    await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [id]);
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
