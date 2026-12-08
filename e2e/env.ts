// Where the E2E specs seed data. Same variable and default as `src/db/migrate.ts`, so a private
// database (parallel sessions) only needs MIGRATE_DATABASE_URL and DATABASE_URL set.
export const OWNER =
  process.env.MIGRATE_DATABASE_URL ?? "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";

// A Huynh trưởng is a `member` plus an `account` (ADR 0011).
export async function seedLeaders(
  db: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  unitId: string,
  rows: { email: string; name: string; dharma?: string | null; admin?: boolean }[],
): Promise<void> {
  for (const r of rows) {
    const id = crypto.randomUUID();
    await db.query(
      `insert into member (id, unit_id, kind, full_name, dharma_name) values ($1, $2, 'huynh_truong', $3, $4)`,
      [id, unitId, r.name, r.dharma ?? null],
    );
    await db.query(
      `insert into account (unit_id, member_id, email, is_admin) values ($1, $2, $3, $4)`,
      [unitId, id, r.email, r.admin ?? false],
    );
  }
}
