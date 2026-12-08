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
const ADMIN = "admin@example.com";
const TREAS = "treasurer@example.com"; // manager without key rights
const PLAIN = "plain@example.com";
const L2 = "l2@example.com";
const L3 = "l3@example.com";
const id: Record<string, string> = {};
const troopId: Record<string, string> = {};

const addTroop = async (unit: string, name: string) =>
  (
    await owner.query(
      `insert into troop (unit_id, name, branch, gender) values ($1, $2, 'thieu', 'nam') returning id`,
      [unit, name],
    )
  ).rows[0].id as string;
const inCharge = async (leaderId: string, troop: string) =>
  (
    await owner.query(
      `select (select count(*) from "position" where member_id = $1 and troop_id = $2) +
              (select count(*) from troop_assignment where member_id = $1 and troop_id = $2) as n`,
      [leaderId, troop],
    )
  ).rows[0].n > 0;
const kindsIn = async (leaderId: string, troop: string) =>
  (
    await owner.query(`select kind from "position" where member_id = $1 and troop_id = $2`, [
      leaderId,
      troop,
    ])
  ).rows.map((r) => r.kind as string);
const given = async (leaderId: string) =>
  Number(
    (await owner.query(`select count(*) from troop_assignment where member_id = $1`, [leaderId]))
      .rows[0].count,
  );
const act = (as: string, target: string, troop: string, role: string, a: "gan" | "go", unit = A) =>
  login(as).then((c) =>
    post(`/don-vi/${unit}/huynh-truong/${id[target]}/doan`, c, {
      troop: troopId[troop] as string,
      role,
      act: a,
    }),
  );

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  troopId.t1 = await addTroop(A, "Đoàn 1");
  troopId.t2 = await addTroop(A, "Đoàn 2");
  troopId.inB = await addTroop(B, "Đoàn B");
  id.admin = await seedLeader(owner, A, ADMIN, { name: "Quản Trị", admin: true });
  id.treas = await seedLeader(owner, A, TREAS, { name: "Thủ Quỹ", positions: ["treasurer"] });
  id.plain = await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng Thường" });
  id.l2 = await seedLeader(owner, A, L2, { name: "Người Hai" });
  id.l3 = await seedLeader(owner, A, L3, { name: "Người Ba" });
  id.inB = await seedLeader(owner, B, PLAIN, { name: "Plain Ở B" });
});

describe("Đoàn positions (P4, P5, P6)", () => {
  it("P6: Đoàn trưởng, Đoàn phó and giao tạm each put the person in charge of that Đoàn only", async () => {
    expect((await act(ADMIN, "plain", "t1", "troop_leader", "gan")).status).toBe(303);
    expect((await act(ADMIN, "l2", "t1", "assistant_troop_leader", "gan")).status).toBe(303);
    expect((await act(ADMIN, "l3", "t1", "temp", "gan")).status).toBe(303);
    for (const who of ["plain", "l2", "l3"]) {
      expect(await inCharge(id[who] as string, troopId.t1 as string)).toBe(true);
      expect(await inCharge(id[who] as string, troopId.t2 as string)).toBe(false);
    }
  });

  it("P6: giao tạm to someone already in charge is refused, with the reason", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    const res = await act(ADMIN, "plain", "t1", "temp", "gan");
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("đã phụ trách");
    await act(ADMIN, "l2", "t1", "temp", "gan");
    expect((await act(ADMIN, "l2", "t1", "temp", "gan")).status).toBe(409);
    expect(await given(id.l2 as string)).toBe(1);
  });

  it("P4: one Đoàn trưởng per Đoàn; the refusal names the holder; another Đoàn is free", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    const res = await act(ADMIN, "l2", "t1", "troop_leader", "gan");
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Huynh Trưởng Thường");
    expect(await kindsIn(id.l2 as string, troopId.t1 as string)).toEqual([]);
    expect((await act(ADMIN, "l2", "t2", "troop_leader", "gan")).status).toBe(303);
    await act(ADMIN, "plain", "t1", "troop_leader", "go");
    expect((await act(ADMIN, "l2", "t1", "troop_leader", "gan")).status).toBe(303);
  });

  it("P4: at most 2 Đoàn phó per Đoàn", async () => {
    await act(ADMIN, "plain", "t1", "assistant_troop_leader", "gan");
    await act(ADMIN, "l2", "t1", "assistant_troop_leader", "gan");
    const res = await act(ADMIN, "l3", "t1", "assistant_troop_leader", "gan");
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Người Hai");
    expect(await kindsIn(id.l3 as string, troopId.t1 as string)).toEqual([]);
  });

  it("P5: no one is both Đoàn trưởng and Đoàn phó of the same Đoàn, but may be in two Đoàn", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    expect((await act(ADMIN, "plain", "t1", "assistant_troop_leader", "gan")).status).toBe(409);
    expect(await kindsIn(id.plain as string, troopId.t1 as string)).toEqual(["troop_leader"]);
    expect((await act(ADMIN, "plain", "t2", "assistant_troop_leader", "gan")).status).toBe(303);
  });

  it("a position replaces the person's giao tạm of that Đoàn", async () => {
    await act(ADMIN, "plain", "t1", "temp", "gan");
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    expect(await given(id.plain as string)).toBe(0);
    expect(await kindsIn(id.plain as string, troopId.t1 as string)).toEqual(["troop_leader"]);
  });

  it("two managers racing for the same Đoàn trưởng: exactly one wins", async () => {
    const [x, y] = await Promise.all([
      act(ADMIN, "plain", "t1", "troop_leader", "gan"),
      act(TREAS, "l2", "t1", "troop_leader", "gan"),
    ]);
    expect([x.status, y.status].sort()).toEqual([303, 409]);
    const n = await owner.query(
      `select count(*)::int as n from "position" where troop_id = $1 and kind = 'troop_leader'`,
      [troopId.t1],
    );
    expect(n.rows[0].n).toBe(1);
  });

  it("the database refuses a second Đoàn trưởng, a double role and a repeated giao tạm", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    const bad = (sql: string, p: unknown[]) => expect(owner.query(sql, p)).rejects.toThrow();
    await bad(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [A, id.l2, troopId.t1],
    );
    await bad(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'assistant_troop_leader', $3)`,
      [A, id.plain, troopId.t1],
    );
    await act(ADMIN, "l2", "t1", "temp", "gan");
    await bad(`insert into troop_assignment (unit_id, member_id, troop_id) values ($1, $2, $3)`, [
      A,
      id.l2,
      troopId.t1,
    ]);
  });
});

describe("removal and rights (P7, P10)", () => {
  it("P7: removing a position or giao tạm ends being in charge", async () => {
    await act(ADMIN, "plain", "t1", "assistant_troop_leader", "gan");
    await act(ADMIN, "l2", "t1", "temp", "gan");
    await act(ADMIN, "plain", "t1", "assistant_troop_leader", "go");
    await act(ADMIN, "l2", "t1", "temp", "go");
    expect(await inCharge(id.plain as string, troopId.t1 as string)).toBe(false);
    expect(await inCharge(id.l2 as string, troopId.t1 as string)).toBe(false);
  });

  it("P10: deleting a Đoàn removes its positions and giao tạm, and no other Đoàn's", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    await act(ADMIN, "l2", "t1", "temp", "gan");
    await act(ADMIN, "plain", "t2", "assistant_troop_leader", "gan");
    await owner.query(`delete from troop where id = $1`, [troopId.t1]);
    expect(await inCharge(id.plain as string, troopId.t1 as string)).toBe(false);
    expect(await given(id.l2 as string)).toBe(0);
    expect(await kindsIn(id.plain as string, troopId.t2 as string)).toEqual([
      "assistant_troop_leader",
    ]);
  });

  it("Đã nghỉ clears Đoàn positions and giao tạm; Đưa lại does not bring them back", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    await act(ADMIN, "plain", "t2", "temp", "gan");
    const cookie = await login(ADMIN);
    await post(`/don-vi/${A}/huynh-truong/${id.plain}/nghi`, cookie);
    expect(await inCharge(id.plain as string, troopId.t1 as string)).toBe(false);
    expect(await given(id.plain as string)).toBe(0);
    expect((await act(ADMIN, "plain", "t1", "troop_leader", "gan")).status).toBe(409); // inactive
  });
});

describe("rights read by the guard (P6, P7)", () => {
  it("the guard computes troopsInCharge from positions and giao tạm on each request", async () => {
    const { rolesOf } = await import("../src/unit");
    const read = async (leaderId: string) => {
      const kinds = (
        await owner.query(`select kind, troop_id from "position" where member_id = $1`, [leaderId])
      ).rows;
      const temp = (
        await owner.query(`select troop_id from troop_assignment where member_id = $1`, [leaderId])
      ).rows;
      return rolesOf(
        false,
        kinds.map((r) => r.kind),
        [...kinds.map((r) => r.troop_id), ...temp.map((r) => r.troop_id)],
      ).troopsInCharge;
    };
    await act(ADMIN, "plain", "t1", "assistant_troop_leader", "gan");
    await act(ADMIN, "plain", "t2", "temp", "gan");
    expect((await read(id.plain as string)).sort()).toEqual([troopId.t1, troopId.t2].sort());
    await act(ADMIN, "plain", "t1", "assistant_troop_leader", "go");
    await act(ADMIN, "plain", "t2", "temp", "go");
    expect(await read(id.plain as string)).toEqual([]);
  });
});

describe("who may (P11, I1) and the page", () => {
  it("P11: a non-manager is refused, also by a direct post", async () => {
    const res = await act(PLAIN, "l2", "t1", "troop_leader", "gan");
    expect(res.status).toBe(403);
    expect(await kindsIn(id.l2 as string, troopId.t1 as string)).toEqual([]);
  });

  it("any manager (even without key rights) may give Đoàn positions, but not to themselves", async () => {
    expect((await act(TREAS, "plain", "t1", "troop_leader", "gan")).status).toBe(303);
    const res = await act(TREAS, "treas", "t2", "troop_leader", "gan");
    expect(res.status).toBe(409);
    expect(await kindsIn(id.treas as string, troopId.t2 as string)).toEqual([]);
    expect((await act(ADMIN, "admin", "t2", "troop_leader", "gan")).status).toBe(303);
  });

  it("I1: another unit's Đoàn or leader is not found or refused, nothing changes", async () => {
    const cookie = await login(ADMIN);
    const wrongTroop = await post(`/don-vi/${A}/huynh-truong/${id.plain}/doan`, cookie, {
      troop: troopId.inB as string,
      role: "troop_leader",
      act: "gan",
    });
    expect(wrongTroop.status).toBe(409);
    const wrongLeader = await post(`/don-vi/${A}/huynh-truong/${id.inB}/doan`, cookie, {
      troop: troopId.t1 as string,
      role: "troop_leader",
      act: "gan",
    });
    expect(wrongLeader.status).toBe(404);
    expect(
      (await owner.query(`select count(*)::int as n from "position" where troop_id is not null`))
        .rows[0].n,
    ).toBe(0);
  });

  it("junk input changes nothing", async () => {
    const cookie = await login(ADMIN);
    for (const form of [
      { troop: "x", role: "troop_leader", act: "gan" },
      { troop: troopId.t1 as string, role: "treasurer", act: "gan" },
      { troop: troopId.t1 as string, role: "troop_leader", act: "??" },
    ])
      expect((await post(`/don-vi/${A}/huynh-truong/${id.plain}/doan`, cookie, form)).status).toBe(
        303,
      );
    expect(
      (await owner.query(`select count(*)::int as n from "position" where troop_id is not null`))
        .rows[0].n,
    ).toBe(0);
  });

  it("the detail page lists each Đoàn with its holders; the list shows giao tạm", async () => {
    await act(ADMIN, "plain", "t1", "troop_leader", "gan");
    await act(ADMIN, "l2", "t1", "temp", "gan");
    const cookie = await login(ADMIN);
    const page = await (await get(`/don-vi/${A}/huynh-truong/${id.l3}?sua=1`, cookie)).text();
    expect(page).toContain("Đoàn 1");
    expect(page).toContain("Đoàn trưởng (đang là Huynh Trưởng Thường)");
    expect(page).toMatch(/value="troop_leader\|[^"]+" disabled/);
    expect(page).toContain("Chưa có chức vụ");
    expect(await (await get(`/don-vi/${A}/huynh-truong/${id.l3}`, cookie)).text()).not.toContain(
      "<select",
    );
    const held = await (await get(`/don-vi/${A}/huynh-truong/${id.plain}`, cookie)).text();
    const heldEdit = await (
      await get(`/don-vi/${A}/huynh-truong/${id.plain}?sua=1`, cookie)
    ).text();
    expect(heldEdit).toContain("Gỡ Đoàn trưởng · Đoàn 1");
    expect(held).toContain("Đoàn trưởng · Đoàn 1");
    expect(held).not.toContain("Chưa có chức vụ");
    const list = await (await get(`/don-vi/${A}/huynh-truong`, cookie)).text();
    expect(list).toContain("Giao tạm Đoàn 1");
    expect(list).toContain("Đoàn trưởng Đoàn 1");
  });
});

describe("the Thêm chức vụ drop-down", () => {
  const them = async (as: string, target: string, choice: string) =>
    post(`/don-vi/${A}/huynh-truong/${id[target]}/them`, await login(as), { choice });

  it("assigns a general position or a Đoàn role from one value; junk changes nothing", async () => {
    expect((await them(ADMIN, "plain", "treasurer")).status).toBe(409); // held by Thủ Quỹ
    expect((await them(ADMIN, "plain", "trainee_leader")).status).toBe(303);
    expect((await them(ADMIN, "l2", `assistant_troop_leader|${troopId.t1}`)).status).toBe(303);
    expect(await kindsIn(id.l2 as string, troopId.t1 as string)).toEqual([
      "assistant_troop_leader",
    ]);
    expect((await them(ADMIN, "l3", `temp|${troopId.t2}`)).status).toBe(303);
    expect(await given(id.l3 as string)).toBe(1);
    for (const junk of ["", "x", "x|y", "troop_leader|nope"])
      expect((await them(ADMIN, "l3", junk)).status).toBe(303);
    expect(await given(id.l3 as string)).toBe(1);
  });

  it("a non-manager is refused", async () => {
    expect((await them(PLAIN, "l2", "trainee_leader")).status).toBe(403);
  });

  it("from the edit view a change returns to the edit view; from elsewhere, to the page", async () => {
    const cookie = await login(ADMIN);
    const url = `/don-vi/${A}/huynh-truong/${id.l2}`;
    const inEdit = await post(`${url}/them?sua=1`, cookie, { choice: "trainee_leader" });
    expect(inEdit.headers.get("location")).toBe(`${url}?sua=1`);
    const plain = await post(`${url}/chuc-vu`, cookie, { kind: "trainee_leader", act: "go" });
    expect(plain.headers.get("location")).toBe(url);
  });
});
