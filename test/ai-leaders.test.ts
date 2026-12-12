import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { expectNoPii, MARK, seedPii } from "./ai-pii";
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

// T5: R1, W1, W2, W3, B3, P3, P6 for group leaders.
let owner: pg.Client;
let unit: number;
let other: number;
let boss: number;
let plain: number;
let token: string;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});

async function connectAs(email: string) {
  return (
    await (await new FakeAi().register()).connect(await loginAs(email), unit, { leaders: "write" })
  ).access_token;
}
const row = async (id: number) =>
  (await owner.query(`select * from member where id = $1`, [id])).rows[0];
const preview = (a: Record<string, unknown>, t = token) => tool(t, "preview_leaders_change", a);
const confirm = (id: string, a: Record<string, unknown>, t = token) =>
  tool(t, "confirm_leaders_change", { preview_id: id, ...a });
const apply = async (a: Record<string, unknown>, t = token) => {
  const p = await preview(a, t);
  expect(p.isError).toBe(false);
  return confirm(p.body.preview_id, a, t);
};

beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unit = await seedUnit(owner, "Chùa A");
  other = await seedUnit(owner, "Chùa B");
  boss = await seedLeader(owner, unit, "boss@example.com", { admin: true, name: "Trưởng Một" });
  await seedLeader(owner, unit, "second@example.com", { admin: true, name: "Trưởng Hai" });
  plain = await seedLeader(owner, unit, "plain@example.com", { name: "Phụ Trách" });
  token = await connectAs("boss@example.com");
});

describe("reads (R1, P6)", () => {
  it("list_leaders and get_leader: no email, no PII", async () => {
    await seedPii(owner, plain);
    await owner.query(`update member set dharma_name = 'Tâm An' where id = $1`, [plain]);
    const l = await tool(token, "list_leaders");
    expect(l.body.total).toBe(3);
    expect(l.body.leaders.map((x: { full_name: string }) => x.full_name).sort()).toEqual([
      "Phụ Trách",
      "Trưởng Hai",
      "Trưởng Một",
    ]);
    const g = await tool(token, "get_leader", { leader_id: plain });
    expect(g.body).toMatchObject({ id: plain, full_name: "Phụ Trách", dharma_name: "Tâm An" });
    expect(g.body).not.toHaveProperty("address");
    expectNoPii(l.raw, g.raw);
    expect(`${l.raw}${g.raw}`).not.toContain("@example.com");
  });
  it("status filter and paging", async () => {
    await owner.query(`update member set status = 'inactive' where id = $1`, [plain]);
    expect((await tool(token, "list_leaders")).body.total).toBe(2);
    expect((await tool(token, "list_leaders", { status: "inactive" })).body.total).toBe(1);
    expect((await tool(token, "list_leaders", { limit: 1, offset: 1 })).body.leaders).toHaveLength(
      1,
    );
  });
  it("another unit's leader is not found", async () => {
    const x = await seedLeader(owner, other, "x@example.com", { name: "Người Khác" });
    const r = await tool(token, "get_leader", { leader_id: x });
    expect(r.isError).toBe(true);
    expect(r.raw).not.toContain("Người Khác");
    expect((await tool(token, "list_leaders")).raw).not.toContain("Người Khác");
  });
  it("needs the leaders group", async () => {
    const t = (
      await (
        await new FakeAi().register()
      ).connect(await loginAs("boss@example.com"), unit, {
        members: "write",
      })
    ).access_token;
    expect((await tool(t, "list_leaders")).isError).toBe(true);
  });
});

describe("update_leader (W1, W2, W3, B3)", () => {
  const a = () => ({ action: "update_leader", leader_id: plain, full_name: "Phụ Trách Mới" });
  it("W1: preview writes nothing; W2: confirm writes once, marks, audits", async () => {
    const before = await row(plain);
    const p = await preview(a());
    expect(p.body.changes).toEqual([
      { field: "full_name", old: "Phụ Trách", new: "Phụ Trách Mới" },
    ]);
    expect(await row(plain)).toEqual(before);
    const c = await confirm(p.body.preview_id, a());
    expect(c.body).toMatchObject({ done: true, action: "update_leader", affected: 1 });
    expect((await row(plain)).full_name).toBe("Phụ Trách Mới");
    expect((await confirm(p.body.preview_id, a())).isError).toBe(true);
    expect(
      (await owner.query(`select tool_group, action from ai_audit where outcome = 'ok'`)).rows,
    ).toEqual([{ tool_group: "leaders", action: "update_leader" }]);
    expect((await owner.query(`select entity, entity_id from ai_touch`)).rows).toEqual([
      { entity: "member", entity_id: plain },
    ]);
  });
  it("W2: stale data and altered input are refused", async () => {
    const p = await preview(a());
    await owner.query(`update member set full_name = 'Đổi Rồi' where id = $1`, [plain]);
    expect((await confirm(p.body.preview_id, a())).isError).toBe(true);
    const p2 = await preview({ ...a(), full_name: "Khác" });
    expect((await confirm(p2.body.preview_id, a())).isError).toBe(true);
  });
  it("W3: same error as the page for an empty name", async () => {
    const r = await preview({ action: "update_leader", leader_id: plain, full_name: "  " });
    expect(r.body.errors).toEqual([{ field: "full_name", message: "Hãy nhập họ và tên." }]);
  });
  it("clears the dharma name with an empty string", async () => {
    await owner.query(`update member set dharma_name = 'Tâm An' where id = $1`, [plain]);
    await apply({ action: "update_leader", leader_id: plain, dharma_name: "" });
    expect((await row(plain)).dharma_name).toBeNull();
  });
  it("P3: a plain leader edits only themselves; a manager anyone", async () => {
    const t = await connectAs("plain@example.com");
    expect((await preview({ ...a(), leader_id: boss }, t)).isError).toBe(true);
    expect((await preview(a(), t)).isError).toBe(false);
    await apply({ action: "update_leader", leader_id: plain, full_name: "Tự Sửa" }, t);
    expect((await row(plain)).full_name).toBe("Tự Sửa");
  });
  it("a Đoàn sinh id is not a leader", async () => {
    const m = await seedDoanSinh(owner, unit, await seedTroop(owner, unit), { name: "Em Bé" });
    expect((await preview({ ...a(), leader_id: m })).isError).toBe(true);
  });
});

describe("update_leader_record (W3, W6, P3)", () => {
  it("writes dates, numbers and PII; the preview never shows the old PII", async () => {
    await seedPii(owner, plain);
    const rec = {
      action: "update_leader_record",
      leader_id: plain,
      birth: "01/02/1990",
      joined: "01/09/2010",
      address: "Số 1 Đường Mới",
      father: "Cha Mới",
      refuge: "15/04/2012",
    };
    const p = await preview(rec);
    expect(p.isError).toBe(false);
    const byField = Object.fromEntries(
      p.body.changes.map((c: { field: string; old: string; new: string }) => [c.field, c]),
    );
    expect(byField.address).toEqual({
      field: "address",
      old: "đã có giá trị, sẽ thay",
      new: "Số 1 Đường Mới",
    });
    expect(byField.birth).toEqual({ field: "birth", old: "(trống)", new: "01/02/1990" });
    expectNoPii(p.raw);
    const c = await confirm(p.body.preview_id, rec);
    expect(c.isError).toBe(false);
    expectNoPii(c.raw);
    const m = await row(plain);
    expect(m.address).toBe("Số 1 Đường Mới");
    expect(m.father_name).toBe("Cha Mới");
    expect(String(m.birth_date)).toContain("1990");
    expect(JSON.stringify((await owner.query(`select * from ai_audit`)).rows)).not.toContain(
      "Đường Mới",
    );
  });
  it("W3: same date errors as the page", async () => {
    const r = await preview({
      action: "update_leader_record",
      leader_id: plain,
      birth: "31/02/1990",
      vow: "01/01/2999",
    });
    expect(r.isError).toBe(true);
    const f = r.body.errors.map((e: { field: string }) => e.field);
    expect(f).toContain("birth");
    expect(f).toContain("vow");
  });
  it("study: valid keys save with the page's parser; unknown or bad ones are refused", async () => {
    await owner.query(`update member set birth_date = '1985-01-01' where id = $1`, [plain]);
    const bad = await preview({
      action: "update_leader_record",
      leader_id: plain,
      study: { nope_on: "01/01/2020" },
    });
    expect(bad.body.errors[0].field).toBe("study.nope_on");
    const future = await preview({
      action: "update_leader_record",
      leader_id: plain,
      study: { hl_kien_on: "01/01/2999" },
    });
    expect(future.isError).toBe(true);
    const ok = {
      action: "update_leader_record",
      leader_id: plain,
      study: { hl_kien_on: "01/01/2015", hl_kien_dec: "QĐ 5" },
    };
    await apply(ok);
    const m = await row(plain);
    expect(m.leader_lv_kien_decision_no).toBe("QĐ 5");
  });
  it("P3: a plain leader edits only their own record", async () => {
    const t = await connectAs("plain@example.com");
    const rec = { action: "update_leader_record", leader_id: boss, birth: "01/01/1980" };
    expect((await preview(rec, t)).isError).toBe(true);
    expect((await preview({ ...rec, leader_id: plain }, t)).isError).toBe(false);
  });
  it("needs at least one change", async () => {
    expect((await preview({ action: "update_leader_record", leader_id: plain })).isError).toBe(
      true,
    );
  });
});

describe("set_leave and return_leader (B3, P3)", () => {
  it("a manager retires a leader: positions go, profile stays; then returns them", async () => {
    await owner.query(
      `insert into "position" (unit_id, member_id, kind) values ($1, $2, 'treasurer')`,
      [unit, plain],
    );
    const p = await preview({ action: "set_leave", leader_id: plain });
    expect(p.body.changes).toEqual([
      { field: "status", old: "Đang sinh hoạt", new: "Đã nghỉ" },
      { field: "roles", old: "Thủ quỹ", new: "(mất hết)" },
    ]);
    await confirm(p.body.preview_id, { action: "set_leave", leader_id: plain });
    expect((await row(plain)).status).toBe("inactive");
    expect(
      (await owner.query(`select 1 from "position" where member_id = $1`, [plain])).rowCount,
    ).toBe(0);
    await apply({ action: "return_leader", leader_id: plain });
    expect((await row(plain)).status).toBe("active");
  });
  it("refuses to retire yourself (the web hides the button for your own page)", async () => {
    const self = await preview({ action: "set_leave", leader_id: boss });
    expect(self.isError).toBe(true);
    expect(self.body.message).toContain("Rời đơn vị");
  });
  it("the last-manager rule holds at confirm too", async () => {
    const hai = (await owner.query(`select id from member where full_name = 'Trưởng Hai'`)).rows[0]
      .id;
    const a = { action: "set_leave", leader_id: hai };
    const p = await preview(a);
    expect(p.isError).toBe(false);
    await owner.query(`update account set is_admin = false where member_id = $1`, [boss]);
    expect((await confirm(p.body.preview_id, a)).isError).toBe(true);
    expect((await row(hai)).status).toBe("active");
  });
  it("P3: a plain leader cannot retire or return anyone", async () => {
    const t = await connectAs("plain@example.com");
    expect((await preview({ action: "set_leave", leader_id: boss }, t)).body.message).toContain(
      "Thường vụ",
    );
    expect((await preview({ action: "return_leader", leader_id: boss }, t)).isError).toBe(true);
  });
  it("returning an active leader and retiring a retired one do nothing", async () => {
    expect((await preview({ action: "return_leader", leader_id: plain })).body.changes).toEqual([]);
    await owner.query(`update member set status = 'inactive' where id = $1`, [plain]);
    expect((await preview({ action: "set_leave", leader_id: plain })).body.changes).toEqual([]);
  });
});

describe("web pages still work (extraction unchanged)", () => {
  it("the name edit page rejects an empty name", async () => {
    const cookie = await loginAs("boss@example.com");
    const res = await call(`/don-vi/${unit}/huynh-truong/${plain}/sua`, {
      method: "POST",
      headers: {
        cookie,
        origin: "https://aolam.test",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "fullName=&dharmaName=",
    });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Hãy nhập họ và tên.");
    expect(MARK).toBe("PIIMARK");
  });
});
