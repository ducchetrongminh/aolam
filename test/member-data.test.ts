import { readFileSync } from "node:fs";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { withDb, withUnit } from "../src/db/client";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 001 T2: Đoàn sinh columns, the RESTRICT rules, the unit-delete guard (AC A2 DB, Q2, Q4, D3).
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner);
  await owner.end();
});

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = (path: string, cookie: string) => call(path, { headers: { cookie } });
const post = (path: string, cookie: string, form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });

const ADMIN = "admin@example.com";
let A: number;
let B: number;
let troopA: number;
let troopB: number;
let cookie: string;

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  troopA = await seedTroop(owner, A, { name: "Đoàn A", gender: "nam" });
  troopB = await seedTroop(owner, B, { name: "Đoàn B" });
  await seedLeader(owner, A, ADMIN, { admin: true });
  cookie = await login(ADMIN);
});

const rejects = (sql: string, params: unknown[], pattern: RegExp) =>
  expect(owner.query(sql, params)).rejects.toThrow(pattern);

describe("columns and checks (DB)", () => {
  it("a Đoàn sinh needs a Đoàn, a birth date and a gender; a Huynh trưởng needs none", async () => {
    for (const cols of [
      "(unit_id, kind, full_name, birth_date, gender)",
      "(unit_id, kind, full_name, troop_id, gender)",
    ])
      await rejects(
        `insert into member ${cols} values ($1, 'doan_sinh', 'X', ${cols.includes("birth") ? "'2012-01-01', 'nam'" : `'${troopA}', 'nam'`})`,
        [A],
        /member_doan_sinh_profile/,
      );
    await rejects(
      `insert into member (unit_id, kind, full_name, troop_id, birth_date) values ($1, 'doan_sinh', 'X', $2, '2012-01-01')`,
      [A, troopA],
      /member_doan_sinh_profile/,
    );
    await seedLeader(owner, A, "ht@example.com");
  });

  it("gender, status, role and bậc take only known values", async () => {
    const id = await seedDoanSinh(owner, A, troopA, {
      squadId: await seedSquad(owner, A, troopA),
    });
    for (const [col, bad, name] of [
      ["gender", "chung", "member_gender"],
      ["status", "gone", "member_status"],
      ["squad_role", "boss", "member_squad_role"],
      ["current_level", "ngu_thien", "member_current_level"],
    ] as const)
      await rejects(`update member set ${col} = $1 where id = $2`, [bad, id], new RegExp(name));
    await owner.query(`update member set status = 'transferred' where id = $1`, [id]);
  });

  it("a role needs a group; one trưởng per group, any number of phó", async () => {
    const s = await seedSquad(owner, A, troopA);
    const a = await seedDoanSinh(owner, A, troopA, { name: "An" });
    await rejects(
      `update member set squad_role = 'leader' where id = $1`,
      [a],
      /member_role_needs_squad/,
    );
    await owner.query(`update member set squad_id = $1, squad_role = 'leader' where id = $2`, [
      s,
      a,
    ]);
    await rejects(
      `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id, squad_id, squad_role)
       values ($1, 'doan_sinh', 'Bình', '2012-01-01', 'nam', $2, $3, 'leader')`,
      [A, troopA, s],
      /member_squad_leader/,
    );
    for (const name of ["P1", "P2"])
      await seedDoanSinh(owner, A, troopA, { name, squadId: s, squadRole: "assistant" });
  });

  it("an exam date needs a bậc date; a passed camp needs a date", async () => {
    const id = await seedDoanSinh(owner, A, troopA);
    await rejects(
      `update member set lv_so_thien_exam_on = '2020-01-01' where id = $1`,
      [id],
      /member_lv_so_thien_exam/,
    );
    await owner.query(
      `update member set lv_so_thien_on = '2019-08-15', lv_so_thien_exam_on = '2020-01-01' where id = $1`,
      [id],
    );
    await rejects(
      `update member set camp_tuyet_son_passed = true where id = $1`,
      [id],
      /member_camp_tuyet_son_passed/,
    );
    await owner.query(
      `update member set camp_tuyet_son_on = '2020-03-01', camp_tuyet_son_passed = true where id = $1`,
      [id],
    );
  });
});

describe("record columns of spec 009 (S4, S5)", () => {
  it("personal columns, decision numbers and Huynh trưởng training round trip on both kinds", async () => {
    const ds = await seedDoanSinh(owner, A, troopA);
    const ht = await seedLeader(owner, A, "ht@x.vn");
    for (const id of [ds, ht]) {
      await owner.query(
        `update member set birth_place = 'Huế', address = '1 Lê Lợi', refuge_on = '2015-04-08',
           ordination_master = 'Thầy A', father_name = 'Cha', mother_name = 'Mẹ',
           family_register_no = 'ĐS-001', bhd_register_no = '12',
           lv_mo_mat_on = '2019-09-01', lv_mo_mat_decision_no = '12/QĐ',
           camp_tuyet_son_on = '2020-07-01', camp_tuyet_son_decision_no = '5/QĐ',
           leader_lv_kien_on = '2022-01-01', leader_lv_kien_decision_no = '1/QĐ',
           leader_camp_loc_uyen_on = '2023-01-01', leader_camp_loc_uyen_decision_no = '2/QĐ'
         where id = $1`,
        [id],
      );
      const r = (await owner.query(`select * from member where id = $1`, [id])).rows[0];
      expect(r.birth_place).toBe("Huế");
      expect(r.lv_mo_mat_decision_no).toBe("12/QĐ");
      expect(r.camp_tuyet_son_decision_no).toBe("5/QĐ");
      expect(r.leader_lv_kien_decision_no).toBe("1/QĐ");
      expect(r.leader_camp_loc_uyen_decision_no).toBe("2/QĐ");
    }
  });

  it("every decision number needs its date (S4)", async () => {
    const id = await seedDoanSinh(owner, A, troopA);
    for (const [num, on] of [
      ["lv_hoa_decision_no", "lv_hoa_on"],
      ["camp_anoma_ni_lien_decision_no", "camp_anoma_ni_lien_on"],
      ["leader_lv_luc_decision_no", "leader_lv_luc_on"],
      ["leader_camp_van_hanh_decision_no", "leader_camp_van_hanh_on"],
    ] as const) {
      await rejects(
        `update member set ${num} = '1/QĐ' where id = $1`,
        [id],
        new RegExp(`member_${num.replace("_no", "")}`),
      );
      await owner.query(`update member set ${on} = '2024-01-01', ${num} = '1/QĐ' where id = $1`, [
        id,
      ]);
    }
  });

  it("the app role in unit A cannot read or change the new fields of unit B's member (S5)", async () => {
    const own = await seedDoanSinh(owner, A, troopA);
    const other = await seedDoanSinh(owner, B, troopB);
    await owner.query(
      `update member set address = 'Bí mật', family_register_no = 'B-1' where id = $1`,
      [other],
    );
    await withDb(APP_URL, async (db) => {
      const rows = await withUnit(db, A, (tx) =>
        tx.execute(
          `select id, address, family_register_no from member where id in (${own}, ${other})`,
        ),
      );
      expect(rows.rows.map((r) => r.id)).toEqual([own]);
      const upd = await withUnit(db, A, (tx) =>
        tx.execute(`update member set address = 'Đã sửa' where id = ${other} returning id`),
      );
      expect(upd.rows).toEqual([]);
    });
    expect(
      (await owner.query(`select address from member where id = $1`, [other])).rows[0].address,
    ).toBe("Bí mật");
  });
});

describe("camp year to date migration (S2b)", () => {
  it("copies a camp year as 1 January of that year", async () => {
    const id = await seedDoanSinh(owner, A, troopA);
    const sql = readFileSync("drizzle/0029_camp_year_to_date.sql", "utf8");
    const copy = sql
      .split("--> statement-breakpoint")
      .find((q) => q.includes('"camp_tuyet_son_on" = make_date'));
    expect(copy).toBeDefined();
    await owner.query("begin");
    try {
      await owner.query("alter table member add column camp_tuyet_son_year integer");
      await owner.query("update member set camp_tuyet_son_year = 2021 where id = $1", [id]);
      await owner.query(copy as string);
      const r = await owner.query("select camp_tuyet_son_on::text as d from member where id = $1", [
        id,
      ]);
      expect(r.rows[0].d).toBe("2021-01-01");
    } finally {
      await owner.query("rollback");
    }
  });
});

describe("a Đoàn sinh stays in its own unit (A2, DB)", () => {
  it("composite foreign keys refuse a Đoàn or group of another unit", async () => {
    const squadB = await seedSquad(owner, B, troopB);
    await rejects(
      `insert into member (unit_id, kind, full_name, birth_date, gender, troop_id) values ($1, 'doan_sinh', 'X', '2012-01-01', 'nam', $2)`,
      [A, troopB],
      /foreign key/,
    );
    const a = await seedDoanSinh(owner, A, troopA);
    await rejects(`update member set squad_id = $1 where id = $2`, [squadB, a], /foreign key/);
    const squadA2 = await seedSquad(owner, A, await seedTroop(owner, A, { name: "Đoàn khác" }));
    await rejects(`update member set squad_id = $1 where id = $2`, [squadA2, a], /foreign key/);
  });
});

describe("deleting a Đoàn or group that has Đoàn sinh (Q4)", () => {
  it("is refused for any status, in the app and in the database; renaming still works", async () => {
    const s = await seedSquad(owner, A, troopA, "Đội Sen");
    await seedDoanSinh(owner, A, troopA, { status: "transferred", squadId: s });
    await rejects(`delete from troop where id = $1`, [troopA], /foreign key|violates/);
    await rejects(`delete from squad where id = $1`, [s], /foreign key|violates/);

    const page = await get(`/don-vi/${A}/doan/${troopA}/xoa`, cookie);
    expect(page.status).toBe(409);
    expect(await page.text()).toContain("còn 1 Đoàn sinh");
    expect((await post(`/don-vi/${A}/doan/${troopA}/xoa`, cookie)).status).toBe(409);
    expect((await get(`/don-vi/${A}/nhom/${s}/xoa`, cookie)).status).toBe(409);
    expect((await post(`/don-vi/${A}/nhom/${s}/xoa`, cookie)).status).toBe(409);
    expect((await owner.query(`select 1 from troop where id = $1`, [troopA])).rowCount).toBe(1);
    expect((await owner.query(`select 1 from squad where id = $1`, [s])).rowCount).toBe(1);
    expect((await post(`/don-vi/${A}/nhom/${s}`, cookie, { name: "Đội Mai" })).status).toBe(303);
  });

  it("an empty Đoàn and group can still be deleted", async () => {
    const t2 = await seedTroop(owner, A, { name: "Đoàn trống" });
    const s = await seedSquad(owner, A, t2);
    expect((await post(`/don-vi/${A}/nhom/${s}/xoa`, cookie)).status).toBe(303);
    expect((await post(`/don-vi/${A}/doan/${t2}/xoa`, cookie)).status).toBe(303);
  });
});

describe("changing a Đoàn's gender (Q2)", () => {
  it("counts the Đoàn sinh of the other gender, all statuses, and none for Chung", async () => {
    await seedDoanSinh(owner, A, troopA, { gender: "nu" });
    await seedDoanSinh(owner, A, troopA, { gender: "nu", status: "inactive" });
    await seedDoanSinh(owner, A, troopA, { gender: "nam" });
    const to = (gender: string) =>
      post(`/don-vi/${A}/doan/${troopA}/sua`, cookie, { name: "Đoàn A", gender });
    expect(await (await to("chung")).text()).not.toMatch(/Đoàn sinh sẽ khác giới tính/);
    // Nam → Chung → Nữ: only the nam is "other" for a Nữ Đoàn.
    await owner.query(`update troop set gender = 'chung' where id = $1`, [troopA]);
    expect(await (await to("nu")).text()).toContain("1 Đoàn sinh sẽ khác giới tính với Đoàn");
    expect(await (await to("nam")).text()).toContain("2 Đoàn sinh sẽ khác giới tính với Đoàn");
  });
});

describe("deleting a unit that has Đoàn sinh (spec 002 D3, changed by spec 005)", () => {
  it("the pages work and start the 7-day wait; the database still refuses an early delete", async () => {
    await seedDoanSinh(owner, A, troopA);
    expect(await (await get(`/don-vi/${A}/thong-tin`, cookie)).text()).toContain("/xoa");
    for (const p of ["/xoa", "/xoa/xac-nhan"])
      expect((await get(`/don-vi/${A}${p}`, cookie)).status, p).toBe(200);
    // Nothing is deleted by the request; the delete itself waits for the daily job (ADR 0014).
    expect((await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: "Đơn vị A" })).status).toBe(303);
    expect((await owner.query(`select 1 from unit where id = $1`, [A])).rowCount).toBe(1);
    await rejects(`delete from unit where id = $1`, [A], /still has Doan sinh/);
  });

  it("a unit with Huynh trưởng only is deleted with them", async () => {
    await owner.query(`delete from unit where id = $1`, [B]);
    expect((await owner.query(`select 1 from troop where unit_id = $1`, [B])).rowCount).toBe(0);
  });
});
