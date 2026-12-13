import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AI_RATE } from "../src/ai-guard";
import { FakeAi, loginAs, mcpCall } from "./fake-ai";
import { connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// K5 (leaving the unit ends the connection), Q2 (same rights as the grantor), J2 (rate limit).
let owner: pg.Client;
let unitId: number;
let memberId: number;
let token: string;
const reason = async () =>
  (await owner.query(`select revoked_reason from ai_connection`)).rows[0]?.revoked_reason;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Chùa A");
  memberId = await seedLeader(owner, unitId, "boss@example.com", { admin: true });
  await seedLeader(owner, unitId, "other@example.com", { admin: true });
  token = (await (await new FakeAi().register()).connect(await loginAs("boss@example.com"), unitId))
    .access_token;
});

describe("grantor left (K5)", () => {
  it("works while the grantor is an active manager", async () => {
    expect((await mcpCall(token, "ping")).status).toBe(200);
  });
  for (const [what, change] of [
    ["set to Đã nghỉ", `update member set status = 'inactive' where id = $1`],
    ["removed from the unit's accounts", `delete from account where member_id = $1`],
  ] as const)
    it(`${what}: next call 401, connection marked left, and it stays dead`, async () => {
      await owner.query(change, [memberId]);
      expect((await mcpCall(token, "ping")).status).toBe(401);
      expect(await reason()).toBe("left");
      await owner.query(`update member set status = 'active' where id = $1`, [memberId]);
      expect((await mcpCall(token, "ping")).status).toBe(401);
    });
});

describe("same rights as the grantor (ADR 0033)", () => {
  it("a grantor demoted from admin is still an active Huynh trưởng: the connection lives", async () => {
    await owner.query(`update account set is_admin = false where member_id = $1`, [memberId]);
    expect((await mcpCall(token, "ping")).status).toBe(200);
    expect(await reason()).toBeNull();
  });
});

describe("unit closed and revoked", () => {
  it("a unit waiting to be deleted refuses the AI", async () => {
    await owner.query(`update unit set delete_requested_at = now() where id = $1`, [unitId]);
    expect((await mcpCall(token, "ping")).status).toBe(423);
  });
  it("a token bound to another resource is refused", async () => {
    await owner.query(`update ai_connection set resource = 'https://other.example/mcp'`);
    expect((await mcpCall(token, "ping")).status).toBe(401);
  });
  it("revoke by a manager (a plain update under the unit) ends it at once (K3)", async () => {
    await owner.query(`update ai_connection set revoked_at = now(), revoked_reason = 'user'`);
    expect((await mcpCall(token, "ping")).status).toBe(401);
  });
});

describe("rate limit (J2)", () => {
  it("refuses the call after the limit, with Retry-After, and logs it; the window resets", async () => {
    await owner.query(`update ai_connection set calls = $1, window_start = now()`, [AI_RATE.calls]);
    const r = await mcpCall(token, "ping");
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("600");
    expect(
      (await owner.query(`select outcome from ai_audit where tool = '(rate limit)'`)).rowCount,
    ).toBe(1);
    await owner.query(`update ai_connection set window_start = now() - interval '11 minutes'`);
    expect((await mcpCall(token, "ping")).status).toBe(200);
  });
});
