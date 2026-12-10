// Where the E2E specs seed data. Same variable and default as `src/db/migrate.ts`, so a private
// database (parallel sessions) only needs MIGRATE_DATABASE_URL and DATABASE_URL set.
export const OWNER =
  process.env.MIGRATE_DATABASE_URL ?? "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";

// A Huynh trưởng is a `member` plus an `account` (ADR 0011).
type Db = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
};

/** A new unit id from the table's sequence (ADR 0015), for seeding a unit with a known id. */
export const newUnitId = async (db: Db): Promise<number> =>
  Number(
    (await db.query(`select nextval(pg_get_serial_sequence('unit', 'id'))::int as id`)).rows[0]?.id,
  );

export async function seedLeaders(
  db: Db,
  unitId: number,
  rows: { email: string; name: string; dharma?: string | null; admin?: boolean }[],
): Promise<void> {
  for (const r of rows) {
    const id = (
      await db.query(
        `insert into member (unit_id, kind, full_name, dharma_name) values ($1, 'huynh_truong', $2, $3) returning id`,
        [unitId, r.name, r.dharma ?? null],
      )
    ).rows[0]?.id;
    await db.query(
      `insert into account (unit_id, member_id, email, is_admin) values ($1, $2, $3, $4)`,
      [unitId, id, r.email, r.admin ?? false],
    );
  }
}
