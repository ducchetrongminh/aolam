// Remakes the intro page's screenshots (spec 004) from FAKE data (same unit and Đoàn names as the guide's): a throwaway unit with invented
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
     values ($1, 'GĐPT Tinh Tấn', '00004', 'Chùa Mẫu', '1 Đường Mẫu', $2, 'draft', now(), $3)`,
    [unit, crypto.randomUUID().replaceAll("-", ""), EMAIL],
  );
  const troopOf = async (name: string, branch: string, gender: string) =>
    (
      await db.query(
        `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
        [unit, name, branch, gender],
      )
    ).rows[0].id;
  const squadOf = async (troop: number, name: string, kind: string) =>
    (
      await db.query(
        `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, $3, $4) returning id`,
        [unit, troop, name, kind],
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
  // Invented names and dates only; three Đoàn, each with a group of its own kind.
  const DHARMA = [
    "Thiện Hòa",
    "Minh Đức",
    "Quảng Nhân",
    "Diệu Tâm",
    "Tuệ Quang",
    "Chánh Niệm",
    "Thiện Ý",
    "Như Ý",
  ];
  const LEVELS_OF: Record<string, string[]> = {
    thieu: ["huong_thien", "so_thien", "trung_thien"],
    dong: ["mo_mat", "canh_mem"],
  };
  const groups: [string, string, string, string, string, string[]][] = [
    [
      "Đoàn Thiếu Nam",
      "thieu",
      "nam",
      "Sen Hồng",
      "doi",
      [
        "Trần Minh An",
        "Lê Thiện Tâm",
        "Phạm Quang Hải",
        "Võ Đức Anh",
        "Đỗ Gia Bảo",
        "Hồ Minh Khôi",
      ],
    ],
    [
      "Đoàn Thiếu Nữ",
      "thieu",
      "nu",
      "Sen Trắng",
      "chung",
      ["Nguyễn Ngọc Diệp", "Lý Bảo Châu", "Trương Thanh Hà", "Phan Gia Linh", "Bùi Diệu Anh"],
    ],
  ];
  for (const [troopName, branch, gender, squadName, kind, names] of groups) {
    const troop = await troopOf(troopName, branch, gender);
    const squad = await squadOf(troop, squadName, kind);
    for (const [i, n] of names.entries())
      await db.query(
        `insert into member (unit_id, kind, full_name, gender, troop_id, squad_id, status, birth_date, dharma_name, current_level)
         values ($1, 'doan_sinh', $2, $3, $4, $5, 'active', $6, $7, $8)`,
        [
          unit,
          n,
          gender === "chung" ? (i % 2 ? "nu" : "nam") : gender,
          troop,
          squad,
          `${branch === "dong" ? 2018 : 2012 + (i % 3)}-0${(i % 8) + 1}-1${i}`,
          DHARMA[(i + names.length) % DHARMA.length],
          (LEVELS_OF[branch] ?? [])[i % (LEVELS_OF[branch]?.length ?? 1)],
        ],
      );
  }

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  for (const [file, viewport] of [
    // 65px of app header is cut off (it would look like a second page header); the laptop shot
    // is a narrow window so its text stays readable when shown at about 500px.
    ["trang-chu-dien-thoai", { width: 360, height: 665 }],
    ["trang-chu-may-tinh", { width: 600, height: 585 }],
  ] as const) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto(`${BASE}/dang-nhap-thu-nghiem?email=${EMAIL}`);
    await page.goto(`${BASE}/don-vi/${unit}/doan-sinh`);
    await page.screenshot({
      path: `public/img/${file}.png`,
      clip: { x: 0, y: 65, width: viewport.width, height: viewport.height - 65 },
    });
  }
  await browser.close();
} finally {
  await db.query(`delete from member where unit_id = $1 and kind = 'doan_sinh'`, [unit]);
  await db.query(`delete from unit where id = $1`, [unit]);
  await db.end();
}
