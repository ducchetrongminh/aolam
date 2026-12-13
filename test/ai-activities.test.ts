import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { expectNoPii, seedPii } from "./ai-pii";
import { call, FakeAi, loginAs, tool } from "./fake-ai";
import {
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// T7: R1, W1–W5, A3 (spec 012 rules), P3, P6, L2.
let owner: pg.Client;
let unit: number;
let other: number;
let an: number;
let binh: number;
let boss: number;
let gone: number;
let token: string;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});

const connectAs = async (email: string, scope: Record<string, string> = { activities: "write" }) =>
  (await (await new FakeAi().register()).connect(await loginAs(email), unit, scope as never))
    .access_token;
const prev = (a: Record<string, unknown>, t = token) => tool(t, "preview_activities_change", a);
const conf = (id: string, a: Record<string, unknown>, t = token) =>
  tool(t, "confirm_activities_change", { preview_id: id, ...a });
const acts = async () => (await owner.query(`select * from activity order by id`)).rows;
const people = async (id: number) =>
  (
    await owner.query(
      `select member_id from activity_attendee where activity_id = $1 order by member_id`,
      [id],
    )
  ).rows.map((r) => r.member_id);

beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Chùa A");
  other = await seedUnit(owner, "Chùa B");
  boss = await seedLeader(owner, unit, "boss@example.com", { admin: true, name: "Trưởng Một" });
  await seedLeader(owner, unit, "plain@example.com", { name: "Phụ Trách Thường" });
  const nam = await seedTroop(owner, unit, { name: "Thiếu Nam", gender: "nam" });
  an = await seedDoanSinh(owner, unit, nam, { name: "Nguyễn Văn An" });
  binh = await seedDoanSinh(owner, unit, nam, { name: "Trần Văn Bình" });
  gone = await seedDoanSinh(owner, unit, nam, { name: "Cũ Nghỉ", status: "inactive" });
  token = await connectAs("boss@example.com");
});

const camp = {
  action: "create_activity",
  name: "Trại hè",
  kind: "camp",
  starts_on: "10/07/2026",
  ends_on: "13/07/2026",
  place: "Chùa A",
};
async function made(a: Record<string, unknown> = camp) {
  const p = await prev(a);
  await conf(p.body.preview_id, a);
  return (await acts()).at(-1);
}

describe("reads (R1, P6)", () => {
  it("list_activities matches the page's order, filters and paging", async () => {
    await owner.query(
      `insert into activity (unit_id, name, kind, starts_on) values
       ($1, 'Lễ Phật Đản', 'ceremony', '2026-05-30'), ($1, 'Trại hè', 'camp', '2026-07-10'), ($1, 'Khóa tu 2025', 'retreat', '2025-03-01')`,
      [unit],
    );
    const all = await tool(token, "list_activities");
    expect(all.body.total).toBe(3);
    expect(all.body.activities.map((a: { name: string }) => a.name)).toEqual([
      "Trại hè",
      "Lễ Phật Đản",
      "Khóa tu 2025",
    ]);
    expect((await tool(token, "list_activities", { year: 2026 })).body.total).toBe(2);
    expect((await tool(token, "list_activities", { kind: "camp" })).body.total).toBe(1);
    const page = await tool(token, "list_activities", { limit: 1, offset: 1 });
    expect(page.body.activities.map((a: { name: string }) => a.name)).toEqual(["Lễ Phật Đản"]);
    expect((await tool(token, "list_activities", { limit: 101 })).isError).toBe(true);
  });
  it("get_activity lists who attended and who can be added; no PII", async () => {
    await seedPii(owner, an);
    const a = await made();
    const r = await tool(token, "get_activity", { activity_id: a.id });
    expect(r.body).toMatchObject({ name: "Trại hè", kind: "camp", guests: 0, attendees: [] });
    const names = r.body.can_add.map((p: { name: string }) => p.name);
    expect(names).toEqual(expect.arrayContaining(["Nguyễn Văn An", "Trần Văn Bình", "Trưởng Một"]));
    expect(names).not.toContain("Cũ Nghỉ"); // not active, not on the record
    expectNoPii(r.raw, (await tool(token, "list_activities")).raw);
  });
  it("another unit's activity is not found", async () => {
    const { rows } = await owner.query(
      `insert into activity (unit_id, name, kind, starts_on) values ($1, 'Khác', 'camp', '2026-01-01') returning id`,
      [other],
    );
    expect((await tool(token, "get_activity", { activity_id: rows[0].id })).isError).toBe(true);
  });
});

describe("create and update (A3, W1–W5)", () => {
  it("W1: a preview writes nothing", async () => {
    const p = await prev(camp);
    expect(p.isError).toBe(false);
    expect(p.body.changes[0].new).toMatchObject({
      name: "Trại hè",
      kind: "Trại",
      ends_on: "2026-07-13",
    });
    expect(await acts()).toEqual([]);
  });
  it("A3: the web's validation, all errors together, with its messages", async () => {
    const r = await prev({
      action: "create_activity",
      name: "",
      kind: "camp",
      starts_on: "31/02/2026",
      ends_on: "x",
    });
    expect(r.isError).toBe(true);
    const f = Object.fromEntries(
      r.body.errors.map((e: { field: string; message: string }) => [e.field, e.message]),
    );
    expect(f.name).toBe("Nhập tên hoạt động.");
    expect(f.startsOn).toContain("Ngày không hợp lệ");
    expect(f.endsOn).toContain("Ngày không hợp lệ");
    const back = await prev({ ...camp, ends_on: "01/07/2026" });
    expect(back.body.errors[0].message).toBe("Ngày kết thúc không được trước ngày bắt đầu.");
    expect(
      (await prev({ action: "create_activity", kind: "camp", starts_on: "10/07/2026" })).isError,
    ).toBe(true);
  });
  it("W2/W3: confirm creates exactly the preview, once; same-day end equals blank", async () => {
    const a = { ...camp, ends_on: "10/07/2026" };
    const p = await prev(a);
    const c = await conf(p.body.preview_id, a);
    expect(c.body).toMatchObject({ done: true, affected: 1 });
    const row = (await acts())[0];
    expect(row).toMatchObject({ name: "Trại hè", kind: "camp", created_by: boss });
    expect(row.ends_on).toBeNull();
    expect((await conf(p.body.preview_id, a)).isError).toBe(true);
    expect(await acts()).toHaveLength(1);
  });
  it("W2: altered input and a stale preview are refused", async () => {
    const row = await made();
    const a = { action: "update_activity", activity_id: row.id, place: "Chùa B" };
    const p = await prev(a);
    expect((await conf(p.body.preview_id, { ...a, place: "Chùa C" })).isError).toBe(true);
    await owner.query(`update activity set place = 'Đổi' where id = $1`, [row.id]);
    expect((await conf(p.body.preview_id, a)).isError).toBe(true);
  });
  it("update: only the fields sent change; the preview shows old → new; nothing to do says so", async () => {
    const row = await made();
    const a = {
      action: "update_activity",
      activity_id: row.id,
      place: "Chùa B",
      note: "Mang áo lam",
    };
    const p = await prev(a);
    expect(p.body.changes).toEqual([
      { field: "place", old: "Chùa A", new: "Chùa B" },
      { field: "note", old: "(trống)", new: "Mang áo lam" },
    ]);
    await conf(p.body.preview_id, a);
    expect((await acts())[0]).toMatchObject({
      name: "Trại hè",
      place: "Chùa B",
      note: "Mang áo lam",
    });
    const same = await prev({ action: "update_activity", activity_id: row.id, place: "Chùa B" });
    expect(same.body.changes).toEqual([]);
    expect(
      (await prev({ action: "update_activity", activity_id: 999_999_999, place: "x" })).isError,
    ).toBe(true);
  });
  it("W4: audit has group, action and a count, no name", async () => {
    await made();
    const rows = (
      await owner.query(`select tool, tool_group, action, outcome, affected from ai_audit`)
    ).rows;
    expect(rows).toEqual([
      {
        tool: "confirm_activities_change",
        tool_group: "activities",
        action: "create_activity",
        outcome: "ok",
        affected: 1,
      },
    ]);
    expect(JSON.stringify((await owner.query(`select * from ai_audit`)).rows)).not.toContain(
      "Trại",
    );
  });
  it("W5: the new activity shows the Do AI mark on its page", async () => {
    const row = await made();
    const cookie = await loginAs("boss@example.com");
    const html = await (
      await call(`/don-vi/${unit}/hoat-dong/${row.id}`, { headers: { cookie } })
    ).text();
    expect(html).toContain("Do AI");
    await owner.query(`update ai_touch set at = now() - interval '31 days'`);
    expect(
      await (await call(`/don-vi/${unit}/hoat-dong/${row.id}`, { headers: { cookie } })).text(),
    ).not.toContain("Do AI");
  });
  it("P3: any Huynh trưởng may create and edit (as on the web); no tool deletes", async () => {
    const t = await connectAs("plain@example.com");
    const p = await prev(camp, t);
    expect(p.isError).toBe(false);
    expect((await conf(p.body.preview_id, camp, t)).isError).toBe(false);
    const names = (await tool(t, "describe_schema")).raw;
    expect(names).not.toContain("delete_activity");
  });
  it("a read-only connection cannot preview a write", async () => {
    const t = await connectAs("boss@example.com", { activities: "read" });
    expect((await prev(camp, t)).isError).toBe(true);
    expect((await tool(t, "list_activities")).isError).toBe(false);
  });
});

describe("set_activity_roll_call (A3, W2, L2)", () => {
  const roll = (id: number, o: Record<string, unknown>) => ({
    action: "set_activity_roll_call",
    activity_id: id,
    ...o,
  });
  it("adds attendees and guests; the preview names them; confirm writes the Đoàn at saving", async () => {
    const row = await made();
    const a = roll(row.id, { add: [an, binh, boss], guests: 4 });
    const p = await prev(a);
    expect(p.body.changes.map((c: { name?: string; field?: string }) => c.name ?? c.field)).toEqual(
      expect.arrayContaining(["Nguyễn Văn An", "Trần Văn Bình", "Trưởng Một", "guests"]),
    );
    expect(await people(row.id)).toEqual([]);
    const c = await conf(p.body.preview_id, a);
    expect(c.body.affected).toBe(3);
    expect(await people(row.id)).toEqual([an, binh, boss].sort((x, y) => x - y));
    const saved = (await acts())[0];
    expect(saved.guests).toBe(4);
    expect(saved.attendance_saved_by).toBe(boss);
    const att = (await owner.query(`select member_id, troop_id from activity_attendee`)).rows;
    expect(att.find((r) => r.member_id === boss).troop_id).toBeNull();
    expect(att.find((r) => r.member_id === an).troop_id).not.toBeNull();
  });
  it("remove, and a re-save is flagged as an overwrite of a recorded activity", async () => {
    const row = await made();
    const a = roll(row.id, { add: [an, binh] });
    await conf((await prev(a)).body.preview_id, a);
    const b = roll(row.id, { remove: [binh] });
    const p = await prev(b);
    expect(p.body.changes[0]).toMatchObject({ overwrites: true });
    await conf(p.body.preview_id, b);
    expect(await people(row.id)).toEqual([an]);
  });
  it("A3: someone not listed (inactive and not on the record, another unit) is refused per row", async () => {
    const row = await made();
    const t = await seedTroop(owner, other, { name: "Khác" });
    const x = await seedDoanSinh(owner, other, t);
    const r = await prev(roll(row.id, { add: [an, gone, x], remove: [999_999_999] }));
    expect(r.isError).toBe(true);
    expect(r.body.errors).toEqual([
      expect.objectContaining({ field: "add", row: 1 }),
      expect.objectContaining({ field: "add", row: 2 }),
      expect.objectContaining({ field: "remove", row: 0 }),
    ]);
    expect(await people(row.id)).toEqual([]);
  });
  it("someone on the old record stays listed after they leave; nothing to change says so", async () => {
    const row = await made();
    const a = roll(row.id, { add: [an] });
    await conf((await prev(a)).body.preview_id, a);
    await owner.query(`update member set status = 'inactive' where id = $1`, [an]);
    const g = await tool(token, "get_activity", { activity_id: row.id });
    expect(g.body.attendees).toEqual([expect.objectContaining({ member_id: an, note: "Đã nghỉ" })]);
    expect((await prev(roll(row.id, {}))).isError).toBe(true);
    expect((await prev(roll(row.id, { add: [an] }))).body.changes).toEqual([]);
  });
  it("W2: the web saving meanwhile makes the confirm ask for a new preview", async () => {
    const row = await made();
    const a = roll(row.id, { add: [an] });
    const p = await prev(a);
    await owner.query(
      `update activity set guests = 2, attendance_saved_at = now(), attendance_saved_by = $2 where id = $1`,
      [row.id, boss],
    );
    expect((await conf(p.body.preview_id, a)).isError).toBe(true);
    expect(await people(row.id)).toEqual([]);
  });
  it("L2: more than 200 ids in one call are refused; guests are capped at 9999", async () => {
    const row = await made();
    const many = Array.from({ length: 201 }, (_, i) => i + 1);
    expect((await prev(roll(row.id, { add: many }))).isError).toBe(true);
    expect((await prev(roll(row.id, { guests: 10_000 }))).isError).toBe(true);
  });
  it("P6: previews carry no PII", async () => {
    const row = await made();
    await seedPii(owner, an);
    expectNoPii((await prev(roll(row.id, { add: [an] }))).raw);
  });
});
