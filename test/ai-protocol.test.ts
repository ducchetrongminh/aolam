import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MCP_PROTOCOL_VERSION } from "../src/ai-oauth";
import { call, FakeAi, loginAs, mcpCall, tool } from "./fake-ai";
import { connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Plan 016 "Also": JSON-RPC shapes, bad input, bearer rules; Q3 (no dangerous tool).
let owner: pg.Client;
let token: string;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  const unit = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unit, "boss@example.com", { admin: true });
  token = (await (await new FakeAi().register()).connect(await loginAs("boss@example.com"), unit))
    .access_token;
});

describe("bearer token", () => {
  it("missing or wrong → 401 with WWW-Authenticate pointing at the metadata", async () => {
    for (const t of [undefined, "nope", "a".repeat(64)]) {
      const r = await mcpCall(t, "ping");
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toContain(
        'resource_metadata="https://aolam.test/.well-known/oauth-protected-resource"',
      );
    }
  });
  it("GET /mcp answers 405", async () => {
    const res = await call("/mcp");
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });
});

describe("JSON-RPC", () => {
  it("initialize names the pinned protocol version and tools only", async () => {
    const r = await mcpCall(token, "initialize", { protocolVersion: MCP_PROTOCOL_VERSION });
    expect(r.json.result).toMatchObject({
      protocolVersion: "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "aolam" },
    });
  });
  it("ping, notification, unknown method", async () => {
    expect((await mcpCall(token, "ping")).json.result).toEqual({});
    const res = await call("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    expect(res.status).toBe(202);
    expect((await mcpCall(token, "resources/list")).json.error.code).toBe(-32601);
  });
  it("bad JSON, a batch and a wrong envelope are refused", async () => {
    const post = (body: string) =>
      call("/mcp", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body,
      });
    expect((await post("{")).status).toBe(400);
    expect((await post("[]")).status).toBe(400);
    expect((await post(JSON.stringify({ id: 1, method: "ping" }))).status).toBe(400);
  });
  it("refuses a body over 1 MB", async () => {
    const res = await call("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "ping",
        params: { x: "a".repeat(1_000_001) },
      }),
    });
    expect(res.status).toBe(413);
  });
});

describe("tool list (Q3)", () => {
  it("is exactly these tools; none deletes, changes a role, approves, manages connections or exports", async () => {
    const r = await mcpCall(token, "tools/list");
    const names = r.json.result.tools.map((t: { name: string }) => t.name);
    // Spec 017 adds groups; the full fixed list is snapshotted in ai-all.test.ts (P5).
    expect(names).toEqual(
      expect.arrayContaining([
        "describe_schema",
        "list_troops",
        "list_members",
        "preview_import",
        "confirm_import",
        "preview_member_edit",
        "confirm_member_edit",
      ]),
    );
    for (const t of r.json.result.tools) {
      expect(t.inputSchema.type, t.name).toBe("object");
      expect(t.annotations.destructiveHint).not.toBe(true);
    }
    const by = Object.fromEntries(
      r.json.result.tools.map((t: { name: string; annotations: object }) => [
        t.name,
        t.annotations,
      ]),
    );
    expect(by.confirm_import).toMatchObject({ readOnlyHint: false });
    expect(by.confirm_member_edit).toMatchObject({ readOnlyHint: false });
    expect(by.list_members).toMatchObject({ readOnlyHint: true });
  });
  it("a call to a tool that does not exist is an error", async () => {
    for (const name of [
      "delete_member",
      "set_role",
      "approve_join",
      "revoke_connection",
      "export_unit",
    ]) {
      const r = await mcpCall(token, "tools/call", { name, arguments: {} });
      expect(r.json.error).toBeDefined();
      expect(r.json.result).toBeUndefined();
    }
  });
  it("bad arguments are a tool error naming the field, not a stack trace", async () => {
    const r = await tool(token, "list_members", { limit: 1000, extra: 1 });
    expect(r.isError).toBe(true);
    expect(r.raw).toContain("Tham số chưa đúng");
    expect(r.raw).not.toContain("at ");
  });
});
