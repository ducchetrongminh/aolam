import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 005 through the browser: a unit with Đoàn sinh waits 7 days; managers can cancel, everyone
// else and the join link see "tạm ngưng". Layout at 360 and 1280 (the two projects).
test("delete a unit with Đoàn sinh: wait, cancel, suspended pages", async ({
  browser,
}, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-dmgr-${p}@example.com`;
  const AN = `e2e-dan-${p}@example.com`;
  const NAME = `GĐPT Chờ xóa ${p}`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  const token = crypto.randomUUID().replaceAll("-", "");
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, NAME, token, MGR],
  );
  await seedLeaders(db, id, [
    { email: MGR, name: "Lê Quản Lý", admin: true },
    { email: AN, name: "Trần Văn An" },
  ]);
  const troop = (
    await db.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Thử', 'thieu', 'chung') returning id`,
      [id],
    )
  ).rows[0].id;
  await db.query(
    `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id) values ($1, 'doan_sinh', 'Nguyễn Văn Bé', '2012-05-01', 'nam', $2)`,
    [id, troop],
  );
  try {
    const mgr = await (await browser.newContext(testInfo.project.use)).newPage();
    await mgr.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);

    // Warning, then type the name.
    await mgr.goto(`/don-vi/${id}/xoa`);
    await expect(mgr.getByRole("heading", { name: "Xóa đơn vị?" })).toBeVisible();
    await expect(mgr.getByText("Xóa sau 7 ngày")).toBeVisible();
    await expect(mgr.getByRole("link", { name: "Xuất dữ liệu đơn vị" })).toBeVisible();
    await checkPhoneLayout(mgr);
    await mgr.getByRole("link", { name: "Tiếp tục xóa" }).click();
    await mgr.getByLabel(/Gõ lại tên đơn vị/).fill("sai tên");
    await mgr.getByRole("button", { name: "Xóa đơn vị sau 7 ngày" }).click();
    await expect(mgr.getByText("Tên chưa khớp")).toBeVisible();
    await checkPhoneLayout(mgr);
    await mgr.getByLabel(/Gõ lại tên đơn vị/).fill(NAME);
    await mgr.getByRole("button", { name: "Xóa đơn vị sau 7 ngày" }).click();

    // Waiting: date and cancel for the manager.
    await expect(mgr.getByRole("heading", { name: "Đơn vị đang chờ xóa" })).toBeVisible();
    await expect(mgr.getByText(/Sẽ xóa hẳn từ ngày \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
    await checkPhoneLayout(mgr);

    // Everyone else, and the join link, see "tạm ngưng".
    const ann = await (await browser.newContext(testInfo.project.use)).newPage();
    await ann.goto(`/dang-nhap-thu-nghiem?email=${AN}`);
    await ann.goto(`/don-vi/${id}/`);
    await expect(ann.getByRole("heading", { name: "Đơn vị tạm ngưng" })).toBeVisible();
    await checkPhoneLayout(ann);
    await ann.goto(`/tham-gia/${token}`);
    await expect(ann.getByRole("heading", { name: "Đơn vị tạm ngưng" })).toBeVisible();
    await checkPhoneLayout(ann);

    // Cancel: the unit is back for everyone.
    await mgr.getByRole("button", { name: "Hủy xóa" }).click();
    await expect(mgr).toHaveURL(new RegExp(`/don-vi/${id}/$`));
    await ann.goto(`/don-vi/${id}/`);
    await expect(ann.getByRole("heading", { name: "Đơn vị tạm ngưng" })).toHaveCount(0);
  } finally {
    // The guard allows the delete once the wait is over.
    await db.query(
      `update unit set delete_requested_at = now() - interval '8 days' where id = $1`,
      [id],
    );
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
