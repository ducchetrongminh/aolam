import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// L1, L2, L7 through the browser, using the test login (ADR 0008; Google is not involved).
test("log in lands in my only unit; menu works; log out", async ({ page }, testInfo) => {
  // One account per project: they run in parallel and "only unit" must stay true.
  const EMAIL = `e2e-${testInfo.project.name}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, 'GĐPT Thử Nghiệm', '00004', 'Chùa Test', '1 Test', $2, 'draft', now(), $3)`,
    [id, crypto.randomUUID(), EMAIL],
  );
  await seedLeaders(db, id, [{ email: EMAIL, name: "Nguyễn Văn Thử" }]);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${EMAIL}`);
    await expect(page).toHaveURL(`/don-vi/${id}/`);
    await expect(page.getByRole("heading", { name: "GĐPT Thử Nghiệm" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.screenshot({ path: `test-results/unit-home-${testInfo.project.name}.png` });

    await expect(page.getByRole("link", { name: "GĐPT Thử Nghiệm" }).first()).toHaveAttribute(
      "href",
      `/don-vi/${id}`,
    );
    await page.getByText("Khác").click();
    await page.getByRole("link", { name: "Đơn vị của tôi" }).click();
    await expect(page.getByRole("link", { name: "GĐPT Thử Nghiệm" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.screenshot({ path: `test-results/my-units-${testInfo.project.name}.png` });

    await page.getByText("Khác").click();
    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(page.getByRole("link", { name: "Đăng nhập bằng Google" }).first()).toBeVisible();
    await page.goto(`/don-vi/${id}/`);
    await expect(page).toHaveURL(/\/dang-nhap\?next=/);
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
