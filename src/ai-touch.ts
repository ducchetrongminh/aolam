// The "Do AI" mark (spec 017 W5): a row an AI created or changed in the last 30 days shows a small
// mark on its detail page. Ids only; the rows are purged after 30 days (`purge_expired`).
import { and, eq, gt, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { aiTouch } from "./db/schema";

export const TOUCH_DAYS = 30;

/** True if an AI wrote this row within the last 30 days. `now` is injectable for tests. */
export async function aiTouched(
  tx: Tx,
  entity: "member" | "activity" | "asset",
  id: number,
  now?: Date,
): Promise<boolean> {
  const since = now
    ? sql`${now.toISOString()}::timestamptz - interval '${sql.raw(String(TOUCH_DAYS))} days'`
    : sql`now() - interval '${sql.raw(String(TOUCH_DAYS))} days'`;
  const rows = await tx
    .select({ id: aiTouch.id })
    .from(aiTouch)
    .where(and(eq(aiTouch.entity, entity), eq(aiTouch.entityId, id), gt(aiTouch.at, since)))
    .limit(1);
  return rows.length > 0;
}
