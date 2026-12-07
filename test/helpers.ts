import pg from "pg";

export const APP_URL =
  process.env.DATABASE_URL ?? "postgres://aolam_app:aolam_app@localhost:5432/aolam";
export const OWNER_URL =
  process.env.MIGRATE_DATABASE_URL ?? "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";

export async function connect(url: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}
