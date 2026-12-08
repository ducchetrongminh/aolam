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

/** Seeds as the owner role (bypasses row-level security). Returns the new ids. */
export async function seedUnit(owner: pg.Client, name: string): Promise<string> {
  const id = crypto.randomUUID();
  await owner.query(
    `insert into unit (id, name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, $2, '00004', 'Chùa Test', '1 Test', $3, 'draft', now(), 'x@example.com')`,
    [id, name, crypto.randomUUID()],
  );
  return id;
}

export async function seedLeader(
  owner: pg.Client,
  unitId: string,
  email: string,
  o: { name?: string; status?: "active" | "inactive"; admin?: boolean; positions?: string[] } = {},
): Promise<string> {
  const { rows } = await owner.query(
    `insert into member (unit_id, kind, full_name, status) values ($1, 'huynh_truong', $2, $3) returning id`,
    [unitId, o.name ?? email, o.status ?? "active"],
  );
  await owner.query(
    `insert into account (unit_id, member_id, email, is_admin) values ($1, $2, $3, $4)`,
    [unitId, rows[0].id, email, o.admin ?? false],
  );
  for (const kind of o.positions ?? [])
    await owner.query(`insert into "position" (unit_id, member_id, kind) values ($1, $2, $3)`, [
      unitId,
      rows[0].id,
      kind,
    ]);
  return rows[0].id;
}
