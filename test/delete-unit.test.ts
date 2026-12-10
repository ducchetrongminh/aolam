import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import {
  APP_URL,
  connect,
  type Form,
  formBody,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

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
const post = (path: string, cookie = "", form: Form = {}) =>
  call(path, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: formBody(form),
  });

let A: number;
let B: number;
const MGR = "manager@example.com"; // admin of A and B
const ANN = "ann@example.com"; // plain leader of A
const NAME = "Đơn vị A";

// Every table that carries a unit_id, so a new unit table cannot be forgotten here.
async function leftOver(unitId: number): Promise<Record<string, number>> {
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
  await resetUnits(owner);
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

// Spec 005: a unit that has Đoàn sinh waits 7 days (ADR 0014).
describe("delete a unit that has Đoàn sinh (spec 005)", () => {
  const agoDays = (id: number, days: number) =>
    owner.query(
      `update unit set delete_requested_at = now() - make_interval(days => $2) where id = $1`,
      [id, days],
    );
  const requestedAt = async (id: number) =>
    (await owner.query(`select delete_requested_at t from unit where id = $1`, [id])).rows[0].t;
  beforeEach(async () => {
    const troop = await seedTroop(owner, A);
    await seedDoanSinh(owner, A, troop);
  });

  it("the first page explains the 7 days and the backup, and links to the export (spec 006)", async () => {
    const html = await (await get(`/don-vi/${A}/xoa`, await login(MGR))).text();
    expect(html).toContain("Xóa sau 7 ngày");
    expect(html).toContain("6 giờ");
    expect(html).toContain("Nên xuất dữ liệu trước khi xóa.");
    expect(html).toContain(`href="/don-vi/${A}/xuat-du-lieu"`);
    expect(html).not.toContain("disabled");
  });

  it("typing the name starts the wait; nothing is deleted yet", async () => {
    const cookie = await login(MGR);
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, cookie, { ten: NAME });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`/don-vi/${A}/xoa`);
    expect(await requestedAt(A)).not.toBeNull();
    expect((await leftOver(A)).member).toBeGreaterThan(0);
    expect(await requestedAt(B)).toBeNull();
  });

  it("a wrong name starts nothing", async () => {
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, await login(MGR), { ten: "Đơn vị B" });
    expect(res.status).toBe(400);
    expect(await requestedAt(A)).toBeNull();
  });

  it("a non-manager cannot start it, also by direct request", async () => {
    await owner.query(`delete from "position" where kind = 'secretary'`);
    const res = await post(`/don-vi/${A}/xoa/xac-nhan`, await login(ANN), { ten: NAME });
    expect(res.status).toBe(403);
    expect(await requestedAt(A)).toBeNull();
  });

  it("while it waits: a manager sees the date and Hủy xóa, every other page redirects to it", async () => {
    await agoDays(A, 2);
    const cookie = await login(MGR);
    const page = await (await get(`/don-vi/${A}/xoa`, cookie)).text();
    expect(page).toContain("Đơn vị đang chờ xóa");
    expect(page).toContain("Hủy xóa");
    expect(page).toMatch(/Sẽ xóa hẳn từ ngày \d{2}\/\d{2}\/\d{4}/);
    for (const p of ["/", "/thong-tin", "/huynh-truong", "/doan-sinh"]) {
      const res = await get(`/don-vi/${A}${p}`, cookie);
      expect(res.status).toBe(303);
      expect(res.headers.get("location")).toBe(`/don-vi/${A}/xoa`);
    }
    expect((await get(`/don-vi/${A}/xoa/xac-nhan`, cookie)).status).toBe(303);
  });

  it("while it waits: other leaders get the suspended page and cannot cancel", async () => {
    await owner.query(`delete from "position" where kind = 'secretary'`);
    await agoDays(A, 2);
    const ann = await get(`/don-vi/${A}/`, await login(ANN));
    expect(ann.status).toBe(423);
    expect(await ann.text()).toContain("Đơn vị tạm ngưng");
    expect((await get(`/don-vi/${A}/xoa`, await login(ANN))).status).toBe(423);
    expect((await post(`/don-vi/${A}/xoa/huy`, await login(ANN))).status).toBe(423);
    expect(await requestedAt(A)).not.toBeNull();
    // Unit B still works.
    expect((await get(`/don-vi/${B}/`, await login(MGR))).status).toBe(200);
  });

  it("the join link of a waiting unit is suspended and takes no new people", async () => {
    await agoDays(A, 2);
    const token = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0]
      .join_token;
    const cookie = await login("new@example.com");
    const res = await get(`/tham-gia/${token}`, cookie);
    expect(res.status).toBe(423);
    expect(await res.text()).toContain("Đơn vị tạm ngưng");
    await post(`/tham-gia/${token}`, cookie, { ho_ten: "Người Mới" });
    expect(
      (await owner.query(`select 1 from join_request where email = 'new@example.com'`)).rowCount,
    ).toBe(0);
  });

  it("Hủy xóa brings the unit back with its data", async () => {
    await agoDays(A, 2);
    const cookie = await login(MGR);
    const res = await post(`/don-vi/${A}/xoa/huy`, cookie);
    expect(res.status).toBe(303);
    expect(await requestedAt(A)).toBeNull();
    expect((await get(`/don-vi/${A}/`, cookie)).status).toBe(200);
    expect((await leftOver(A)).member).toBeGreaterThan(0);
  });

  it("after 7 days the daily job deletes everything; the link is gone", async () => {
    const token = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0]
      .join_token;
    await agoDays(A, 8);
    await owner.query(`select purge_expired()`);
    const left = await leftOver(A);
    expect(Object.values(left).every((n) => n === 0)).toBe(true);
    expect((await get(`/tham-gia/${token}`, await login("new@example.com"))).status).toBe(404);
    expect((await leftOver(B)).member).toBe(1);
  });
});
