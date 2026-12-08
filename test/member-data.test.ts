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
const post = (path: string, cookie: string, form: Record<string, string> = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
  });

const ADMIN = "admin@example.com";
let A: string;
let B: string;
let troopA: string;
let troopB: string;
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

  it("an exam date needs a bậc date; a passed camp needs a year", async () => {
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
      `update member set camp_tuyet_son_year = 2020, camp_tuyet_son_passed = true where id = $1`,
      [id],
    );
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

describe("deleting a unit that has Đoàn sinh (spec 002 D3)", () => {
  it("hides the button, refuses the pages and posts, and the database refuses too", async () => {
    const kid = await seedDoanSinh(owner, A, troopA);
    const info = await (await get(`/don-vi/${A}/thong-tin`, cookie)).text();
    expect(info).not.toContain("/xoa");
    for (const p of ["/xoa", "/xoa/xac-nhan"])
      expect((await get(`/don-vi/${A}${p}`, cookie)).status, p).toBe(409);
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: "Đơn vị A" });
    expect(res.status).toBe(409);
    expect((await owner.query(`select 1 from unit where id = $1`, [A])).rowCount).toBe(1);
    await rejects(`delete from unit where id = $1`, [A], /still has Doan sinh/);

    // Another unit without Đoàn sinh is unaffected, and so is A once they are gone.
    await owner.query(`delete from member where id = $1`, [kid]);
    expect((await get(`/don-vi/${A}/thong-tin`, cookie)).status).toBe(200);
    expect(await (await get(`/don-vi/${A}/thong-tin`, cookie)).text()).toContain("/xoa");
    expect((await get(`/don-vi/${A}/xoa`, cookie)).status).toBe(200);
  });

  it("a unit with Huynh trưởng only is deleted with them", async () => {
    await owner.query(`delete from unit where id = $1`, [B]);
    expect((await owner.query(`select 1 from troop where unit_id = $1`, [B])).rowCount).toBe(0);
  });
});
