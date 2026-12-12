import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AI_GROUPS } from "../src/ai-groups";
import { needsWrite } from "../src/ai-level";
import { TOOLS } from "../src/ai-tools";
import { expectNoPii, seedPii } from "./ai-pii";
import { FakeAi, loginAs, mcpCall, tool } from "./fake-ai";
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

// P5 (the tool list is fixed), P6 (no read tool or preview carries PII), L3 (revoke stops every tool).
let owner: pg.Client;
let unit: number;
let token: string;
let an: number;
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
  unit = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unit, "boss@example.com", { admin: true });
  const t = await seedTroop(owner, unit, { name: "Thiếu Nam", gender: "nam" });
  const sq = await seedSquad(owner, unit, t, "Đội Rồng", "doi");
  an = await seedDoanSinh(owner, unit, t, { name: "Nguyễn Văn An", squadId: sq });
  await seedPii(owner, an);
  const leader = await seedLeader(owner, unit, "l2@example.com", { name: "Lê Huynh Trưởng" });
  await seedPii(owner, leader);
  const all = Object.fromEntries(AI_GROUPS.map((g) => [g.key, "write"]));
  token = (
    await (
      await new FakeAi().register()
    ).connect(await loginAs("boss@example.com"), unit, all as never)
  ).access_token;
});

describe("P5: the tool list is fixed", () => {
  it("names are exactly these, and none deletes, changes a role, approves, invites, exports or reads file content", () => {
    const names = TOOLS.map((t) => t.name).sort();
    expect(names).toMatchSnapshot();
    for (const n of names)
      expect(n).not.toMatch(
        /delete|remove|role|position|approve|invite|connection|export|download|read_file|get_file/,
      );
  });
  it("every tool of a group names a group in the table; reference tools are read-only", () => {
    const keys = new Set(AI_GROUPS.map((g) => g.key as string));
    for (const t of TOOLS) {
      if (t.group) expect(keys.has(t.group), t.name).toBe(true);
      else expect(needsWrite(t), t.name).toBe(false);
    }
  });
  it("every input schema is a flat object (AI apps reject a top-level union); write pairs list their actions", async () => {
    const r = await mcpCall(token, "tools/list");
    for (const t of r.json.result.tools) expect(t.inputSchema.type, t.name).toBe("object");
    const p = r.json.result.tools.find(
      (t: { name: string }) => t.name === "preview_members_change",
    );
    expect(p.inputSchema.properties.action.enum).toEqual(["set_status", "transfer", "set_study"]);
    expect(p.description).toContain("- set_status: cần member_id, status");
  });
  it("tools/list stays short enough for an AI app", async () => {
    const r = await mcpCall(token, "tools/list");
    expect(r.json.result.tools.length).toBeLessThan(45);
  });
});

describe("P6: no PII marker in any read tool", () => {
  it("every read tool, called with no arguments or the obvious ones, returns no marker", async () => {
    const args: Record<string, unknown> = {
      get_member: { member_id: an },
      get_leader: { leader_id: an },
    };
    for (const t of TOOLS.filter((t) => !needsWrite(t) && !t.write)) {
      const r = await tool(token, t.name, args[t.name] ?? {});
      expectNoPii(r.raw);
    }
  });
});

describe("L3: revoke stops every tool", () => {
  it("after revoke each tool answers 401", async () => {
    await owner.query(`update ai_connection set revoked_at = now(), revoked_reason = 'user'`);
    for (const t of TOOLS) expect((await tool(token, t.name, {})).status).toBe(401);
  });
});
