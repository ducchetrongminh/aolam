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

// ADR 0011: Đoàn sinh and Huynh trưởng share the `member` table. A Huynh trưởng route must never
// read or change a Đoàn sinh row, and an account on one must not let anyone in.
const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`http://localhost${path}`, init, env);

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await resetUnits(owner); // other files delete units without removing Đoàn sinh first
  await owner.end();
});

const MGR = "mgr@example.com";
const KID = "kid@example.com";
let A: string;
let kid: string;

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
    redirect: "manual",
  });

beforeEach(async () => {
  await owner.query(`delete from session`);
  await resetUnits(owner);
  A = await seedUnit(owner, "Đơn vị A");
  await seedLeader(owner, A, MGR, { admin: true });
  kid = await seedDoanSinh(owner, A, await seedTroop(owner, A), { name: "Em Bé" });
});

const state = async () =>
  (await owner.query(`select full_name, status from member where id = $1`, [kid])).rows[0];

describe("a Đoàn sinh row through Huynh trưởng routes", () => {
  it("is missing for every page and post, and nothing changes", async () => {
    const cookie = await login(MGR);
    const base = `/don-vi/${A}/huynh-truong/${kid}`;
    expect((await get(base, cookie)).status).toBe(404);
    expect((await get(`${base}/sua`, cookie)).status).toBe(404);
    for (const [path, form] of [
      ["sua", { fullName: "Đã đổi", dharmaName: "" }],
      ["nghi", {}],
      ["dua-lai", {}],
      ["chuc-vu", { kind: "secretary" }],
      ["doan", { kind: "troop_leader" }],
      ["them", { kind: "secretary" }],
      ["xoa", {}],
    ] as const) {
      const res = await post(`${base}/${path}`, cookie, form);
      expect(res.status, path).not.toBe(200);
      expect(res.headers.get("location") ?? "", path).not.toContain("thong-bao=da-");
    }
    expect(await state()).toEqual({ full_name: "Em Bé", status: "active" });
    expect((await owner.query(`select 1 from "position"`)).rowCount).toBe(0);
    expect((await owner.query(`select 1 from troop_assignment`)).rowCount).toBe(0);
  });

  it("is not named by the approval banner", async () => {
    const html = await (await get(`/don-vi/${A}/yeu-cau?da-duyet=${kid}`, await login(MGR))).text();
    expect(html).not.toContain("Em Bé");
  });
});

describe("the database refuses a Đoàn sinh as a Huynh trưởng", () => {
  it("rejects a giao tạm for a Đoàn sinh", async () => {
    const troop = (
      await owner.query(
        `insert into troop (unit_id, name, branch, gender) values ($1, 'Đoàn 1', 'thieu', 'nam') returning id`,
        [A],
      )
    ).rows[0].id;
    await expect(
      owner.query(
        `insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`,
        [A, kid, troop],
      ),
    ).rejects.toThrow();
  });

  it("an account on a Đoàn sinh is no unit, no pending standing, not a member", async () => {
    await owner.query(`insert into account (unit_id, member_id, email) values ($1, $2, $3)`, [
      A,
      kid,
      KID,
    ]);
    const cookie = await login(KID);
    const html = await (await get(`/don-vi-cua-toi`, cookie)).text();
    expect(html).not.toContain("Đơn vị A");
    const token = (await owner.query(`select join_token from unit where id = $1`, [A])).rows[0]
      .join_token;
    const page = await (await get(`/tham-gia/${token}`, cookie)).text();
    expect(page).not.toContain("đã là Huynh trưởng");
  });
});
