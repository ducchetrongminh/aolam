import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 006 through the browser: settings → Xuất dữ liệu → download the .xlsx. Layout at 360 and
// 1280 (the two projects). Fake data only.
test("export unit data: warning page and download", async ({ browser }, testInfo) => {
  const p = testInfo.project.name;
  const MGR = `e2e-xmgr-${p}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), $4)`,
    [id, `GĐPT Xuất ${p}`, crypto.randomUUID(), MGR],
  );
  await seedLeaders(db, id, [{ email: MGR, name: "Lê Quản Lý", admin: true }]);
  try {
    const page = await (await browser.newContext(testInfo.project.use)).newPage();
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    await page.goto(`/don-vi/${id}/thong-tin`);
    await page.getByRole("link", { name: "Xuất dữ liệu đơn vị" }).click();
    await expect(page.getByRole("heading", { name: "Xuất dữ liệu đơn vị" })).toBeVisible();
    await expect(page.getByText("Tệp có dữ liệu cá nhân của các em")).toBeVisible();
    await checkPhoneLayout(page);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Tải tệp Excel" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
      /^GDPT-Xuat-(phone|desktop)-\d{2}-\d{2}-\d{4}\.xlsx$/,
    );
    const bytes = await (await download.createReadStream()).toArray();
    expect(Buffer.concat(bytes).subarray(0, 2).toString()).toBe("PK"); // a ZIP, as .xlsx is
    await page.getByRole("link", { name: "Quay lại" }).click();
    await expect(page).toHaveURL(new RegExp(`/don-vi/${id}/thong-tin$`));
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
