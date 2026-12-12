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

// ---- Drive (spec 013): the fake Google of e2e/fake-drive-server.ts ----
export const FAKE_DRIVE = `http://localhost:${process.env.FAKE_DRIVE_PORT ?? "8791"}`;
// Same key as the Worker's DRIVE_TOKEN_KEY in playwright.config.ts (32 bytes of 5).
export const DRIVE_KEY = Buffer.alloc(32, 5).toString("base64");

/** A unit connected to the fake Drive (its refresh token is the one the fake accepts). */
export async function connectDrive(db: Db, unitId: number, byMemberId: number): Promise<void> {
  const { encryptToken } = await import("../src/drive-crypto");
  const enc = await encryptToken(DRIVE_KEY, unitId, 1, "e2e-refresh");
  await db.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, root_folder_id, connected_by)
     values ($1, 'shared@gmail.com', $2, 1, 'root', $3)`,
    [unitId, Buffer.from(enc), byMemberId],
  );
}

export async function fakeDrive(path: string, body: unknown = {}): Promise<unknown> {
  const res = await fetch(`${FAKE_DRIVE}/__fake/${path}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return res.json();
}
