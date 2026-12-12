import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayVN } from "../src/member-rules";
import { addDays, defaultWeek } from "../src/week";
import { expectNoPii, seedPii } from "./ai-pii";
import { FakeAi, loginAs, type Tokens, tool } from "./fake-ai";
import {
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedTroop,
  seedUnit,
} from "./helpers";

// T6: R1, W1–W4, A1 (weekday rule, who may write, overwrite flagged, history kept), A2, P3, P6, L2.
let owner: pg.Client;
let unit: number;
let other: number;
let nam: number;
let nu: number;
let an: number;
let binh: number;
let hoa: number;
let lead: number;
let token: string;
const WEEK = defaultWeek(todayVN(), 7);
const OLD_WEEK = addDays(WEEK, -7);
const LATER = addDays(WEEK, 7);

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});

const connectAs = async (email: string, scope: Record<string, string> = { attendance: "write" }) =>
  (
    (await (
      await new FakeAi().register()
    ).connect(await loginAs(email), unit, scope as never)) as Tokens
  ).access_token;
const prev = (a: Record<string, unknown>, t = token) => tool(t, "preview_attendance_change", a);
const conf = (id: string, a: Record<string, unknown>, t = token) =>
  tool(t, "confirm_attendance_change", { preview_id: id, ...a });
const hcRows = async () =>
  (
    await owner.query(
      `select troop_id, enrolled, returning_present, new_present, huynh_truong_present
       from headcount where week_start = $1 order by troop_id nulls last`,
      [WEEK],
    )
  ).rows;
const marks = async (troop = nam, week = WEEK) =>
  (
    await owner.query(
      `select member_id, status from roll_call where week_start = $1 and troop_id = $2 order by member_id`,
      [week, troop],
    )
  ).rows;

beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Chùa A");
  other = await seedUnit(owner, "Chùa B");
  await seedLeader(owner, unit, "boss@example.com", { admin: true, name: "Trưởng Một" });
  lead = await seedLeader(owner, unit, "lead@example.com", { name: "Đoàn Trưởng Nam" });
  await seedLeader(owner, unit, "plain@example.com", { name: "Phụ Trách Thường" });
  nam = await seedTroop(owner, unit, { name: "Thiếu Nam", gender: "nam" });
  nu = await seedTroop(owner, unit, { name: "Thiếu Nữ", gender: "nu" });
  await owner.query(
    `insert into "position" (unit_id, member_id, kind, troop_id) values ($1, $2, 'troop_leader', $3)`,
    [unit, lead, nam],
  );
  an = await seedDoanSinh(owner, unit, nam, { name: "Nguyễn Văn An" });
  binh = await seedDoanSinh(owner, unit, nam, { name: "Trần Văn Bình" });
  hoa = await seedDoanSinh(owner, unit, nu, { name: "Lê Thị Hoa", gender: "nu" });
  token = await connectAs("boss@example.com");
});

describe("reads (R1, P6)", () => {
  it("get_week names the meeting day and what is saved", async () => {
    const r = await tool(token, "get_week");
    expect(r.body).toMatchObject({
      week_start: WEEK,
      meeting_weekday: "Chủ nhật",
      is_latest_week: true,
      headcount_saved: false,
    });
    expect(r.body.roll_calls).toEqual([
      { troop: "Thiếu Nam", saved: false },
      { troop: "Thiếu Nữ", saved: false },
    ]);
    expect((await tool(token, "get_week", { week: LATER })).isError).toBe(true);
    expect((await tool(token, "get_week", { week: "nope" })).isError).toBe(true);
  });
  it("get_roll_call lists who is on the Đoàn's roll and no PII", async () => {
    await seedPii(owner, an);
    const r = await tool(token, "get_roll_call", { troop: "Thiếu Nam" });
    expect(r.body.doan_sinh.map((p: { name: string }) => p.name)).toEqual([
      "Nguyễn Văn An",
      "Trần Văn Bình",
    ]);
    expect(r.body.huynh_truong.map((p: { name: string }) => p.name)).toEqual(["Đoàn Trưởng Nam"]);
    const h = await tool(token, "get_headcount");
    const hist = await tool(token, "get_attendance_history", { troop: "Thiếu Nam" });
    const hist2 = await tool(token, "get_attendance_history");
    const w = await tool(token, "get_week");
    expectNoPii(r.raw, h.raw, hist.raw, hist2.raw, w.raw);
  });
  it("another unit's Đoàn is not found; a Đoàn is found by name only in this unit", async () => {
    await seedTroop(owner, other, { name: "Thiếu Khác" });
    expect((await tool(token, "get_roll_call", { troop: "Thiếu Khác" })).isError).toBe(true);
  });
  it("history is paged and capped at 100", async () => {
    expect((await tool(token, "get_attendance_history", { limit: 101 })).isError).toBe(true);
    expect((await tool(token, "get_attendance_history", { limit: 2, offset: 1 })).isError).toBe(
      false,
    );
  });
  it("needs the attendance group", async () => {
    const t = await connectAs("boss@example.com", { members: "write" });
    expect((await tool(t, "get_week")).isError).toBe(true);
  });
});

describe("set_headcount (W1–W4, A1)", () => {
  const set = (rows: unknown[], week?: string) => ({
    action: "set_headcount",
    ...(week ? { week } : {}),
    rows,
  });
  it("W1: a preview writes nothing", async () => {
    const r = await prev(
      set([{ troop: "Thiếu Nam", returning_present: 8, new_present: 1, huynh_truong_present: 2 }]),
    );
    expect(r.isError).toBe(false);
    expect(r.body.changes[1]).toMatchObject({
      troop: "Thiếu Nam",
      overwrites: false,
      old: "chưa ghi",
    });
    expect(await hcRows()).toEqual([]);
  });
  it("W2/W3: confirm writes the week; enrolled defaults to the active count; other Đoàn rows stay", async () => {
    const a = set([
      { troop: "Thiếu Nam", returning_present: 8, new_present: 1, huynh_truong_present: 2 },
    ]);
    const p = await prev(a);
    const c = await conf(p.body.preview_id, a);
    expect(c.body).toMatchObject({ done: true, affected: 1 });
    expect(await hcRows()).toEqual([
      { troop_id: nam, enrolled: 2, returning_present: 8, new_present: 1, huynh_truong_present: 2 },
    ]);
    const b = set([{ troop: "Thiếu Nữ", returning_present: 1, huynh_truong_present: 1 }]);
    const p2 = await prev(b);
    await conf(p2.body.preview_id, b);
    expect((await hcRows()).map((r) => r.troop_id)).toEqual([nam, nu]);
    expect((await conf(p2.body.preview_id, b)).isError).toBe(true); // once only
  });
  it("A1: an overwrite is flagged, and keeps fields not sent", async () => {
    await owner.query(
      `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present)
       values ($1, $2, $3, $2, 20, 5, 1, 2)`,
      [unit, WEEK, nam],
    );
    const a = set([{ troop: "Thiếu Nam", new_present: 3 }]);
    const p = await prev(a);
    expect(p.body.changes[1]).toMatchObject({
      overwrites: true,
      old: { enrolled: 20, returning_present: 5, new_present: 1, huynh_truong_present: 2 },
      new: { enrolled: 20, returning_present: 5, new_present: 3, huynh_truong_present: 2 },
    });
    await conf(p.body.preview_id, a);
    expect((await hcRows())[0]).toMatchObject({ new_present: 3, enrolled: 20 });
  });
  it("Ban Thường vụ needs the present count", async () => {
    const bad = await prev(set([{ troop: "Ban Thường vụ", enrolled: 3 }]));
    expect(bad.isError).toBe(true);
    const a = set([{ troop: "Ban Thường vụ", enrolled: 3, huynh_truong_present: 2 }]);
    const p = await prev(a);
    await conf(p.body.preview_id, a);
    expect((await hcRows())[0]).toMatchObject({
      troop_id: null,
      enrolled: 3,
      huynh_truong_present: 2,
    });
  });
  it("A1: a later week, an unknown Đoàn, a duplicate and a bad count are refused row by row", async () => {
    expect(
      (await prev(set([{ troop: "Thiếu Nam", huynh_truong_present: 1 }], LATER))).isError,
    ).toBe(true);
    const r = await prev(
      set([
        { troop: "Không Có", huynh_truong_present: 1 },
        { troop: "Thiếu Nam", huynh_truong_present: 1 },
        { troop: "thiếu  nam", huynh_truong_present: 1 },
        { troop: "Thiếu Nữ" },
      ]),
    );
    expect(r.body.errors.map((e: { row: number }) => e.row)).toEqual([0, 2, 3]);
    expect((await prev(set([{ troop: "Thiếu Nam", new_present: 10_000 }]))).isError).toBe(true);
    expect((await prev(set([{ troop: "Thiếu Nam", new_present: -1 }]))).isError).toBe(true);
  });
  it("W2: a change by the web between preview and confirm asks for a new preview", async () => {
    const a = set([{ troop: "Thiếu Nam", returning_present: 8, huynh_truong_present: 1 }]);
    const p = await prev(a);
    await owner.query(
      `insert into headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present, new_present, huynh_truong_present)
       values ($1, $2, $3, $2, 9, 1, 1, 1)`,
      [unit, WEEK, nu],
    );
    expect((await conf(p.body.preview_id, a)).isError).toBe(true);
    expect((await hcRows()).map((r) => r.troop_id)).toEqual([nu]);
  });
  it("W4: one audit row with group and action, counts only", async () => {
    const a = set([{ troop: "Thiếu Nam", returning_present: 8, huynh_truong_present: 1 }]);
    const p = await prev(a);
    await conf(p.body.preview_id, a);
    const rows = (
      await owner.query(`select tool, tool_group, action, outcome, affected from ai_audit`)
    ).rows;
    expect(rows).toEqual([
      {
        tool: "confirm_attendance_change",
        tool_group: "attendance",
        action: "set_headcount",
        outcome: "ok",
        affected: 1,
      },
    ]);
  });
  it("any Huynh trưởng may write sĩ số (as on the web)", async () => {
    const t = await connectAs("plain@example.com");
    const a = set([{ troop: "Thiếu Nam", returning_present: 1, huynh_truong_present: 1 }]);
    const p = await prev(a, t);
    expect(p.isError).toBe(false);
    expect((await conf(p.body.preview_id, a, t)).isError).toBe(false);
  });
  it("read-only scope cannot preview", async () => {
    const t = await connectAs("boss@example.com", { attendance: "read" });
    expect((await prev(set([{ troop: "Thiếu Nam", huynh_truong_present: 1 }]), t)).isError).toBe(
      true,
    );
  });
});

describe("set_roll_call (A1, A2, P3, W2)", () => {
  const roll = (
    m: { member_id: number; status: string }[],
    week?: string,
    troop = "Thiếu Nam",
  ) => ({
    action: "set_roll_call",
    troop,
    ...(week ? { week } : {}),
    marks: m,
  });
  const all = () => [
    { member_id: lead, status: "present" },
    { member_id: an, status: "present" },
    { member_id: binh, status: "excused" },
  ];
  it("W1/W2: previews names and marks, writes only on confirm, once", async () => {
    const a = roll(all());
    const p = await prev(a);
    expect(p.body.changes).toHaveLength(3);
    expect(p.body.changes.find((c: { name: string }) => c.name === "Trần Văn Bình")).toMatchObject({
      old: "chưa chọn",
      new: "Vắng có phép",
      overwrites: false,
    });
    expect(await marks()).toEqual([]);
    await conf(p.body.preview_id, a);
    expect(await marks()).toHaveLength(3);
    expect((await conf(p.body.preview_id, a)).isError).toBe(true);
  });
  it("A1: everyone listed must have a mark; a partial save of a saved week keeps old marks and flags the overwrite", async () => {
    const miss = await prev(roll([{ member_id: an, status: "present" }]));
    expect(miss.isError).toBe(true);
    expect(miss.body.errors[0].message).toContain("còn 2 người chưa chọn");
    const a = roll(all());
    const p = await prev(a);
    await conf(p.body.preview_id, a);
    const b = roll([{ member_id: binh, status: "unexcused" }]);
    const p2 = await prev(b);
    expect(p2.body.changes).toEqual([
      {
        member_id: binh,
        name: "Trần Văn Bình",
        overwrites: true,
        old: "Vắng có phép",
        new: "Vắng không phép",
      },
    ]);
    await conf(p2.body.preview_id, b);
    expect((await marks()).find((m) => m.member_id === binh)?.status).toBe("unexcused");
    expect((await marks()).find((m) => m.member_id === an)?.status).toBe("present");
  });
  it("A2: a person outside the Đoàn is refused per row", async () => {
    const r = await prev(
      roll([
        ...all(),
        { member_id: hoa, status: "present" },
        { member_id: 999_999_999, status: "present" },
      ]),
    );
    expect(r.isError).toBe(true);
    expect(r.body.errors.map((e: { row: number }) => e.row)).toEqual([3, 4]);
    expect(await marks()).toEqual([]);
  });
  it("A1: a later week is refused; history is kept per week", async () => {
    expect((await prev(roll(all(), LATER))).isError).toBe(true);
    for (const w of [OLD_WEEK, WEEK]) {
      const a = roll(all(), w);
      const p = await prev(a);
      expect(p.isError).toBe(false);
      await conf(p.body.preview_id, a);
    }
    expect(await marks(nam, OLD_WEEK)).toHaveLength(3);
    expect(await marks(nam, WEEK)).toHaveLength(3);
    const h = await tool(token, "get_attendance_history", { troop: "Thiếu Nam" });
    expect(h.body.weeks.map((x: { week_start: string }) => x.week_start)).toEqual([WEEK, OLD_WEEK]);
  });
  it("A1/P3: only a manager or who is in charge of the Đoàn may mark it (same refusal as an unknown Đoàn)", async () => {
    const plain = await connectAs("plain@example.com");
    const r = await prev(roll(all()), plain);
    expect(r.isError).toBe(true);
    expect(r.body.message).toBe("Không tìm thấy Đoàn này trong đơn vị.");
    const mine = await connectAs("lead@example.com");
    expect((await prev(roll(all()), mine)).isError).toBe(false);
    // Thiếu Nữ is not the Đoàn trưởng's.
    expect(
      (await prev(roll([{ member_id: hoa, status: "present" }], undefined, "Thiếu Nữ"), mine))
        .isError,
    ).toBe(true);
  });
  it("W2: stale data (the web saved meanwhile) and an altered input are refused", async () => {
    const a = roll(all());
    const p = await prev(a);
    await owner.query(
      `insert into roll_call (unit_id, week_start, troop_id, meeting_on, member_id, status) values ($1, $2, $3, $2, $4, 'present')`,
      [unit, WEEK, nam, an],
    );
    expect((await conf(p.body.preview_id, a)).isError).toBe(true);
    expect((await conf(p.body.preview_id, roll(all().slice(0, 2)))).isError).toBe(true);
  });
  it("L2: more than 200 marks in one call are refused", async () => {
    const many = Array.from({ length: 201 }, (_, i) => ({ member_id: i + 1, status: "present" }));
    expect((await prev(roll(many))).isError).toBe(true);
  });
  it("P6: previews and errors carry no PII", async () => {
    await seedPii(owner, an);
    const ok = await prev(roll(all()));
    const bad = await prev(roll([{ member_id: an, status: "present" }]));
    expectNoPii(ok.raw, bad.raw);
  });
});
