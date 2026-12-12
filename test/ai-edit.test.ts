import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeAi, loginAs, tool } from "./fake-ai";
import {
  connect,
  OWNER_URL,
  resetUnits,
  seedDoanSinh,
  seedLeader,
  seedSquad,
  seedTroop,
  seedUnit,
} from "./helpers";

// Spec 016 T6: S1, S2, Q5 (write-only phone and address), J1, J3.
const OLD_PHONE = "0911111111";
const NEW_PHONE = "0922222222";
const OLD_ADDRESS = "1 Đường Cũ";
const NEW_ADDRESS = "2 Đường Mới";
let owner: pg.Client;
let unitId: number;
let id: number;
let token: string;
const stored = async () =>
  (
    await owner.query(
      `select full_name, guardian_phone, address, squad_id, squad_role, gender from member where id = $1`,
      [id],
    )
  ).rows[0];
const changes = { full_name: "Nguyễn Văn Bình" };
const preview = (c: object = changes, m = id) =>
  tool(token, "preview_member_edit", { member_id: m, changes: c });
const confirm = (pid: string, c: object = changes, m = id) =>
  tool(token, "confirm_member_edit", { preview_id: pid, member_id: m, changes: c });

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unitId, "boss@example.com", { admin: true });
  const troop = await seedTroop(owner, unitId, { name: "Thiếu Chung", gender: "chung" });
  const doi = await seedSquad(owner, unitId, troop, "Đội Rồng", "doi");
  await seedSquad(owner, unitId, troop, "Chúng Sen", "chung");
  id = await seedDoanSinh(owner, unitId, troop, {
    name: "Nguyễn Văn An",
    squadId: doi,
    guardianPhone: OLD_PHONE,
  });
  await owner.query(`update member set address = $2 where id = $1`, [id, OLD_ADDRESS]);
  token = (await (await new FakeAi().register()).connect(await loginAs("boss@example.com"), unitId))
    .access_token;
});

describe("preview shows old → new and writes nothing (S1)", () => {
  it("lists each changed field", async () => {
    const r = await preview({ full_name: "Nguyễn Văn Bình", dharma_name: "Thiện Minh" });
    expect(r.isError).toBe(false);
    expect(r.body.changes).toEqual([
      { field: "full_name", old: "Nguyễn Văn An", new: "Nguyễn Văn Bình" },
      { field: "dharma_name", old: "(trống)", new: "Thiện Minh" },
    ]);
    expect((await stored()).full_name).toBe("Nguyễn Văn An");
    expect((await owner.query(`select count(*)::int as n from ai_preview`)).rows[0].n).toBe(1);
  });
  it("same value → nothing to change, no preview stored", async () => {
    const r = await preview({ full_name: "Nguyễn Văn An" });
    expect(r.body.changes).toEqual([]);
    expect((await owner.query(`select count(*)::int as n from ai_preview`)).rows[0].n).toBe(0);
  });
  it("accepts ISO and dd/mm/yyyy dates, and shows the group by name", async () => {
    const r = await preview({ birth_date: "2012-06-02", squad: "Đội Rồng" });
    expect(r.body.changes).toEqual([{ field: "birth_date", old: "01/05/2012", new: "02/06/2012" }]);
  });
  it("same rules as the web: errors per field in Vietnamese, nothing stored", async () => {
    const r = await preview({
      birth_date: "31/02/2012",
      squad: "Đội Không Có",
      guardian_phone: "abc",
    });
    expect(r.isError).toBe(true);
    const fields = r.body.errors.map((e: { field: string }) => e.field).sort();
    expect(fields).toEqual(["birth_date", "guardian_phone", "squad"]);
    expect((await owner.query(`select count(*)::int as n from ai_preview`)).rows[0].n).toBe(0);
    const wrongKind = await preview({ squad: "Chúng Sen" });
    expect(wrongKind.body.errors[0].message).toContain("Chúng chỉ dành cho nữ");
  });
  it("refuses unknown fields and an empty change", async () => {
    expect((await preview({ father_name: "x" })).isError).toBe(true);
    expect((await preview({})).isError).toBe(true);
  });
});

describe("phone and address are write-only (Q5)", () => {
  it("preview shows the new value and only whether an old one exists; the old value never appears", async () => {
    const r = await preview({ guardian_phone: NEW_PHONE, address: NEW_ADDRESS });
    expect(r.body.changes).toEqual([
      { field: "guardian_phone", old: "đã có giá trị, sẽ thay", new: NEW_PHONE },
      { field: "address", old: "đã có giá trị, sẽ thay", new: NEW_ADDRESS },
    ]);
    expect(r.raw).not.toContain(OLD_PHONE);
    expect(r.raw).not.toContain(OLD_ADDRESS);
    const c = await confirm(r.body.preview_id, { guardian_phone: NEW_PHONE, address: NEW_ADDRESS });
    expect(c.isError).toBe(false);
    expect(c.raw).not.toContain(OLD_PHONE);
    expect(await stored()).toMatchObject({ guardian_phone: NEW_PHONE, address: NEW_ADDRESS });
  });
  it("says 'chưa có' when there was none, and refuses a too long address", async () => {
    await owner.query(`update member set address = null where id = $1`, [id]);
    expect((await preview({ address: NEW_ADDRESS })).body.changes[0].old).toBe("chưa có");
    expect((await preview({ address: `${"x".repeat(300)}y` })).isError).toBe(true);
  });
});

describe("no oracle on write-only fields", () => {
  it("sending the stored phone looks the same as sending a new one", async () => {
    const same = await preview({ guardian_phone: OLD_PHONE });
    const diff = await preview({ guardian_phone: NEW_PHONE });
    expect(same.body.changes).toEqual([
      { field: "guardian_phone", old: "đã có giá trị, sẽ thay", new: OLD_PHONE },
    ]);
    expect(diff.body.changes[0].old).toBe(same.body.changes[0].old);
  });
});

describe("confirm (S2)", () => {
  it("writes the change once", async () => {
    const p = await preview();
    const c = await confirm(p.body.preview_id);
    expect(c.body).toEqual({ updated: 1, fields: ["full_name"] });
    expect((await stored()).full_name).toBe("Nguyễn Văn Bình");
    expect((await confirm(p.body.preview_id)).isError).toBe(true);
  });
  it("is refused when the person changed between preview and confirm", async () => {
    const p = await preview();
    await owner.query(`update member set guardian_phone = '0933333333' where id = $1`, [id]);
    const c = await confirm(p.body.preview_id);
    expect(c.isError).toBe(true);
    expect(c.raw).toContain("xem trước lại");
    expect((await stored()).full_name).toBe("Nguyễn Văn An");
  });
  it("is refused with other changes, another member or another connection's preview id", async () => {
    const p = await preview();
    expect((await confirm(p.body.preview_id, { full_name: "Kẻ Khác" })).isError).toBe(true);
    const p2 = await preview();
    const other = (
      await (await new FakeAi().register()).connect(await loginAs("boss@example.com"), unitId)
    ).access_token;
    const c = await tool(other, "confirm_member_edit", {
      preview_id: p2.body.preview_id,
      member_id: id,
      changes,
    });
    expect(c.isError).toBe(true);
    expect((await stored()).full_name).toBe("Nguyễn Văn An");
  });
  it("a gender change that no longer fits the Đội moves the person to Chưa xếp, and says so", async () => {
    const r = await preview({ gender: "nu" });
    expect(r.body.changes).toEqual(
      expect.arrayContaining([
        { field: "gender", old: "nam", new: "nu" },
        { field: "squad", old: "Đội Đội Rồng", new: "Chưa xếp" },
      ]),
    );
    await confirm(r.body.preview_id, { gender: "nu" });
    expect(await stored()).toMatchObject({ gender: "nu", squad_id: null });
  });
});

describe("audit (J1, J3)", () => {
  it("one row per confirm, fields not values", async () => {
    const c = { guardian_phone: NEW_PHONE, full_name: "Nguyễn Văn Bình" };
    const p = await preview(c);
    await confirm(p.body.preview_id, c);
    const rows = (await owner.query(`select tool, outcome, affected from ai_audit`)).rows;
    expect(rows).toEqual([{ tool: "confirm_member_edit", outcome: "ok", affected: 1 }]);
    const all = JSON.stringify((await owner.query(`select * from ai_audit`)).rows);
    expect(all).not.toMatch(/Bình|0922|Nguyễn/);
  });
});
