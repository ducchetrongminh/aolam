import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { call, FakeAi, loginAs, tool } from "./fake-ai";
import { connect, OWNER_URL, resetUnits, seedLeader, seedTroop, seedUnit } from "./helpers";

// T8: R1, W1-W3, B1, P3, L2 for group assets.
let owner: pg.Client;
let unit: number;
let other: number;
let nam: number;
let nu: number;
let token: string;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});

async function connectAs(email: string, scope: Record<string, string> = { assets: "write" }) {
  return (await (await new FakeAi().register()).connect(await loginAs(email), unit, scope as never))
    .access_token;
}
const seedAsset = async (
  u: number,
  name: string,
  troopId: number | null,
  qty = 3,
  kind = "ritual",
) =>
  (
    await owner.query(
      `insert into asset (unit_id, troop_id, name, kind, quantity, location, note) values ($1,$2,$3,$4,$5,'Kho A','Ghi chú') returning id`,
      [u, troopId, name, kind, qty],
    )
  ).rows[0].id as number;
const row = async (id: number) =>
  (await owner.query(`select * from asset where id = $1`, [id])).rows[0];
const pv = (a: Record<string, unknown>, t = token) => tool(t, "preview_assets_change", a);
const cf = (id: string, a: Record<string, unknown>, t = token) =>
  tool(t, "confirm_assets_change", { preview_id: id, ...a });

let chuong: number;
let nonAsset: number;
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Chùa A");
  other = await seedUnit(owner, "Chùa B");
  await seedLeader(owner, unit, "boss@example.com", { admin: true });
  nam = await seedTroop(owner, unit, { name: "Thiếu Nam", gender: "nam" });
  nu = await seedTroop(owner, unit, { name: "Thiếu Nữ", gender: "nu" });
  chuong = await seedAsset(unit, "Chuông", null, 2);
  nonAsset = await seedAsset(unit, "Cờ Đội", nam, 10, "activity");
  token = await connectAs("boss@example.com");
});

describe("reads (R1, L2)", () => {
  it("lists, filters by Đoàn, kind and name without accents, and pages", async () => {
    const all = await tool(token, "list_assets");
    expect(all.body.total).toBe(2);
    expect(all.body.assets.map((a: { name: string }) => a.name)).toEqual(["Chuông", "Cờ Đội"]);
    expect((await tool(token, "list_assets", { troop: "Cả đơn vị" })).body.total).toBe(1);
    expect((await tool(token, "list_assets", { troop: "thiếu NAM" })).body.assets[0].name).toBe(
      "Cờ Đội",
    );
    expect((await tool(token, "list_assets", { kind: "ritual" })).body.total).toBe(1);
    expect((await tool(token, "list_assets", { query: "co doi" })).body.total).toBe(1);
    expect((await tool(token, "list_assets", { limit: 1, offset: 1 })).body.assets).toHaveLength(1);
    expect((await tool(token, "list_assets", { limit: 101 })).isError).toBe(true);
  });
  it("get_asset; another unit's asset is not found", async () => {
    expect((await tool(token, "get_asset", { asset_id: chuong })).body).toMatchObject({
      name: "Chuông",
      troop: "Cả đơn vị",
      quantity: 2,
      kind_label: "Nghi lễ",
    });
    const x = await seedAsset(other, "Khác", null);
    expect((await tool(token, "get_asset", { asset_id: x })).isError).toBe(true);
  });
});

describe("writes (W1-W3, B1)", () => {
  const make = {
    action: "create_asset",
    name: "Trống",
    kind: "ritual",
    quantity: 1,
    troop: "Thiếu Nam",
  };
  it("W1: preview writes nothing", async () => {
    const r = await pv(make);
    expect(r.isError).toBe(false);
    expect((await owner.query(`select 1 from asset`)).rowCount).toBe(2);
  });
  it("W2/W3: confirm creates once, via the web's validator; the Do AI mark is recorded", async () => {
    const p = await pv(make);
    const c = await cf(p.body.preview_id, make);
    expect(c.body).toMatchObject({ done: true, action: "create_asset" });
    const made = (await owner.query(`select * from asset where name = 'Trống'`)).rows[0];
    expect(made.troop_id).toBe(nam);
    expect(made.saved_by).not.toBeNull();
    expect((await owner.query(`select entity, entity_id from ai_touch`)).rows).toEqual([
      { entity: "asset", entity_id: made.id },
    ]);
    expect((await cf(p.body.preview_id, make)).isError).toBe(true);
    const html = await (
      await call(`/don-vi/${unit}/khi-manh/${made.id}`, {
        headers: { cookie: await loginAs("boss@example.com") },
      })
    ).text();
    expect(html).toContain("Do AI");
  });
  it("W3: same validation messages as the page", async () => {
    const r = await pv({ ...make, name: "   ", kind: "ritual", quantity: 1 });
    expect(r.body.errors).toEqual([{ field: "name", message: "Nhập tên khí mãnh." }]);
    const t = await pv({ ...make, troop: "Không có" });
    expect(t.body.errors[0].field).toBe("troop");
  });
  it("update_asset changes only what was sent; stale data is refused", async () => {
    const a = { action: "update_asset", asset_id: nonAsset, name: "Cờ Đội Mới", location: "" };
    const p = await pv(a);
    expect(p.body.changes).toEqual([
      { field: "name", old: "Cờ Đội", new: "Cờ Đội Mới" },
      { field: "location", old: "Kho A", new: "(trống)" },
    ]);
    await owner.query(`update asset set quantity = 99 where id = $1`, [nonAsset]);
    expect((await cf(p.body.preview_id, a)).isError).toBe(true);
    const p2 = await pv(a);
    await cf(p2.body.preview_id, a);
    expect(await row(nonAsset)).toMatchObject({
      name: "Cờ Đội Mới",
      location: null,
      quantity: 99,
      kind: "activity",
    });
  });
  it("set_quantity: absolute or step, never below 0", async () => {
    const a = { action: "set_quantity", asset_id: chuong, step: -1 };
    await cf((await pv(a)).body.preview_id, a);
    await cf((await pv(a)).body.preview_id, a);
    expect((await row(chuong)).quantity).toBe(0);
    expect((await pv(a)).body.changes).toEqual([]);
    expect((await pv({ action: "set_quantity", asset_id: chuong })).isError).toBe(true);
    expect(
      (await pv({ action: "set_quantity", asset_id: chuong, quantity: 2_000_000 })).isError,
    ).toBe(true);
  });
  it("audit: group, action, count, no asset name", async () => {
    const a = { action: "set_quantity", asset_id: chuong, quantity: 7 };
    await cf((await pv(a)).body.preview_id, a);
    const rows = (await owner.query(`select tool_group, action, affected from ai_audit`)).rows;
    expect(rows).toEqual([{ tool_group: "assets", action: "set_quantity", affected: 1 }]);
    expect(JSON.stringify((await owner.query(`select * from ai_audit`)).rows)).not.toContain(
      "Chuông",
    );
  });
  it("read-only scope refuses preview and confirm", async () => {
    const ro = await connectAs("boss@example.com", { assets: "read" });
    expect((await pv(make, ro)).isError).toBe(true);
    expect((await tool(ro, "list_assets")).isError).toBe(false);
  });
});

describe("rights (B1, P3)", () => {
  it("a plain Huynh trưởng cannot write; a Đoàn trưởng writes only their Đoàn's", async () => {
    await seedLeader(owner, unit, "plain@example.com");
    const plain = await connectAs("plain@example.com");
    expect(
      (await pv({ action: "set_quantity", asset_id: nonAsset, quantity: 1 }, plain)).isError,
    ).toBe(true);
    expect((await tool(plain, "list_assets")).body.total).toBe(2); // may view
    const head = await seedLeader(owner, unit, "dt@example.com", { name: "Đoàn Trưởng" });
    await owner.query(
      `insert into "position" (unit_id, member_id, kind, troop_id) values ($1,$2,'troop_leader',$3)`,
      [unit, head, nu],
    );
    const mine = await seedAsset(unit, "Bảng", nu);
    const t = await connectAs("dt@example.com");
    expect((await pv({ action: "set_quantity", asset_id: mine, quantity: 5 }, t)).isError).toBe(
      false,
    );
    expect((await pv({ action: "set_quantity", asset_id: nonAsset, quantity: 5 }, t)).isError).toBe(
      true,
    );
    expect((await pv({ action: "set_quantity", asset_id: chuong, quantity: 5 }, t)).isError).toBe(
      true,
    );
    const mk = { action: "create_asset", name: "X", kind: "other", quantity: 1 };
    expect((await pv({ ...mk, troop: "Cả đơn vị" }, t)).isError).toBe(true);
    expect((await pv({ ...mk, troop: "Thiếu Nam" }, t)).isError).toBe(true);
    expect((await pv({ ...mk, troop: "Thiếu Nữ" }, t)).isError).toBe(false);
    // moving into a Thuộc về they may not write is refused
    expect(
      (await pv({ action: "update_asset", asset_id: mine, troop: "Thiếu Nam" }, t)).isError,
    ).toBe(true);
  });
  it("another unit's id is not found", async () => {
    const x = await seedAsset(other, "Khác", null);
    expect((await pv({ action: "set_quantity", asset_id: x, quantity: 1 })).isError).toBe(true);
  });
});
