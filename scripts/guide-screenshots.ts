// Remakes the user guide's screenshots (spec 010) from FAKE data: a throwaway unit with invented
// names, deleted at the end. Needs the app running with TEST_LOGIN=1 (`npm run dev`) and the local
// database. Run: `npx tsx scripts/guide-screenshots.ts`; commit the JPEGs in public/img/huong-dan/.
// Images are written as JPEG, viewport width <= 1000, device scale 1, and the script fails if one
// is over 150 KB, so the repository does not grow (spec 010 A12). Then copy the printed sizes into
// src/guide-content.ts if they changed (test/guide-images.test.ts checks them).
import { statSync } from "node:fs";
import { chromium } from "@playwright/test";
import pg from "pg";
import { IMPORT_COLUMNS } from "../src/import-rows";

const BASE = process.env.BASE_URL ?? "http://localhost:8787";
const OWNER =
  process.env.MIGRATE_DATABASE_URL ?? "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";
const EMAIL = "gia-lap@example.com";
const OUT = "public/img/huong-dan";
const MAX_BYTES = 150 * 1024;

const db = new pg.Client({ connectionString: OWNER });
await db.connect();
const unit = Number(
  (await db.query(`select nextval(pg_get_serial_sequence('unit', 'id'))::int as id`)).rows[0].id,
);
try {
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, 'GĐPT Tinh Tấn', '00004', 'Chùa Mẫu', '1 Đường Mẫu', $2, 'draft', now(), $3)`,
    [unit, crypto.randomUUID().replaceAll("-", ""), EMAIL],
  );
  const troop = (
    await db.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Thiếu Nam', 'thieu', 'nam') returning id`,
      [unit],
    )
  ).rows[0].id;
  const squad = (
    await db.query(
      `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, 'Sen Hồng', 'doi') returning id`,
      [unit, troop],
    )
  ).rows[0].id;
  const leader = (
    await db.query(
      `insert into member (unit_id, kind, full_name) values ($1, 'huynh_truong', 'Nguyễn Văn Mẫu') returning id`,
      [unit],
    )
  ).rows[0].id;
  await db.query(
    `insert into account (unit_id, member_id, email, is_admin) values ($1, $2, $3, true)`,
    [unit, leader, EMAIL],
  );
  for (const [i, n] of ["Trần Minh An", "Lê Thiện Tâm", "Phạm Quang Hải", "Võ Đức Anh"].entries())
    await db.query(
      `insert into member (unit_id, kind, full_name, gender, troop_id, squad_id, status, birth_date)
       values ($1, 'doan_sinh', $2, 'nam', $3, $4, 'active', $5)`,
      [unit, n, troop, squad, `201${i}-05-0${i + 1}`],
    );

  // Same columns, order and names as the template; invented people.
  const csv = [
    IMPORT_COLUMNS.map((c) => c.header).join(","),
    ...[
      ["Đặng Gia Huy", "", "12/03/2012", "Nam", "Đoàn Thiếu Nam", "Sen Hồng"],
      ["Hoàng Minh Khôi", "", "25/07/2011", "Nam", "Đoàn Thiếu Nam", "Sen Hồng"],
      ["Bùi Thiện Nhân", "", "03/11/2012", "Nam", "Đoàn Thiếu Nam", "Sen Trắng"],
    ].map((r) =>
      IMPORT_COLUMNS.map((_, i) => r[i] ?? "")
        .map((v) => `"${v}"`)
        .join(","),
    ),
  ].join("\n");

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await (
    await browser.newContext({ viewport: { width: 400, height: 700 } })
  ).newPage();
  await page.goto(`${BASE}/dang-nhap-thu-nghiem?email=${EMAIL}`);

  await page.goto(`${BASE}/don-vi/${unit}/nhap-doan-sinh`);
  await page
    .locator('input[name="file"]')
    .setInputFiles({ name: "danh-sach.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Xem trước" }).click();
  await page.waitForLoadState("load");
  await page.screenshot({ path: `${OUT}/nhap-excel-xem-truoc.jpg`, type: "jpeg", quality: 70 });

  await page.goto(`${BASE}/don-vi/${unit}/diem-danh/doan/${troop}`);
  await page.screenshot({ path: `${OUT}/diem-danh.jpg`, type: "jpeg", quality: 70 });

  const person = (
    await db.query(`select id from member where unit_id = $1 and full_name = 'Trần Minh An'`, [
      unit,
    ])
  ).rows[0].id;
  await page.goto(`${BASE}/don-vi/${unit}/doan-sinh/${person}/xuat-ho-so`);
  await page.screenshot({ path: `${OUT}/xuat-ho-so.jpg`, type: "jpeg", quality: 70 });

  await page.goto(`${BASE}/don-vi/${unit}/thong-tin`);
  // Only the card, with an example prefix typed (not saved).
  await page.getByLabel("Tiền tố").fill("ĐS-");
  await page
    .getByRole("heading", { name: "Số danh bộ Gia đình" })
    .locator("xpath=ancestor::*[contains(@class,'rounded-2xl')][1]")
    .screenshot({ path: `${OUT}/so-danh-bo.jpg`, type: "jpeg", quality: 70 });
  await browser.close();

  let bad = false;
  for (const f of ["nhap-excel-xem-truoc", "diem-danh", "xuat-ho-so", "so-danh-bo"]) {
    const bytes = statSync(`${OUT}/${f}.jpg`).size;
    console.log(`${f}.jpg ${Math.round(bytes / 1024)} KB`);
    if (bytes > MAX_BYTES) {
      console.error(`${f}.jpg is over 150 KB: lower the quality or the viewport.`);
      bad = true;
    }
  }
  if (bad) process.exitCode = 1;
} finally {
  await db.query(`delete from roll_call where unit_id = $1`, [unit]);
  await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [unit]);
  await db.query(`delete from unit where id = $1`, [unit]);
  await db.end();
}
