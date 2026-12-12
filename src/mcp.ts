// POST /mcp: stateless JSON-RPC 2.0 over HTTP, one JSON answer per call (spec 016 T3, ADR 0030).
// Methods: initialize, ping, tools/list, tools/call (+ the `initialized` notification).

import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { allows } from "./ai-groups";
import { aiGuard } from "./ai-guard";
import { needsWrite } from "./ai-level";
import { MCP_PROTOCOL_VERSION } from "./ai-oauth";
import { audit } from "./ai-preview";
import { listTools, toolByName } from "./ai-tools";
import type { ToolCtx } from "./ai-types";
import type { AppEnv } from "./auth";
import { aiConnection } from "./db/schema";

const MAX_BODY = 1_000_000;
const rpc = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id: unknown, code: number, message: string) => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

/** A write call counts this many against the rate limit (spec 017 L1). */
export const WRITE_WEIGHT = 5;

async function callTool(ctx: ToolCtx, params: unknown) {
  const p = (params ?? {}) as { name?: unknown; arguments?: unknown };
  const tool = typeof p.name === "string" ? toolByName(p.name) : undefined;
  if (!tool) return { error: "Không có công cụ này." };
  const text = (body: unknown, isError: boolean) => ({
    content: [{ type: "text", text: JSON.stringify(body) }],
    isError,
  });
  const group = tool.group;
  // A group the person did not switch on (or only read) is refused, and the refusal is logged.
  if (!allows(ctx.scope, group, needsWrite(tool))) {
    await audit(ctx, tool.name, "refused", 0, { group });
    return {
      result: text(
        {
          message: needsWrite(tool)
            ? 'Kết nối này chưa được cho phép ghi ở nhóm việc này. Người dùng có thể thêm kết nối mới và bật "Đọc và ghi".'
            : "Kết nối này chưa được cho phép xem nhóm việc này. Người dùng có thể thêm kết nối mới và bật nhóm đó.",
        },
        true,
      ),
    };
  }
  if (tool.write)
    // The guard counted this call as 1; a write weighs more.
    await ctx.tx
      .update(aiConnection)
      .set({ calls: sql`${aiConnection.calls} + ${WRITE_WEIGHT - 1}` })
      .where(eq(aiConnection.id, ctx.connection.id));
  const args = tool.schema.safeParse(p.arguments ?? {});
  if (!args.success) {
    if (tool.write) await audit(ctx, tool.name, "refused", 0, { group });
    return {
      result: text(
        {
          message: "Tham số chưa đúng.",
          problems: args.error.issues.map((i) => ({ at: i.path.join("."), problem: i.message })),
        },
        true,
      ),
    };
  }
  const r = await tool.run(ctx, args.data as never);
  if (tool.write) {
    await audit(ctx, tool.name, r.ok ? "ok" : "refused", r.ok ? (r.affected ?? 0) : 0, {
      group,
      action: r.action,
      touched: r.ok ? r.touched : undefined,
    });
  }
  return { result: text(r.body, !r.ok) };
}

export const mcp = new Hono<AppEnv>();
mcp.get(
  "/mcp",
  () => new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } }),
);
mcp.post("/mcp", (c) =>
  aiGuard(c, async (ctx) => {
    if (Number(c.req.header("content-length") ?? 0) > MAX_BODY)
      return reply(rpcError(null, -32600, "Nội dung quá lớn."), 413);
    const raw = await c.req.text();
    if (raw.length > MAX_BODY) return reply(rpcError(null, -32600, "Nội dung quá lớn."), 413);
    let msg: { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
    try {
      msg = JSON.parse(raw);
    } catch {
      return reply(rpcError(null, -32700, "Không đọc được JSON."), 400);
    }
    if (
      typeof msg !== "object" ||
      msg === null ||
      Array.isArray(msg) ||
      msg.jsonrpc !== "2.0" ||
      typeof msg.method !== "string"
    )
      return reply(rpcError(null, -32600, "Yêu cầu không hợp lệ."), 400);
    const id = msg.id;
    if (id === undefined) return new Response(null, { status: 202 }); // a notification
    if (typeof id !== "string" && typeof id !== "number")
      return reply(rpcError(null, -32600, "id không hợp lệ."), 400);
    switch (msg.method) {
      case "initialize":
        return reply(
          rpc(id, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: "aolam", version: "1" },
          }),
        );
      case "ping":
        return reply(rpc(id, {}));
      case "tools/list":
        return reply(rpc(id, { tools: listTools(ctx.scope) }));
      case "tools/call": {
        const out = await callTool(ctx, msg.params);
        return reply(
          "error" in out ? rpcError(id, -32602, out.error as string) : rpc(id, out.result),
        );
      }
      default:
        return reply(rpcError(id, -32601, "Không có phương thức này."));
    }
  }),
);
