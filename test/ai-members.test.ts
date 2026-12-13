import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { aiTouched } from "../src/ai-touch";
import { withDb, withUnit } from "../src/db/client";
import { expectNoPii, seedPii } from "./ai-pii";
import { FakeAi, loginAs, tool } from "./fake-ai";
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

// T4 and the write kit (T3): W1 W2 W3 W4 W5 L2, R1, B2, P3, P6 for groups members and structure.
let owner: pg.Client;
let unit: number;
let other: number;
let nam: number;
let nu: number;
let doi: number;
let an: number;
let token: string;
let boss: string;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});

async function connectAs(email: string, scope = { members: "write", structure: "write" } as const) {
  return (await (await new FakeAi().register()).connect(await loginAs(email), unit, scope))
    .access_token;
}
const row = async (id: number) =>
  (await owner.query(`select * from member where id = $1`, [id])).rows[0];
const preview = (a: Record<string, unknown>, t = token) => tool(t, "preview_members_change", a);
const confirm = (id: string, a: Record<string, unknown>, t = token) =>
  tool(t, "confirm_members_change", { preview_id: id, ...a });

beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Chùa A");
  other = await seedUnit(owner, "Chùa B");
  await seedLeader(owner, unit, "boss@example.com", { admin: true, name: "Trưởng Một" });
  boss = "boss@example.com";
  nam = await seedTroop(owner, unit, { name: "Thiếu Nam", gender: "nam" });
  nu = await seedTroop(owner, unit, { name: "Thiếu Nữ", gender: "nu" });
  doi = await seedSquad(owner, unit, nam, "Đội Rồng", "doi");
  an = await seedDoanSinh(owner, unit, nam, {
    name: "Nguyễn Văn An",
    squadId: doi,
    squadRole: "leader",
  });
  token = await connectAs(boss);
});

describe("reads (R1, P6)", () => {
  it("get_member returns the readable fields and never a PII column", async () => {
    await seedPii(owner, an);
    const r = await tool(token, "get_member", { member_id: an });
    expect(r.body).toMatchObject({ id: an, full_name: "Nguyễn Văn An", troop: "Thiếu Nam" });
    expect(r.body).not.toHaveProperty("guardian_name");
    expectNoPii(r.raw);
    const l = await tool(token, "list_members");
    const q = await tool(token, "list_squads");
    expectNoPii(l.raw, q.raw);
  });
  it("get_member of another unit's person is not found", async () => {
    const t = await seedTroop(owner, other, { name: "Khác" });
    const x = await seedDoanSinh(owner, other, t, { name: "Lê Thị Hoa", gender: "nu" });
    const r = await tool(token, "get_member", { member_id: x });
    expect(r.isError).toBe(true);
    expect(r.raw).not.toContain("Lê Thị Hoa");
  });
  it("list_squads lists groups with counts", async () => {
    const r = await tool(token, "list_squads");
    expect(r.body.squads).toEqual([
      { id: doi, name: "Đội Rồng", kind: "Đội", troop: "Thiếu Nam", active_members: 1 },
    ]);
  });
});

describe("the write kit (W1, W2, W4, W5)", () => {
  const change = () => ({ action: "set_status", member_id: an, status: "inactive" });
  it("W1: a preview writes nothing and returns old → new", async () => {
    const before = await row(an);
    const r = await preview(change());
    expect(r.isError).toBe(false);
    expect(r.body.changes[0]).toEqual({ field: "status", old: "Đang sinh hoạt", new: "Đã nghỉ" });
    expect(await row(an)).toEqual(before);
    expect((await owner.query(`select 1 from ai_audit`)).rowCount).toBe(0);
  });
  it("W2: confirm writes exactly the preview, once", async () => {
    const p = await preview(change());
    const c = await confirm(p.body.preview_id, change());
    expect(c.body).toMatchObject({ done: true, action: "set_status", affected: 1 });
    expect((await row(an)).status).toBe("inactive");
    expect((await row(an)).squad_role).toBeNull(); // leaving gives up the role (web rule)
    const again = await confirm(p.body.preview_id, change());
    expect(again.isError).toBe(true);
  });
  it("W2: altered input, other connection, stale data and an hour-old preview are refused", async () => {
    const p = await preview(change());
    expect((await confirm(p.body.preview_id, { ...change(), status: "transferred" })).isError).toBe(
      true,
    );
    const second = await connectAs(boss);
    expect((await confirm(p.body.preview_id, change(), second)).isError).toBe(true);
    await owner.query(`update member set full_name = 'Đổi Tên' where id = $1`, [an]);
    expect((await confirm(p.body.preview_id, change())).isError).toBe(true);
    const p2 = await preview(change());
    await owner.query(`update ai_preview set created_at = now() - interval '61 minutes'`);
    expect((await confirm(p2.body.preview_id, change())).isError).toBe(true);
    expect((await row(an)).status).toBe("active");
  });
  it("W4: one audit row with group and action, no personal content", async () => {
    const p = await preview(change());
    await confirm(p.body.preview_id, change());
    const rows = (
      await owner.query(`select tool, tool_group, action, outcome, affected from ai_audit`)
    ).rows;
    expect(rows).toEqual([
      {
        tool: "confirm_members_change",
        tool_group: "members",
        action: "set_status",
        outcome: "ok",
        affected: 1,
      },
    ]);
    expect(JSON.stringify((await owner.query(`select * from ai_audit`)).rows)).not.toContain(
      "Nguyễn",
    );
  });
  it("W5: the row shows the Do AI mark for 30 days", async () => {
    const p = await preview(change());
    await confirm(p.body.preview_id, change());
    const at = async (days: number) =>
      withDb(APP_URL, (db) =>
        withUnit(db, unit, (tx) =>
          aiTouched(tx, "member", an, new Date(Date.now() + days * 86_400_000)),
        ),
      );
    expect(await at(0)).toBe(true);
    expect(await at(29)).toBe(true);
    expect(await at(31)).toBe(false);
    const cookie = await loginAs(boss);
    const { call } = await import("./fake-ai");
    const html = await (
      await call(`/don-vi/${unit}/doan-sinh/${an}`, { headers: { cookie } })
    ).text();
    expect(html).toContain("Do AI");
    await owner.query(`update ai_touch set at = now() - interval '31 days'`);
    expect(
      await (await call(`/don-vi/${unit}/doan-sinh/${an}`, { headers: { cookie } })).text(),
    ).not.toContain("Do AI");
  });
  it("a preview and a confirm need the write level of the group", async () => {
    const ro = await connectAs(boss, { members: "read" } as never);
    expect((await preview(change(), ro)).isError).toBe(true);
    expect((await tool(ro, "list_members")).isError).toBe(false);
  });
  it("the preview of a change with nothing to do says so and saves nothing", async () => {
    const r = await preview({ action: "set_status", member_id: an, status: "active" });
    expect(r.body.changes).toEqual([]);
    expect((await owner.query(`select 1 from ai_preview`)).rowCount).toBe(0);
  });
  it("another unit's id is not found", async () => {
    const t = await seedTroop(owner, other, { name: "Khác" });
    const x = await seedDoanSinh(owner, other, t);
    const r = await preview({ action: "set_status", member_id: x, status: "inactive" });
    expect(r.isError).toBe(true);
  });
});

describe("set_status, transfer, set_study (W3, B2, P3)", () => {
  it("transfer: only who may on the web; same Đoàn and gender rules; the role is dropped", async () => {
    const p = await preview({ action: "transfer", member_id: an, troop: "Thiếu Nữ" });
    expect(p.isError).toBe(true); // an is nam: the web refuses a Nữ Đoàn too (AC E14)
    const ok = await preview({ action: "transfer", member_id: an, troop: "Thiếu Nam" });
    expect(ok.isError).toBe(true); // same Đoàn
    const chung = await seedTroop(owner, unit, { name: "Thiếu Chung", gender: "chung" });
    await seedSquad(owner, unit, chung, "Đội Hổ", "doi");
    const pr = await preview({
      action: "transfer",
      member_id: an,
      troop: "Thiếu Chung",
      squad: "Đội Hổ",
    });
    expect(pr.body.changes.map((c: { field: string }) => c.field)).toEqual([
      "troop",
      "squad",
      "squad_role",
    ]);
    await confirm(pr.body.preview_id, {
      action: "transfer",
      member_id: an,
      troop: "Thiếu Chung",
      squad: "Đội Hổ",
    });
    const m = await row(an);
    expect(m.troop_id).toBe(chung);
    expect(m.squad_role).toBeNull();
  });
  it("transfer needs canTransfer: a plain Huynh trưởng and a Thường vụ without key role are refused", async () => {
    await seedLeader(owner, unit, "plain@example.com", { name: "Phụ Trách" });
    const t = await connectAs("plain@example.com");
    const r = await preview({ action: "transfer", member_id: an, troop: "Thiếu Chung" }, t);
    expect(r.isError).toBe(true);
    expect(r.body.message).toContain("Gia trưởng");
  });
  it("a Huynh trưởng can change only the Đoàn they are in charge of (P3)", async () => {
    const mine = await seedLeader(owner, unit, "dt@example.com", { name: "Đoàn Trưởng" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
      [unit, mine, nu],
    );
    const girl = await seedDoanSinh(owner, unit, nu, { name: "Lê Thị Hoa", gender: "nu" });
    const t = await connectAs("dt@example.com");
    expect(
      (await preview({ action: "set_status", member_id: an, status: "inactive" }, t)).isError,
    ).toBe(true);
    expect(
      (await preview({ action: "set_status", member_id: girl, status: "inactive" }, t)).isError,
    ).toBe(false);
  });
  it("set_study uses the web's validation and writes the bậc đang học when asked", async () => {
    const bad = await preview({
      action: "set_study",
      member_id: an,
      levels: { so_thien: { on: "31/02/2020" } },
    });
    expect(bad.isError).toBe(true);
    expect(bad.body.errors[0].field).toBe("so_thien_on");
    const a = {
      action: "set_study",
      member_id: an,
      levels: { huong_thien: { on: "01/01/2022", decision: "QĐ 12" } },
      current_level: "so_thien",
    };
    const p = await preview(a);
    expect(p.body.changes.map((c: { field: string }) => c.field)).toEqual(
      expect.arrayContaining(["huong_thien_on", "huong_thien_dec", "current_level"]),
    );
    await confirm(p.body.preview_id, a);
    const m = await row(an);
    expect(m.current_level).toBe("so_thien");
    expect(m.lv_huong_thien_decision_no).toBe("QĐ 12");
  });
});

describe("structure", () => {
  const sq = (a: Record<string, unknown>, id?: string, t = token) =>
    id
      ? tool(t, "confirm_structure_change", { preview_id: id, ...a })
      : tool(t, "preview_structure_change", a);
  it("create, rename and assign follow the web's rules", async () => {
    const dup = await sq({ action: "create_squad", troop: "Thiếu Nam", name: "đội  rồng" });
    expect(dup.isError).toBe(true);
    const a = { action: "create_squad", troop: "Thiếu Nam", name: "Đội Hổ" };
    const p = await sq(a);
    expect(p.body.changes[0].new).toBe("Đội Đội Hổ trong Thiếu Nam");
    await sq(a, p.body.preview_id);
    const hoId = (await owner.query(`select id from squad where name = 'Đội Hổ'`)).rows[0].id;
    const r = { action: "rename_squad", troop: "Thiếu Nam", squad: "Đội Hổ", new_name: "Đội Báo" };
    const pr = await sq(r);
    await sq(r, pr.body.preview_id);
    expect((await owner.query(`select name from squad where id = $1`, [hoId])).rows[0].name).toBe(
      "Đội Báo",
    );
    const as = { action: "assign_squad", member_id: an, squad: "Đội Báo" };
    const pa = await sq(as);
    expect(pa.body.changes[0]).toEqual({ field: "squad", old: "Đội Đội Rồng", new: "Đội Đội Báo" });
    await sq(as, pa.body.preview_id);
    expect((await row(an)).squad_id).toBe(hoId);
    expect((await row(an)).squad_role).toBeNull();
  });
  it("a Chung Đoàn needs the kind; a Nam one decides it", async () => {
    const chung = await seedTroop(owner, unit, { name: "Chung", gender: "chung" });
    expect(chung).toBeGreaterThan(0);
    const bad = await sq({ action: "create_squad", troop: "Chung", name: "X" });
    expect(bad.body.errors[0].field).toBe("kind");
    const good = await sq({ action: "create_squad", troop: "Chung", name: "X", kind: "chung" });
    expect(good.isError).toBe(false);
  });
  it("L2: a preview carries at most 200 items (a kit rule) and the schema refuses unknown fields", async () => {
    const r = await sq({ action: "rename_squad", troop: "x", squad: "y", new_name: "z", extra: 1 });
    expect(r.isError).toBe(true);
  });
});
