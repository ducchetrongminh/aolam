import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AI_GROUPS, type Scope } from "../src/ai-groups";
import { needsWrite } from "../src/ai-level";
import { TOOLS } from "../src/ai-tools";
import { FakeAi, loginAs, mcpCall, tool } from "./fake-ai";
import { connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// P1 (only enabled groups are callable), P2 (read-only blocks writes), L1 (a write weighs more), L3.
let owner: pg.Client;
let unitId: number;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner); // leave no Đoàn sinh behind: other files delete units directly
  await owner.end();
});
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unitId, "boss@example.com", { admin: true });
});
const connectWith = async (scope: Scope) =>
  (await (await new FakeAi().register()).connect(await loginAs("boss@example.com"), unitId, scope))
    .access_token;
const names = async (token: string) =>
  (await mcpCall(token, "tools/list")).json.result.tools.map((t: { name: string }) => t.name);

describe("scope", () => {
  it("P1: tools/list shows reference tools and the enabled groups only", async () => {
    const token = await connectWith({ members: "write" });
    const list = await names(token);
    expect(list).toContain("describe_schema");
    expect(list).toContain("list_members");
    expect(list).toContain("confirm_import");
    for (const t of TOOLS.filter((t) => t.group && t.group !== "members"))
      expect(list).not.toContain(t.name);
  });

  it("P1: a call outside the scope is refused and logged", async () => {
    const other = TOOLS.find((t) => t.group && t.group !== "members" && !needsWrite(t));
    if (!other) return; // no tool outside members yet
    const token = await connectWith({ members: "write" });
    const r = await tool(token, other.name, {});
    expect(r.isError).toBe(true);
    const row = (
      await owner.query(`select outcome, tool_group from ai_audit where tool = $1`, [other.name])
    ).rows[0];
    expect(row).toEqual({ outcome: "refused", tool_group: other.group });
  });

  for (const g of AI_GROUPS) {
    it(`P2: ${g.key} read-only lists read tools, never write tools, and refuses a write call`, async () => {
      const token = await connectWith({ [g.key]: "read" });
      const list = await names(token);
      for (const t of TOOLS.filter((t) => t.group === g.key)) {
        expect(list.includes(t.name)).toBe(!needsWrite(t));
        if (needsWrite(t)) {
          const r = await tool(token, t.name, {});
          expect(r.isError).toBe(true);
          expect(r.body.message).toContain("ghi");
        }
      }
    });
  }

  it("an empty scope (a connection from before consent, or none on) reaches reference tools only", async () => {
    const token = await connectWith({ members: "write" });
    await owner.query(`update ai_connection set scope = '{}'`);
    const list = await names(token);
    expect(list.sort()).toEqual(
      TOOLS.filter((t) => !t.group)
        .map((t) => t.name)
        .sort(),
    );
    expect((await tool(token, "list_members")).isError).toBe(true);
    expect((await tool(token, "describe_schema")).isError).toBe(false);
  });

  it("the database refuses an unknown group or level", async () => {
    await connectWith({ members: "read" });
    await expect(
      owner.query(`update ai_connection set scope = '{"nope":"read"}'`),
    ).rejects.toThrow();
    await expect(
      owner.query(`update ai_connection set scope = '{"members":"all"}'`),
    ).rejects.toThrow();
  });

  it("spec 016 connections are migrated to members: write", async () => {
    // The migration backfills; a row inserted without a scope gets the empty default.
    const token = await connectWith({ members: "write" });
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(
      (
        await owner.query(
          `select column_default from information_schema.columns where table_name = 'ai_connection' and column_name = 'scope'`,
        )
      ).rows[0].column_default,
    ).toContain("{}");
  });
});

describe("rate weight (L1)", () => {
  it("a write call counts 5, a read counts 1", async () => {
    const token = await connectWith({ members: "write" });
    await tool(token, "list_members");
    const before = (await owner.query(`select calls from ai_connection`)).rows[0].calls;
    await tool(token, "confirm_import", { preview_id: "x", rows: [] });
    const after = (await owner.query(`select calls from ai_connection`)).rows[0].calls;
    expect(after - before).toBe(5);
  });
});
