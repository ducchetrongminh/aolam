import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 024: Extended member directory columns/search and Khí mãnh overview + desktop toggle.
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };

let owner: pg.Client;
let A: number;
let B: number;
let t1: number;
let t2: number;
let mgrId: number;
let chiefId: number;
let plainId: number;
let sess: { mgr: string; chief: string; plain: string; other: string };

const MGR = "mgr@example.com";
const CHIEF = "chief@example.com";
const PLAIN = "plain@example.com";
const OTHER = "other@example.com";

const u = (p = "", unitId = A) => `/don-vi/${unitId}${p}`;
const get = (path: string, cookie = "") =>
  app.request(`http://localhost${path}`, { headers: { cookie } }, env);

async function login(email: string): Promise<string> {
  const res = await get(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});

afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "GĐPT Danh Bộ");
  B = await seedUnit(owner, "GĐPT Khác");
  t1 = await seedTroop(owner, A, { name: "Oanh Vũ Nam", branch: "dong", gender: "nam" });
  t2 = await seedTroop(owner, A, { name: "Thiếu Nữ", branch: "thieu", gender: "nu" });

  mgrId = await seedLeader(owner, A, MGR, { name: "Trần Thư Ký", positions: ["secretary"] });
  chiefId = await seedLeader(owner, A, CHIEF, { name: "Lê Đoàn Trưởng" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [A, chiefId, t1],
  );
  plainId = await seedLeader(owner, A, PLAIN, { name: "Phạm Huynh Trưởng" });
  await seedLeader(owner, B, OTHER, { name: "Quản Lý B", admin: true });

  // Populate Spec 009 profile fields on leaders
  await owner.query(
    `update member
     set dharma_name = 'Nguyên Tín',
         family_register_no = 'PL-001',
         bhd_register_no = 'BHD-2020-11',
         address = '12 Lê Lợi, Huế',
         leader_lv_kien_on = '2018-05-01',
         leader_lv_tri_on = '2021-05-01'
     where id = $1`,
    [mgrId],
  );
  await owner.query(
    `update member
     set dharma_name = 'Nhật Minh',
         family_register_no = 'PL-002',
         bhd_register_no = 'BHD-2022-88',
         leader_lv_kien_on = '2022-06-01'
     where id = $1`,
    [chiefId],
  );

  // Seed Đoàn sinh with Số danh bộ, birth date, address, guardian phone
  const m1 = await seedDoanSinh(owner, A, t1, {
    name: "Nguyễn Văn An",
    dharma: "Quảng An",
    birth: "2016-04-12",
    gender: "nam",
    guardianPhone: "0901 234 567",
  });
  await owner.query(
    `update member
     set family_register_no = 'PL-105',
         bhd_register_no = 'BHD-DS-901',
         address = '45 Nguyễn Huệ'
     where id = $1`,
    [m1],
  );
  await seedDoanSinh(owner, A, t2, {
    name: "Trần Thị Bình",
    dharma: "Tâm Bình",
    birth: "2012-09-20",
    gender: "nu",
    guardianPhone: "0912 888 999",
  });

  // Seed Khí mãnh across Cả đơn vị, t1, and t2
  await owner.query(
    `insert into asset (unit_id, troop_id, name, kind, quantity, location, note)
     values ($1, null, 'Trống đại lễ', 'ritual', 2, 'Kho chùa', 'Cất trên kệ'),
            ($1, $2, 'Hộp bút màu', 'activity', 10, 'Tủ Oanh Vũ', null),
            ($1, $3, 'Lều chữ A', 'camp', 3, 'Kho Thiếu Nữ', 'Cọc nhôm')`,
    [A, t1, t2],
  );

  sess = {
    mgr: await login(MGR),
    chief: await login(CHIEF),
    plain: await login(PLAIN),
    other: await login(OTHER),
  };
});

describe("Đoàn sinh extended columns and search (AC1)", () => {
  it("searches by Số danh bộ Gia đình, Số danh bộ BHD, and guardian phone with or without spaces", async () => {
    const byFamily = await (await get(u("/doan-sinh?q=PL-105"), sess.plain)).text();
    expect(byFamily).toContain("Nguyễn Văn An");
    expect(byFamily).not.toContain("Trần Thị Bình");

    const byBhd = await (await get(u("/doan-sinh?q=bhd-ds-901"), sess.plain)).text();
    expect(byBhd).toContain("Nguyễn Văn An");
    expect(byBhd).not.toContain("Trần Thị Bình");

    const byPhone = await (await get(u("/doan-sinh?q=0901234567"), sess.plain)).text();
    expect(byPhone).toContain("Nguyễn Văn An");
    expect(byPhone).not.toContain("Trần Thị Bình");
  });

  it("renders Số danh bộ Gia đình, Số danh bộ BHD, Ngày sinh, and Địa chỉ columns in table view", async () => {
    const html = await (
      await get(
        u("/doan-sinh?dang=bang&cot=so-gia-dinh&cot=so-bhd&cot=ngay-sinh&cot=dia-chi"),
        sess.plain,
      )
    ).text();
    expect(html).toContain("Số danh bộ Gia đình");
    expect(html).toContain("Số danh bộ BHD");
    expect(html).toContain("Ngày sinh");
    expect(html).toContain("Địa chỉ");
    expect(html).toContain("PL-105");
    expect(html).toContain("BHD-DS-901");
    expect(html).toContain("12/04/2016");
    expect(html).toContain("45 Nguyễn Huệ");
  });
});

describe("Huynh trưởng search and desktop table view (AC2)", () => {
  it("defaults to list view, supports search by Số danh bộ / Bậc HT / chức vụ, and toggles desktop table", async () => {
    // Search by Bậc Trì
    const byLevel = await (await get(u("/huynh-truong?q=bac+tri"), sess.plain)).text();
    expect(byLevel).toContain("Trần Thư Ký");
    expect(byLevel).not.toContain("Lê Đoàn Trưởng");

    // Search by Số danh bộ BHD
    const byBhd = await (await get(u("/huynh-truong?q=BHD-2022-88"), sess.plain)).text();
    expect(byBhd).toContain("Lê Đoàn Trưởng");
    expect(byBhd).not.toContain("Trần Thư Ký");

    // Desktop table view sets ht-dang=bang cookie and renders directory columns
    const tableRes = await get(u("/huynh-truong?dang=bang"), sess.mgr);
    expect(tableRes.headers.get("set-cookie")).toContain("ht-dang=bang");
    const mgrTable = await tableRes.text();
    expect(mgrTable).toContain("Số danh bộ Gia đình");
    expect(mgrTable).toContain("Số danh bộ BHD");
    expect(mgrTable).toContain("Bậc học HT");
    expect(mgrTable).toContain("Bậc Trì");
    expect(mgrTable).toContain("PL-001");
    expect(mgrTable).toContain("BHD-2020-11");
    expect(mgrTable).toContain("12 Lê Lợi, Huế");
    expect(mgrTable).toContain(`href="${u(`/huynh-truong/${plainId}`)}"`);

    // Plain leader in table view only links to themselves, never to others
    const plainTable = await (await get(u("/huynh-truong?dang=bang"), sess.plain)).text();
    expect(plainTable).toContain(`href="${u(`/huynh-truong/${plainId}`)}"`);
    expect(plainTable).not.toContain(`href="${u(`/huynh-truong/${mgrId}`)}"`);
  });
});

describe("Khí mãnh Tổng hợp tab and desktop view toggle (AC3)", () => {
  it("shows all unit & Đoàn assets on ?doan=tong-hop with Thuộc về links and per-row edit rights", async () => {
    const res = await get(u("/khi-manh?doan=tong-hop"), sess.chief);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Tổng hợp (3)");
    expect(html).toContain("Trống đại lễ");
    expect(html).toContain("Hộp bút màu");
    expect(html).toContain("Lều chữ A");
    expect(html).toContain(`href="${u(`/khi-manh?doan=${t1}`)}"`);
    expect(html).toContain(`href="${u(`/khi-manh?doan=${t2}`)}"`);

    // Chief of t1 can edit only t1's asset (Hộp bút màu), not unit-wide or t2's
    const ids = (await owner.query(`select id, name from asset where unit_id = $1`, [A])).rows as {
      id: number;
      name: string;
    }[];
    const idOf = (n: string) => ids.find((r) => r.name === n)?.id;
    expect(html).toContain(`href="${u(`/khi-manh/${idOf("Hộp bút màu")}`)}"`);
    expect(html).not.toContain(`href="${u(`/khi-manh/${idOf("Trống đại lễ")}`)}"`);
    expect(html).not.toContain(`href="${u(`/khi-manh/${idOf("Lều chữ A")}`)}"`);

    // Search on Tổng hợp matches across scope name (Thuộc về) too
    const filtered = await (await get(u("/khi-manh?doan=tong-hop&q=thieu+nu"), sess.plain)).text();
    expect(filtered).toContain("Lều chữ A");
    expect(filtered).not.toContain("Trống đại lễ");
    expect(filtered).not.toContain("Hộp bút màu");

    // Desktop view toggle sets km-dang cookie
    const listToggle = await get(u("/khi-manh?dang=ds"), sess.mgr);
    expect(listToggle.headers.get("set-cookie")).toContain("km-dang=ds");
  });
});
