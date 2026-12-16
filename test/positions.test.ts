import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, type Form, formBody, OWNER_URL, seedLeader, seedUnit } from "./helpers";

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
const ADMIN = "admin@example.com";
const HEAD = "head@example.com"; // Gia trưởng (key)
const TREAS = "treasurer@example.com"; // Thủ quỹ (manager, not key)
const PLAIN = "plain@example.com";
const OTHER = "other@example.com";
const id: Record<string, number> = {};

const kinds = async (leaderId: number) =>
  (
    await owner.query(`select kind from "position" where member_id = $1 order by kind`, [leaderId])
  ).rows.map((r) => r.kind as string);
const isAdmin = async (leaderId: number) =>
  (await owner.query(`select is_admin from account where member_id = $1`, [leaderId])).rows[0]
    .is_admin as boolean;
const act = (as: string, target: string, kind: string, a: "gan" | "go", unit = A) =>
  login(as).then((c) =>
    post(`/don-vi/${unit}/huynh-truong/${id[target]}/chuc-vu`, c, { kind, act: a }),
  );

beforeEach(async () => {
  await owner.query(`delete from session`);
  await owner.query(`delete from unit`);
  A = await seedUnit(owner, "Đơn vị A");
  B = await seedUnit(owner, "Đơn vị B");
  id.admin = await seedLeader(owner, A, ADMIN, { name: "Quản Trị", admin: true });
  id.head = await seedLeader(owner, A, HEAD, { name: "Gia Trưởng", positions: ["unit_head"] });
  id.treas = await seedLeader(owner, A, TREAS, { name: "Thủ Quỹ", positions: ["treasurer"] });
  id.plain = await seedLeader(owner, A, PLAIN, { name: "Huynh Trưởng Thường" });
  id.other = await seedLeader(owner, A, OTHER, { name: "Người Khác" });
  id.inB = await seedLeader(owner, B, PLAIN, { name: "Plain Ở B" });
});

describe("assign and remove (P1, P2, P7)", () => {
  it("P1: Thư ký position makes the person a manager from the next request, and removing ends it; LĐP stays read-only", async () => {
    const cookie = await login(PLAIN);
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(403);
    expect((await act(ADMIN, "plain", "deputy_head_leader", "gan")).status).toBe(303);
    expect(await kinds(id.plain as number)).toEqual(["deputy_head_leader"]);
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(403);
    expect((await act(ADMIN, "plain", "secretary", "gan")).status).toBe(303);
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(200);
    expect((await act(ADMIN, "plain", "secretary", "go")).status).toBe(303);
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(403);
  });

  it("P2/P7: granting and removing admin applies on the next request", async () => {
    const cookie = await login(PLAIN);
    await act(ADMIN, "plain", "admin", "gan");
    expect(await isAdmin(id.plain as number)).toBe(true);
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(200);
    await act(ADMIN, "plain", "admin", "go");
    expect((await get(`/don-vi/${A}/yeu-cau`, cookie)).status).toBe(403);
  });

  it("a key position gives the right to grant key roles, with no admin flag needed", async () => {
    await act(ADMIN, "plain", "secretary", "gan");
    expect((await act(PLAIN, "other", "unit_head", "gan")).status).toBe(409); // held by Gia Trưởng
    expect((await act(PLAIN, "other", "head_leader", "gan")).status).toBe(303);
  });

  it("the trainee position is given by Thư ký / admin and carries no rights; Thủ quỹ is refused", async () => {
    expect((await act(TREAS, "plain", "trainee_leader", "gan")).status).toBe(403);
    expect((await act(ADMIN, "plain", "trainee_leader", "gan")).status).toBe(303);
    expect((await get(`/don-vi/${A}/yeu-cau`, await login(PLAIN))).status).toBe(403);
  });

  it("removing a position that is not held changes nothing", async () => {
    expect((await act(ADMIN, "plain", "treasurer", "go")).status).toBe(303);
    expect(await kinds(id.treas as number)).toEqual(["treasurer"]);
  });
});

describe("who may change what (P3, P11)", () => {
  it("P3: Thủ quỹ cannot give or take key positions or admin", async () => {
    for (const [target, kind, a] of [
      ["plain", "head_leader", "gan"],
      ["plain", "secretary", "gan"],
      ["plain", "admin", "gan"],
      ["head", "unit_head", "go"],
      ["admin", "admin", "go"],
    ] as const)
      expect((await act(TREAS, target, kind, a)).status, `${kind} ${a}`).toBe(403);
    expect(await kinds(id.head as number)).toEqual(["unit_head"]);
    expect(await isAdmin(id.admin as number)).toBe(true);
    expect(await kinds(id.plain as number)).toEqual([]);
  });

  it("P3: non-managers (Thủ quỹ, Gia trưởng) cannot give themselves a position, page or post", async () => {
    for (const kind of ["deputy_head_leader", "trainee_leader"])
      expect((await act(TREAS, "treas", kind, "gan")).status, kind).toBe(403);
    expect(await kinds(id.treas as number)).toEqual(["treasurer"]);
    const html = await (
      await get(`/don-vi/${A}/huynh-truong/${id.treas}?sua=1`, await login(TREAS))
    ).text();
    expect(html).not.toContain(">Gán<");
  });

  it("P3: Thư ký and admins may give themselves a position; Gia trưởng is read-only", async () => {
    expect((await act(ADMIN, "admin", "deputy_head_leader", "gan")).status).toBe(303);
    expect((await act(ADMIN, "admin", "head_leader", "gan")).status).toBe(303);
    expect(await kinds(id.admin as number)).toEqual(["deputy_head_leader", "head_leader"]);
    expect((await act(HEAD, "head", "secretary", "gan")).status).toBe(403);
    expect(await kinds(id.head as number)).toEqual(["unit_head"]);
  });

  it("P11: a non-manager is refused the page and the post, by direct request", async () => {
    const cookie = await login(PLAIN);
    expect((await get(`/don-vi/${A}/huynh-truong/${id.other}`, cookie)).status).toBe(403);
    const res = await post(`/don-vi/${A}/huynh-truong/${id.other}/chuc-vu`, cookie, {
      kind: "treasurer",
      act: "gan",
    });
    expect(res.status).toBe(403);
    expect(await kinds(id.other as number)).toEqual([]);
  });

  it("the page shows only the buttons the viewer may use", async () => {
    const forAdmin = await (
      await get(`/don-vi/${A}/huynh-truong/${id.plain}?sua=1`, await login(ADMIN))
    ).text();
    const offered = (html: string) =>
      [...html.matchAll(/<option value="([^"]+)"(?! disabled)/g)].map((m) => m[1]).sort();
    // all but Gia trưởng and Thủ quỹ (held by others), plus admin
    expect(offered(forAdmin)).toEqual(
      ["admin", "deputy_head_leader", "head_leader", "secretary", "trainee_leader"].sort(),
    );
    const forTreasRes = await get(`/don-vi/${A}/huynh-truong/${id.plain}?sua=1`, await login(TREAS));
    expect(forTreasRes.status).toBe(403);
  });
});

describe("single holder (P4)", () => {
  it("refused with the holder named; works after removing the holder", async () => {
    const res = await act(ADMIN, "plain", "unit_head", "gan");
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Gia Trưởng");
    expect(await kinds(id.plain as number)).toEqual([]);
    await act(ADMIN, "head", "unit_head", "go");
    expect((await act(ADMIN, "plain", "unit_head", "gan")).status).toBe(303);
    expect(await kinds(id.plain as number)).toEqual(["unit_head"]);
  });

  it("the database refuses two holders even if the code did not check", async () => {
    await expect(
      owner.query(
        `insert into "position" (unit_id, member_id, kind) values ($1, $2, 'unit_head')`,
        [A, id.plain],
      ),
    ).rejects.toThrow(/position_single_holder/);
    // Same kind in another unit is fine.
    await owner.query(
      `insert into "position" (unit_id, member_id, kind) values ($1, $2, 'unit_head')`,
      [B, id.inB],
    );
  });

  it("two managers giving the same position at once: one wins", async () => {
    await owner.query(`update account set is_admin = true where member_id = $1`, [id.head]);
    const [x, y] = await Promise.all([
      act(ADMIN, "plain", "secretary", "gan"),
      act(HEAD, "other", "secretary", "gan"),
    ]);
    expect([x.status, y.status].sort()).toEqual([303, 409]);
    const n = (
      await owner.query(
        `select count(*)::int n from "position" where unit_id = $1 and kind = 'secretary'`,
        [A],
      )
    ).rows[0].n;
    expect(n).toBe(1);
  });

  it("a person may hold several positions; Liên Đoàn phó has no limit", async () => {
    await act(ADMIN, "plain", "treasurer", "gan"); // held by Thủ Quỹ → refused
    await act(ADMIN, "plain", "deputy_head_leader", "gan");
    await act(ADMIN, "other", "deputy_head_leader", "gan");
    await act(ADMIN, "other", "secretary", "gan");
    expect(await kinds(id.other as number)).toEqual(["deputy_head_leader", "secretary"]);
    expect(await kinds(id.plain as number)).toEqual(["deputy_head_leader"]);
  });
});

describe("the last manager (P8, P9)", () => {
  beforeEach(async () => {
    await owner.query(
      `update member set status = 'inactive' where id in (select member_id from account where unit_id = $1 and email in ($2, $3))`,
      [A, HEAD, TREAS],
    );
    await owner.query(`delete from "position" where unit_id = $1`, [A]);
  });

  it("P8: removing your own admin, as the only manager, is refused with the reason", async () => {
    const res = await act(ADMIN, "admin", "admin", "go");
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("ít nhất một người quản lý");
    expect(await isAdmin(id.admin as number)).toBe(true);
  });

  it("P8: allowed once another manager exists; removing a position counts too", async () => {
    await act(ADMIN, "plain", "secretary", "gan");
    expect((await act(ADMIN, "admin", "admin", "go")).status).toBe(303);
    // plain is now the only manager, through Thư ký position
    const res = await act(PLAIN, "plain", "secretary", "go");
    expect(res.status).toBe(409);
    expect(await kinds(id.plain as number)).toEqual(["secretary"]);
  });

  it("P9: the only manager is reminded on the unit home; with two, no reminder", async () => {
    const reminder = "Đơn vị chỉ có một người quản lý";
    const cookie = await login(ADMIN);
    expect(await (await get(`/don-vi/${A}/`, cookie)).text()).toContain(reminder);
    await act(ADMIN, "plain", "secretary", "gan");
    expect(await (await get(`/don-vi/${A}/`, cookie)).text()).not.toContain(reminder);
    expect(await (await get(`/don-vi/${A}/`, await login(PLAIN))).text()).not.toContain(reminder);
  });
});

describe("others (I1, Đã nghỉ)", () => {
  it("I1: an id of unit B under A's URL is a missing id, also for a leader of both", async () => {
    await owner.query(`update account set is_admin = true where member_id = $1`, [id.inB]);
    const cookie = await login(ADMIN);
    const missing = crypto.randomUUID();
    const a = await get(`/don-vi/${A}/huynh-truong/${id.inB}`, cookie);
    const b = await get(`/don-vi/${A}/huynh-truong/${missing}`, cookie);
    expect(a.status).toBe(404);
    expect(await a.text()).toBe(await b.text());
    expect(
      (
        await post(`/don-vi/${A}/huynh-truong/${id.inB}/chuc-vu`, cookie, {
          kind: "treasurer",
          act: "gan",
        })
      ).status,
    ).toBe(404);
    expect(await kinds(id.inB as number)).toEqual([]);
  });

  it("a leader who is Đã nghỉ cannot be given a position", async () => {
    await owner.query(`update member set status = 'inactive' where id = $1`, [id.other]);
    const res = await act(ADMIN, "other", "deputy_head_leader", "gan");
    expect(res.status).toBe(409);
    expect(await kinds(id.other as number)).toEqual([]);
  });

  it("an unknown kind changes nothing", async () => {
    const res = await act(ADMIN, "plain", "troop_leader", "gan");
    expect(res.status).toBe(303);
    expect(await kinds(id.plain as number)).toEqual([]);
  });
});
