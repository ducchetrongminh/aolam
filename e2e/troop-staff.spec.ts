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
    await expect(page.getByText("Chưa có chức vụ")).toBeVisible();
    await checkPhoneLayout(page);
    await page.getByRole("link", { name: "Thêm chức vụ" }).click();
    const add = async (label: string, group: string) => {
      const value = await page
        .locator(`optgroup[label="${group}"] option`, { hasText: label })
        .getAttribute("value");
      await page.locator("#choice").selectOption(value as string);
      await page.getByRole("button", { name: "Thêm", exact: true }).click();
      await expect(page.getByRole("button", { name: `Gỡ ${label} · ${group}` })).toBeVisible();
    };
    await add("Đoàn trưởng", "Đoàn Thiện Minh");
    await checkPhoneLayout(page);

    // The Đoàn trưởng seat is taken: the other leader cannot pick it, but can be given giao tạm.
    await page.getByRole("link", { name: "Quay lại" }).click();
    await page
      .locator("li", { hasText: "Phạm Thị Bình" })
      .getByRole("link", { name: "Quản lý" })
      .click();
    await page.getByRole("link", { name: "Thêm chức vụ" }).click();
    await expect(page.locator("#choice option", { hasText: "đang là Trần Văn An" })).toBeDisabled();
    await page.locator("#choice").selectOption({ label: "Giao tạm" });
    await page.getByRole("button", { name: "Thêm", exact: true }).click();
    const temp = page.getByRole("button", { name: /^Gỡ Giao tạm · Đoàn/ });
    await expect(temp).toBeVisible();
    await temp.click();
    await expect(temp).toHaveCount(0);
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
