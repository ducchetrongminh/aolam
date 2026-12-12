import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 010 A5 (search), A13 (phone and laptop layout), A2 (menu closes on a click outside).
const PAGES = ["/huong-dan", "/huong-dan/nhap-excel", "/huong-dan/sinh-hoat"];

for (const path of PAGES) {
  test(`guide layout of ${path}`, async ({ page }) => {
    await page.goto(path);
    await checkPhoneLayout(page);
    const small = await page.evaluate(
      () =>
        [...document.querySelectorAll("main p, main li, main span, main h2")].filter(
          (e) => Number.parseFloat(getComputedStyle(e).fontSize) < 16 && e.textContent?.trim(),
        ).length,
    );
    expect(small, "text under 16px").toBe(0);
    const width = await page.evaluate(
      () => document.querySelector("main > div")?.getBoundingClientRect().width ?? 0,
    );
    expect(width).toBeLessThanOrEqual(56 * 16);
  });
}

test("search keeps only matching articles; clearing shows all; accents do not matter", async ({
  page,
}) => {
  await page.goto("/huong-dan");
  const rows = page.locator("[data-guide-row]:visible");
  const all = await rows.count();
  expect(all).toBe(10);
  const box = page.getByLabel("Tìm bài hướng dẫn");
  await box.fill("excel");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Nhập danh sách từ Excel");
  await box.fill("diem danh");
  await expect(rows.first()).toContainText("Sinh hoạt hằng tuần");
  await box.fill("khongcochudo");
  await expect(rows).toHaveCount(0);
  await expect(page.getByText("Không có bài nào khớp")).toBeVisible();
  await box.fill("");
  await expect(rows).toHaveCount(all);
});

test("Khác menu closes on a click outside and on Escape; Góp ý and Đăng xuất inside", async ({
  page,
}, testInfo) => {
  const EMAIL = `e2e-guide-${testInfo.project.name}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, 'GĐPT Thử Hướng Dẫn', '00004', 'Chùa Test', '1 Test', $2, 'draft', now(), $3)`,
    [id, crypto.randomUUID(), EMAIL],
  );
  await seedLeaders(db, id, [{ email: EMAIL, name: "Nguyễn Văn Thử" }]);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${EMAIL}`);
    await page.goto("/huong-dan");
    await checkPhoneLayout(page);
    const header = page.locator("header");
    // One line of header on a phone, also in a wide font (DejaVu Sans is what CI falls back to).
    await page.addStyleTag({ content: "* { font-family: 'DejaVu Sans', sans-serif !important }" });
    const logo = await header.getByRole("link", { name: "Áo Lam" }).boundingBox();
    const more = await header.getByText("Khác").boundingBox();
    expect(Math.abs((logo?.y ?? 0) - (more?.y ?? 99))).toBeLessThan(8);
    await expect(header.getByRole("link", { name: "Góp ý" })).toBeHidden();
    await header.getByText("Khác").click();
    await expect(header.getByRole("link", { name: "Góp ý" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
    await checkPhoneLayout(page);
    await page.mouse.click(5, 600); // empty page area, away from the open menu
    await expect(header.getByRole("link", { name: "Góp ý" })).toBeHidden();
    await header.getByText("Khác").click();
    await page.keyboard.press("Escape");
    await expect(header.getByRole("link", { name: "Góp ý" })).toBeHidden();
  } finally {
    await db.query(`delete from unit where id = $1`, [id]);
    await db.end();
  }
});
