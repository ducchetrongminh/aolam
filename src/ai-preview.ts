// Preview → confirm bookkeeping (ADR 0032, option A): a row with hashes only, no personal data.
import { and, eq, gt, sql } from "drizzle-orm";
import type { ToolCtx } from "./ai-types";
import { hash, newToken } from "./auth";
import { aiAudit, aiPreview } from "./db/schema";

export const PREVIEW_MINUTES = 60;
export const sha = (v: unknown) => hash(JSON.stringify(v));

export async function savePreview(
  ctx: ToolCtx,
  kind: "import" | "edit",
  rowsHash: string,
  resultHash: string,
): Promise<string> {
  const id = newToken().slice(0, 32);
  await ctx.tx.insert(aiPreview).values({
    id,
    unitId: ctx.unitId,
    connectionId: ctx.connection.id,
    kind,
    rowsHash,
    resultHash,
  });
  return id;
}

/**
 * Takes the preview (deleting it, so a second confirm finds nothing). Only this connection's, only
 * of this kind, only under an hour old. Returns its result hash, or undefined.
 */
export async function takePreview(
  ctx: ToolCtx,
  id: string,
  kind: "import" | "edit",
  rowsHash: string,
): Promise<string | undefined> {
  const gone = await ctx.tx
    .delete(aiPreview)
    .where(
      and(
        eq(aiPreview.id, id),
        eq(aiPreview.connectionId, ctx.connection.id),
        eq(aiPreview.kind, kind),
        eq(aiPreview.rowsHash, rowsHash),
        gt(
          aiPreview.createdAt,
          sql`now() - interval '${sql.raw(String(PREVIEW_MINUTES))} minutes'`,
        ),
      ),
    )
    .returning({ resultHash: aiPreview.resultHash });
  return gone[0]?.resultHash;
}

/** One row per write or refused call: ids and counts only, never a name, date or phone (J3). */
export async function audit(
  ctx: ToolCtx,
  tool: string,
  outcome: "ok" | "refused" | "error",
  affected = 0,
) {
  await ctx.tx.insert(aiAudit).values({
    unitId: ctx.unitId,
    connectionId: ctx.connection.id,
    grantorId: ctx.leader.id,
    clientName: ctx.connection.clientName,
    tool,
    outcome,
    affected,
  });
}
