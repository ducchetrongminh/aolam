import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GUIDE } from "../src/guide-content";
import { expectNoPii } from "./ai-pii";
import { FakeAi, loginAs, tool } from "./fake-ai";
import { connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// T9: R1, W1-W3, B3, P3 for group unit_info, and get_guide.
let owner: pg.Client;
let unit: number;
let token: string;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});
async function connectAs(email: string, scope: Record<string, string> = { unit_info: "write" }) {
  return (await (await new FakeAi().register()).connect(await loginAs(email), unit, scope as never))
    .access_token;
}
const pv = (a: Record<string, unknown>, t = token) => tool(t, "preview_unit_info_change", a);
const cf = (id: string, a: Record<string, unknown>, t = token) =>
  tool(t, "confirm_unit_info_change", { preview_id: id, ...a });
const stored = async () => (await owner.query(`select * from unit where id = $1`, [unit])).rows[0];

beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unit, "boss@example.com", { admin: true });
  token = await connectAs("boss@example.com");
});

describe("get_unit (R1, P6)", () => {
  it("returns the readable columns, never the join token or terms email", async () => {
    const r = await tool(token, "get_unit");
    expect(r.body).toMatchObject({
      id: unit,
      name: "Chùa A",
      temple_name: "Chùa Test",
      temple_address: "1 Test",
    });
    const u = await stored();
    expect(r.raw).not.toContain(u.join_token);
    expect(r.raw).not.toContain("x@example.com");
    expect(Object.keys(r.body).sort()).toEqual(
      [
        "commune",
        "id",
        "intro",
        "meeting_weekday",
        "meeting_weekday_label",
        "name",
        "temple_address",
        "temple_name",
      ].sort(),
    );
    expectNoPii(r.raw);
  });
});

describe("update_unit (W1-W3, B3)", () => {
  const a = { action: "update_unit", name: "Chùa Mới", meeting_weekday: 6, intro: "" };
  it("W1/W2: preview writes nothing; confirm writes exactly the changes, once", async () => {
    const before = await stored();
    const p = await pv(a);
    expect(p.body.changes.map((c: { field: string }) => c.field).sort()).toEqual(
      ["intro", "meeting_weekday", "name"].sort(),
    );
    expect(await stored()).toEqual(before);
    await cf(p.body.preview_id, a);
    expect(await stored()).toMatchObject({
      name: "Chùa Mới",
      meeting_weekday: 6,
      intro: "",
      temple_name: "Chùa Test",
    });
    expect((await cf(p.body.preview_id, a)).isError).toBe(true);
  });
  it("W3: the web's validation messages", async () => {
    const r = await pv({ action: "update_unit", name: "   ", intro: "x".repeat(121) });
    expect(r.body.errors).toEqual([
      { field: "name", message: "Hãy nhập tên đơn vị." },
      { field: "intro", message: "Giới thiệu dài quá 120 ký tự. Hãy rút ngắn." },
    ]);
  });
  it("W2: changed between preview and confirm is refused", async () => {
    const p = await pv(a);
    await owner.query(`update unit set name = 'Khác' where id = $1`, [unit]);
    expect((await cf(p.body.preview_id, a)).isError).toBe(true);
  });
  it("B3/P3: managers only; a plain Huynh trưởng can read but not write", async () => {
    await seedLeader(owner, unit, "plain@example.com");
    const t = await connectAs("plain@example.com");
    const r = await pv(a, t);
    expect(r.isError).toBe(true);
    expect(r.body.message).toContain("Thường vụ");
    expect((await tool(t, "get_unit")).isError).toBe(false);
    expect((await stored()).name).toBe("Chùa A");
  });
  it("audit has group and action only", async () => {
    await cf((await pv(a)).body.preview_id, a);
    expect((await owner.query(`select tool_group, action, affected from ai_audit`)).rows).toEqual([
      { tool_group: "unit_info", action: "update_unit", affected: 1 },
    ]);
  });
});

describe("get_guide", () => {
  it("is a reference tool: works with an empty scope", async () => {
    const empty = await connectAs("boss@example.com", { members: "read" });
    await owner.query(`update ai_connection set scope = '{}'`);
    const list = await tool(empty, "get_guide");
    expect(list.body.articles).toHaveLength(GUIDE.length);
    const one = await tool(empty, "get_guide", { slug: GUIDE[0]?.slug });
    expect(one.body.title).toBe(GUIDE[0]?.title);
    expect(one.body.steps.length).toBeGreaterThan(0);
    expect((await tool(empty, "get_guide", { slug: "khong-co" })).isError).toBe(true);
  });
});
