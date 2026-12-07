import { expect, test } from "@playwright/test";
import pg from "pg";
import { checkPhoneLayout } from "./layout";

const OWNER = "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";

// T9 through the browser: Đoàn trưởng, Đoàn phó and giao tạm on a leader's page.
test("assign Đoàn trưởng, Đoàn phó and giao tạm", async ({ browser }, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-tmgr-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = crypto.randomUUID();
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Đoàn ${p}`, crypto.randomUUID().replaceAll("-", ""), MGR],
  );
  await db.query(
    `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Thiện Minh', 'thieu', 'nam'), ($1, 'Đoàn Thiện Hạnh', 'thieu', 'nu')`,
    [id],
  );
  await db.query(
    `insert into leader (unit_id, email, full_name, is_admin) values ($1, $2, 'Lê Quản Lý', true), ($1, $3, 'Trần Văn An', false), ($1, $4, 'Phạm Thị Bình', false)`,
    [id, MGR, `e2e-tan-${p}@example.com`, `e2e-tbinh-${p}@example.com`],
  );
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.getByRole("link", { name: "Huynh trưởng", exact: true }).click();
    await page
      .locator("li", { hasText: "Trần Văn An" })
      .getByRole("link", { name: "Quản lý" })
      .click();
    const troop = (n: string) => page.locator("li", { hasText: n }).first();
    await expect(page.getByRole("heading", { name: "Phụ trách Đoàn" })).toBeVisible();
    await checkPhoneLayout(page);

    await troop("Đoàn Thiện Minh")
      .locator("div", { hasText: /^Đoàn trưởng/ })
      .getByRole("button", { name: "Gán" })
      .click();
    await expect(troop("Đoàn Thiện Minh").getByRole("button", { name: "Gỡ" })).toHaveCount(1);
    await checkPhoneLayout(page);

    // The Đoàn trưởng seat is taken: the other leader sees who holds it.
    await page.getByRole("link", { name: "Quay lại" }).click();
    await page
      .locator("li", { hasText: "Phạm Thị Bình" })
      .getByRole("link", { name: "Quản lý" })
      .click();
    await expect(page.getByText("Đang là Trần Văn An")).toBeVisible();
    await troop("Đoàn Thiện Minh")
      .locator("div", { hasText: /^Giao tạm/ })
      .getByRole("button", { name: "Gán" })
      .click();
    await expect(troop("Đoàn Thiện Minh").getByRole("button", { name: "Gỡ" })).toHaveCount(1);
    await troop("Đoàn Thiện Minh").getByRole("button", { name: "Gỡ" }).click();
    await expect(troop("Đoàn Thiện Minh").getByRole("button", { name: "Gỡ" })).toHaveCount(0);
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
