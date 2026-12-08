import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, OWNER_URL, seedLeader, seedUnit } from "./helpers";

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());

async function login(email: string): Promise<string> {
  const res = await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`);
  return (
    res.headers
      .getSetCookie()
      .find((c) => c.startsWith("session="))
      ?.split(";")[0] ?? ""
  );
}
const get = (path: string, cookie = "") => call(path, { headers: { cookie } });
const post = (path: string, cookie = "", form: Record<string, string> = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
  });

let A: string;
let B: string;
const MGR = "manager@example.com"; // admin of A and B
const ANN = "ann@example.com"; // plain leader of A
const NAME = "Đơn vị A";

// Every table that carries a unit_id, so a new unit table cannot be forgotten here.
async function leftOver(unitId: string): Promise<Record<string, number>> {
  const { rows: tables } = await owner.query(
    `select table_name from information_schema.columns
     where table_schema = 'public' and column_name in ('unit_id') order by 1`,
  );
  const out: Record<string, number> = {};
  for (const t of tables) {
    const r = await owner.query(
      `select count(*)::int as n from "${t.table_name}" where unit_id = $1`,
      [unitId],
    );
    out[t.table_name] = r.rows[0].n;
  }
  out.unit = (
    await owner.query(`select count(*)::int as n from unit where id = $1`, [unitId])
  ).rows[0].n;
  return out;
}

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, NAME);
  B = await seedUnit(owner, "Đơn vị B");
  const mgr = await seedLeader(owner, A, MGR, { name: "Lê Quản Lý", admin: true });
  await seedLeader(owner, B, MGR, { name: "Quản Lý Ở B", admin: true });
  await seedLeader(owner, A, ANN, { name: "Trần Văn An", positions: ["secretary"] });
  await seedLeader(owner, A, "gone@example.com", { status: "inactive" });
  await owner.query(`insert into allowed_email (unit_id, email) values ($1, 'x@example.com')`, [A]);
  await owner.query(
    `insert into join_request (unit_id, email, full_name) values ($1, 'j@example.com', 'Người Xin')`,
    [A],
  );
  const troop = await owner.query(
    `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn Test', 'dong', 'nam') returning id`,
    [A],
  );
  await owner.query(
    `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
    [A, mgr, troop.rows[0].id],
  );
});

describe("delete a unit (D2)", () => {
  it("two confirmations: warning first, then typing the unit name", async () => {
    const cookie = await login(MGR);
    const first = await get(`/don-vi/${A}/xoa`, cookie);
    expect(first.status).toBe(200);
    const html1 = await first.text();
    expect(html1).toContain("Xóa đơn vị?");
    expect(html1).toContain(`href="/don-vi/${A}/xoa/xac-nhan"`);
    expect(html1).not.toContain(`action="/don-vi/${A}/xoa`); // nothing deleted from the first page
    const second = await (await get(`/don-vi/${A}/xoa/xac-nhan`, cookie)).text();
    expect(second).toContain(`action="/don-vi/${A}/xoa/xac-nhan"`);
    expect(second).toContain('name="ten"');
  });

  it("a wrong or missing name deletes nothing and asks again", async () => {
    const cookie = await login(MGR);
    for (const ten of ["", "Đơn vị B", "don vi a"]) {
      const res = await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten });
      expect(res.status).toBe(400);
      expect(await res.text()).toContain("Tên chưa khớp");
    }
    expect((await leftOver(A)).unit).toBe(1);
  });

  it("with the right name nothing of the unit is left; other units untouched; link dead", async () => {
    const token = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0]
      .join_token;
    const cookie = await login(MGR);
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: `  ${NAME} ` });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/don-vi-cua-toi?thong-bao=da-xoa");
    const left = await leftOver(A);
    expect(Object.values(left).every((n) => n === 0)).toBe(true);
    expect(Object.keys(left)).toEqual(
      expect.arrayContaining([
        "member",
        "account",
        "position",
        "troop",
        "troop_assignment",
        "allowed_email",
        "join_request",
      ]),
    );
    expect((await leftOver(B)).member).toBe(1);
    expect((await get(`/don-vi/${A}/`, cookie)).status).toBe(302);
    const mine = await (await get(`/don-vi-cua-toi?thong-bao=da-xoa`, cookie)).text();
    expect(mine).not.toContain(NAME);
    expect(mine).toContain("Đơn vị B");
    expect(mine).toContain("Đã xóa đơn vị.");
    expect((await get(`/tham-gia/${token}`, await login("new@example.com"))).status).toBe(404);
  });

  it("P11: a non-manager is denied every step, also by direct request", async () => {
    // Ann holds a Thường vụ position (secretary); take it away so she is a plain leader.
    await owner.query(`delete from "position" where kind = 'secretary'`);
    const cookie = await login(ANN);
    for (const p of [`/xoa`, `/xoa/xac-nhan`])
      expect((await get(`/don-vi/${A}${p}`, cookie)).status).toBe(403);
    expect((await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: NAME })).status).toBe(403);
    expect((await leftOver(A)).unit).toBe(1);
  });

  it("I1: unit A's page cannot delete unit B, also for a leader of both", async () => {
    const cookie = await login(MGR);
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: "Đơn vị B" });
    expect(res.status).toBe(400);
    expect((await leftOver(B)).unit).toBe(1);
    const outsider = await login("outsider@example.com");
    expect((await post(`/don-vi/${B}/xoa/xac-nhan`, outsider, { ten: "Đơn vị B" })).status).toBe(
      302,
    );
    expect((await leftOver(B)).unit).toBe(1);
  });

  it("the delete link is shown on the unit info page to a manager", async () => {
    const mgrInfo = await (await get(`/don-vi/${A}/thong-tin`, await login(MGR))).text();
    expect(mgrInfo).toContain(`href="/don-vi/${A}/xoa"`);
  });
});
