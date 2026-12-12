// The AI's front door (spec 016 T3, ADR 0030, 0031): bearer token → connection → unit, then the
// same checks `unitGuard` does for a web request, then the rate limit.
import { and, eq, sql } from "drizzle-orm";
import { parseScope } from "./ai-groups";
import { resourceOf } from "./ai-oauth";
import type { ToolCtx } from "./ai-types";
import { type AppEnv, hash } from "./auth";
import { withDb, withUnit } from "./db/client";
import { account, aiAudit, aiConnection } from "./db/schema";
import { loadUnitContext } from "./unit";

/** 100 calls per 10 minutes per connection (ADR 0031: one number, tune after real use). */
export const AI_RATE = { calls: 100, windowMinutes: 10 };

type Ctx = {
  req: { url: string; header: (n: string) => string | undefined };
  var: AppEnv["Variables"];
};

const metadata = (c: Ctx) =>
  `Bearer resource_metadata="${new URL(c.req.url).origin}/.well-known/oauth-protected-resource"`;
const noStore = { "Cache-Control": "no-store" };
const unauthorized = (c: Ctx) =>
  new Response(
    JSON.stringify({
      error: "invalid_token",
      error_description: "Kết nối không hợp lệ, đã bị thu hồi hoặc hết hạn.",
    }),
    {
      status: 401,
      headers: { "Content-Type": "application/json", "WWW-Authenticate": metadata(c), ...noStore },
    },
  );
const jsonError = (status: number, error: string, description: string, extra: HeadersInit = {}) =>
  new Response(JSON.stringify({ error, error_description: description }), {
    status,
    headers: { "Content-Type": "application/json", ...noStore, ...extra },
  });

type Found = {
  connection_id: number;
  unit_id: number;
  member_id: number;
  client_name: string;
  resource: string | null;
  scope: unknown;
};

/**
 * Runs `run` inside the unit's transaction for a valid token. A grantor who is no longer an
 * active Huynh trưởng ends the connection on the spot (K5). `run` must return a Response and report
 * refusals as results, not exceptions, so the audit row and the lazy revoke are kept.
 */
export async function aiGuard(
  c: Ctx & { var: AppEnv["Variables"] },
  run: (ctx: ToolCtx) => Promise<Response>,
): Promise<Response> {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(c.req.header("authorization") ?? "")?.[1];
  if (!token) return unauthorized(c);
  const th = await hash(token);
  return withDb(c.var.env.DATABASE_URL, async (db) => {
    const conn = (await db.execute(sql`select * from ai_token_lookup(${th})`)).rows[0] as
      | Found
      | undefined;
    if (!conn || conn.resource !== resourceOf(c)) return unauthorized(c);
    const base = {
      unitId: conn.unit_id,
      connection: { id: conn.connection_id, clientName: conn.client_name },
      scope: parseScope(conn.scope),
      env: c.var.env,
    };
    try {
      return await withUnit(db, conn.unit_id, async (tx) => {
        const who = (
          await tx
            .select({ email: account.email })
            .from(account)
            .where(eq(account.memberId, conn.member_id))
        )[0];
        const ctx = who ? await loadUnitContext(tx, who.email) : undefined;
        if (!ctx || ctx.me.id !== conn.member_id) {
          await tx
            .update(aiConnection)
            .set({ revokedAt: sql`now()`, revokedReason: "left" })
            .where(
              and(eq(aiConnection.id, conn.connection_id), sql`${aiConnection.revokedAt} is null`),
            );
          return unauthorized(c);
        }
        if (ctx.waiting) return jsonError(423, "unit_suspended", "Đơn vị đang chờ xóa, tạm ngưng.");
        const win = `${AI_RATE.windowMinutes} minutes`;
        const calls = (
          await tx.execute(sql`update ai_connection set
            window_start = case when window_start <= now() - ${win}::interval then now() else window_start end,
            calls = case when window_start <= now() - ${win}::interval then 1 else calls + 1 end
            where id = ${conn.connection_id} returning calls`)
        ).rows[0]?.calls as number;
        const tctx: ToolCtx = { tx, ...base, roles: ctx.roles, leader: ctx.me };
        if (calls > AI_RATE.calls) {
          await tx.insert(aiAudit).values({
            unitId: conn.unit_id,
            connectionId: conn.connection_id,
            grantorId: conn.member_id,
            clientName: conn.client_name,
            tool: "(rate limit)",
            outcome: "refused",
            affected: 0,
          });
          return jsonError(429, "rate_limited", "Quá nhiều lần gọi. Hãy thử lại sau ít phút.", {
            "Retry-After": String(AI_RATE.windowMinutes * 60),
          });
        }
        return run(tctx);
      });
    } catch {
      // The transaction was undone. Say so without any detail, and log what happened (no values).
      try {
        await withUnit(db, conn.unit_id, (tx) =>
          tx.insert(aiAudit).values({
            unitId: conn.unit_id,
            connectionId: conn.connection_id,
            grantorId: conn.member_id,
            clientName: conn.client_name,
            tool: "(error)",
            outcome: "error",
            affected: 0,
          }),
        );
      } catch {}
      return jsonError(500, "server_error", "Có lỗi, chưa có gì được lưu.");
    }
  });
}
