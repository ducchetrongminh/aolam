import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AI_MEMBER_FIELDS } from "../src/ai-schema";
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

// Q1 (unit isolation), Q4 (no phone, no address in reads).
const PHONE = "0912345678";
const ADDRESS = "12 Đường Bí Mật, Quận Kín";
const OTHER_PHONE = "0987654321";
let owner: pg.Client;
let a: number;
let b: number;
let token: string;
let memberA: number;
let memberB: number;

beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  a = await seedUnit(owner, "Chùa A");
  b = await seedUnit(owner, "Chùa B");
  await seedLeader(owner, a, "boss@example.com", { admin: true });
  const troopA = await seedTroop(owner, a, { name: "Thiếu Nam", gender: "nam" });
  const squadA = await seedSquad(owner, a, troopA, "Đội Rồng", "doi");
  memberA = await seedDoanSinh(owner, a, troopA, {
    name: "Nguyễn Văn An",
    squadId: squadA,
    guardianName: "Nguyễn Văn Ba",
    guardianPhone: PHONE,
  });
  await owner.query(
    `update member set address = $2, birth_place = 'Làng Kín', father_name = 'Bí Mật Cha', family_register_no = 'GD-777' where id = $1`,
    [memberA, ADDRESS],
  );
  const troopB = await seedTroop(owner, b, { name: "Thiếu Nữ", gender: "nu" });
  memberB = await seedDoanSinh(owner, b, troopB, {
    name: "Lê Thị Hoa",
    gender: "nu",
    guardianPhone: OTHER_PHONE,
  });
  token = (await (await new FakeAi().register()).connect(await loginAs("boss@example.com"), a))
    .access_token;
});

describe("reads", () => {
  it("list_troops and list_members show the unit's own data", async () => {
    const t = await tool(token, "list_troops");
    expect(t.body.troops).toEqual([
      expect.objectContaining({
        name: "Thiếu Nam",
        active_members: 1,
        squads: [{ name: "Đội Rồng", kind: "Đội" }],
      }),
    ]);
    const m = await tool(token, "list_members");
    expect(m.body.total).toBe(1);
    expect(m.body.members[0]).toMatchObject({
      id: memberA,
      full_name: "Nguyễn Văn An",
      troop: "Thiếu Nam",
      squad: "Đội Rồng",
    });
    expect(m.raw).not.toContain("Nguyễn Văn Ba"); // the guardian's name is write-only (ADR 0034)
    expect(m.body.members[0]).not.toHaveProperty("guardian_name");
  });
  it("filters by Đoàn, status and a name without accents", async () => {
    expect((await tool(token, "list_members", { query: "nguyen van an" })).body.total).toBe(1);
    expect((await tool(token, "list_members", { query: "zzz" })).body.total).toBe(0);
    expect((await tool(token, "list_members", { status: "inactive" })).body.total).toBe(0);
    expect((await tool(token, "list_members", { troop: "thiếu nam" })).body.total).toBe(1);
    expect((await tool(token, "list_members", { troop: "Khác" })).body.total).toBe(0);
  });
});

describe("no phone, no address, nothing outside the allowlist (Q4)", () => {
  it("every read tool's JSON leaves out the seeded phone, address and other hidden columns", async () => {
    const seen = [
      await tool(token, "describe_schema"),
      await tool(token, "list_troops"),
      await tool(token, "list_members"),
      await tool(token, "list_members", { query: "an" }),
    ];
    for (const r of seen) {
      for (const secret of [PHONE, ADDRESS, "Làng Kín", "Bí Mật Cha", "GD-777"])
        expect(r.raw).not.toContain(secret);
    }
    const keys = Object.keys((await tool(token, "list_members")).body.members[0]);
    expect(keys.sort()).toEqual([...AI_MEMBER_FIELDS].sort());
  });
  it("describe_schema lists phone and address as write-only", async () => {
    const d = (await tool(token, "describe_schema")).body;
    expect(d.write_only_fields).toEqual(["guardian_name", "guardian_phone", "address"]);
    expect(d.not_readable_columns.member).toEqual(
      expect.arrayContaining([
        "guardian_name",
        "guardian_phone",
        "address",
        "birth_place",
        "father_name",
        "mother_name",
      ]),
    );
    expect(d.readable_member_fields).not.toContain("guardian_phone");
    expect(d.readable_member_fields).not.toContain("address");
  });
});

describe("unit isolation (Q1)", () => {
  it("never shows another unit's people, and an id of another unit is not found", async () => {
    const m = await tool(token, "list_members");
    expect(m.raw).not.toContain("Lê Thị Hoa");
    expect(m.raw).not.toContain(OTHER_PHONE);
    const e = await tool(token, "preview_member_edit", {
      member_id: memberB,
      changes: { full_name: "Hack" },
    });
    expect(e.isError).toBe(true);
    expect(e.raw).toContain("Không tìm thấy");
    expect(
      (await owner.query(`select full_name from member where id = $1`, [memberB])).rows[0]
        .full_name,
    ).toBe("Lê Thị Hoa");
  });
  it("no tool takes a unit from its arguments", async () => {
    const r = await tool(token, "list_members", { unit_id: b });
    expect(r.isError).toBe(true);
  });
  it("an AI connected to B sees B only", async () => {
    await seedLeader(owner, b, "boss-b@example.com", { admin: true });
    const tb = (
      await (await new FakeAi().register()).connect(await loginAs("boss-b@example.com"), b)
    ).access_token;
    const m = await tool(tb, "list_members");
    expect(m.body.members.map((x: { full_name: string }) => x.full_name)).toEqual(["Lê Thị Hoa"]);
  });
});
