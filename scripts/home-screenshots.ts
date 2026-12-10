// Remakes the intro page's screenshots (spec 004) from FAKE data: a throwaway unit with invented
// names, deleted at the end. Needs the app running with TEST_LOGIN=1 (`npm run dev`) and the
// local database. Run: `npx tsx scripts/home-screenshots.ts`; commit the PNGs in public/img/.
import { chromium } from "@playwright/test";
import pg from "pg";

const BASE = process.env.BASE_URL ?? "http://localhost:8787";
const OWNER =
  process.env.MIGRATE_DATABASE_URL ?? "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";
const EMAIL = "gia-lap@example.com";

const db = new pg.Client({ connectionString: OWNER });
await db.connect();
const unit = Number(
  (await db.query(`select nextval(pg_get_serial_sequence('unit', 'id'))::int as id`)).rows[0].id,
);
try {
  await db.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, 'GĐPT Mẫu', '00004', 'Chùa Mẫu', '1 Đường Mẫu', $2, 'draft', now(), $3)`,
    [unit, crypto.randomUUID().replaceAll("-", ""), EMAIL],
  );
  const troop = (
    await db.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Thiện Minh', 'thieu', 'nam') returning id`,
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
  const names = ["Trần Minh An", "Lê Thiện Tâm", "Phạm Quang Hải", "Võ Đức Anh", "Đỗ Gia Bảo"];
  for (const [i, n] of names.entries())
    await db.query(
      `insert into member (unit_id, kind, full_name, gender, troop_id, squad_id, status, birth_date)
       values ($1, 'doan_sinh', $2, 'nam', $3, $4, 'active', $5)`,
      [unit, n, troop, squad, `201${i}-05-0${i + 1}`],
    );

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  for (const [file, viewport] of [
    // 65px of app header is cut off (it would look like a second page header); the laptop shot
    // is a narrow window so its text stays readable when shown at about 500px.
    ["trang-chu-dien-thoai", { width: 360, height: 485 }],
    ["trang-chu-may-tinh", { width: 600, height: 485 }],
  ] as const) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto(`${BASE}/dang-nhap-thu-nghiem?email=${EMAIL}`);
    await page.goto(`${BASE}/don-vi/${unit}/doan-sinh`);
    await page.screenshot({
      path: `public/img/${file}.png`,
      clip: { x: 0, y: 65, width: viewport.width, height: 420 },
    });
  }
  await browser.close();
} finally {
  await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [unit]);
  await db.query(`delete from unit where id = $1`, [unit]);
  await db.end();
}
