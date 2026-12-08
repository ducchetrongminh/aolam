import { sql } from "drizzle-orm";
import { app } from "./app";
import { withDb } from "./db/client";
import { parseEnv } from "./env";

export default {
  fetch: app.fetch,
  // Daily cron trigger (ADR 0009): expired sessions and join requests older than 30 days.
  async scheduled(_event: unknown, env: unknown) {
    await withDb(parseEnv(env).DATABASE_URL, (db) => db.execute(sql`select purge_expired()`));
  },
};
