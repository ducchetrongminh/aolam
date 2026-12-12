import { expect, test } from "@playwright/test";
import pg from "pg";
import { newUnitId, OWNER, seedLeaders } from "./env";
import { checkPhoneLayout } from "./layout";

// Spec 015: unit home at 360 / 320 / 1280, tiles, Quản lý đơn vị, same-origin only.
async function seed(tag: string) {
  const MGR = `e2e-home-mgr-${tag}@example.com`;
  const PLAIN = `e2e-home-plain-${tag}@example.com`;
  const db = new pg.Client({ connectionString: OWNER });
  await db.connect();
  const id = await newUnitId(db);
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, 'GĐPT Thử Trang Chủ', '00004', 'Chùa Test', '1 Test', $2, 'draft', now(), $3)`,
    [id, crypto.randomUUID(), MGR],
  );
  await seedLeaders(db, id, [
    { email: MGR, name: "Nguyễn Văn Thử", admin: true },
    { email: PLAIN, name: "Lê Thị Thử" },
  ]);
  await db.query(
    `insert into activity (unit_id, name, kind, starts_on) values ($1, 'Lễ thử', 'ceremony', current_date + 3)`,
    [id],
  );
  return { db, id, MGR, PLAIN };
}

const sizes = [
  { w: 360, h: 740 },
  { w: 320, h: 700 },
  { w: 1280, h: 800 },
];

for (const s of sizes) {
  test(`home layout at ${s.w}px`, async ({ page }, testInfo) => {
    const { db, id, MGR } = await seed(`${testInfo.project.name}-${s.w}`);
    try {
      await page.setViewportSize({ width: s.w, height: s.h });
      await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
      const origin = new URL(page.url()).origin;
      const foreign: string[] = [];
      page.on("request", (r) => {
        if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) foreign.push(r.url());
      });
      await page.goto(`/don-vi/${id}/`);
      await expect(
        page.getByRole("heading", { level: 1, name: "GĐPT Thử Trang Chủ" }),
      ).toBeVisible();
      await checkPhoneLayout(page);
      expect(foreign, "same-origin only").toEqual([]);
      // Tile labels stay on one line from 360px up; at 320px they may wrap but never overflow.
      for (const label of s.w < 360 ? [] : ["Sĩ số tổng", "Hiện diện 3 tháng", "Hoạt động"]) {
        const box = await page.getByText(label, { exact: false }).first().boundingBox();
        expect(box?.height, label).toBeLessThan(30);
      }
      const small = await page.evaluate(
        () =>
          [...document.querySelectorAll("main p, main li, main span, main h2, main a")].filter(
            (e) => Number.parseFloat(getComputedStyle(e).fontSize) < 16 && e.textContent?.trim(),
          ).length,
      );
      expect(small, "text under 16px").toBe(0);
    } finally {
      await db.end();
    }
  });
}

test("each tile and the Quản lý row open their page; non-manager sees the footnote", async ({
  page,
}, testInfo) => {
  const { db, id, MGR, PLAIN } = await seed(`nav-${testInfo.project.name}`);
  try {
    await page.goto(`/dang-nhap-thu-nghiem?email=${MGR}`);
    for (const [name, path] of [
      ["Sĩ số đơn vị", "si-so"],
      ["Điểm danh", "diem-danh"],
      ["Khí mãnh", "khi-manh"],
      ["Hoạt động", "hoat-dong"],
      ["Huynh trưởng", "huynh-truong"],
      ["Đoàn sinh", "doan-sinh"],
    ] as const) {
      await page.goto(`/don-vi/${id}/`);
      await page.getByRole("link", { name, exact: false }).first().click();
      await expect(page).toHaveURL(new RegExp(`/don-vi/${id}/${path}`));
    }
    await page.goto(`/don-vi/${id}/`);
    await page.getByRole("link", { name: "Quản lý đơn vị" }).click();
    await expect(page.getByRole("link", { name: /Mời Huynh trưởng/ })).toBeVisible();
    await page.context().clearCookies();
    await page.goto(`/dang-nhap-thu-nghiem?email=${PLAIN}`);
    await page.goto(`/don-vi/${id}/quan-ly`);
    await expect(page.getByText("chỉ người quản lý dùng")).toBeVisible();
    await expect(page.getByRole("link", { name: /Mời Huynh trưởng/ })).toHaveCount(0);
    await checkPhoneLayout(page);
  } finally {
    await db.end();
  }
});
