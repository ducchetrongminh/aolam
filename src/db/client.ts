import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { MAX_ID } from "../ids";

const makeDb = (client: pg.Client) => drizzle(client);
export type Db = ReturnType<typeof makeDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * One client per request, closed when it ends (a shared pool does not work on Workers).
 * Always connects as the app role.
 */
export async function withDb<T>(url: string, fn: (db: Db) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(makeDb(client));
  } finally {
    await client.end();
  }
}

/**
 * Runs `fn` in a transaction where `app.unit_id` is set (transaction-local), so row-level
 * security shows only that unit's rows (ADR 0006, 0007). The only function besides
 * `createUnit` that sets it. T3 adds the session and active-member check around this.
 */
export async function withUnit<T>(db: Db, unitId: number, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!Number.isInteger(unitId) || unitId < 1 || unitId > MAX_ID) throw new Error("bad unit id");
  const id = String(unitId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.unit_id', ${id}, true)`);
    return fn(tx);
  });
}
