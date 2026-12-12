// Name rules of Đoàn and Đội/Chúng/Đàn, shared by the web pages and the AI tools (spec 017 T4).
import { and, type eq, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import type { squad, troop } from "./db/schema";

/** Longest name of a Đoàn or a Đội/Chúng/Đàn. */
export const NAME_MAX = 100;

/** Is the name already used (same words, any case or spacing)? `scope` narrows e.g. to one Đoàn. */
export async function nameTaken(
  tx: Tx,
  table: typeof troop | typeof squad,
  name: string,
  exceptId?: number,
  scope?: ReturnType<typeof eq>,
) {
  const norm = (v: ReturnType<typeof sql>) =>
    sql`lower(regexp_replace(btrim(${v}), '[[:space:]]+', ' ', 'g'))`;
  const rows = await tx
    .select({ id: table.id })
    .from(table)
    .where(
      and(
        sql`${norm(sql`${table.name}`)} = ${norm(sql`${name}`)}`,
        scope,
        exceptId ? sql`${table.id} <> ${exceptId}` : undefined,
      ),
    );
  return rows.length > 0;
}
