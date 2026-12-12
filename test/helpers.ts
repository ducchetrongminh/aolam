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
export async function seedUnit(owner: pg.Client, name: string): Promise<number> {
  const { rows } = await owner.query(
    `insert into unit (name, commune, temple_name, temple_address, join_token, terms_version, terms_accepted_at, terms_accepted_by_email)
     values ($1, '00004', 'Chùa Test', '1 Test', $2, 'draft', now(), 'x@example.com') returning id`,
    [name, crypto.randomUUID()],
  );
  await owner.query(`insert into register_sequence (unit_id) values ($1)`, [rows[0].id]);
  return rows[0].id;
}

/** An id no row has: ids come from sequences starting at 1 (ADR 0015). */
export const MISSING_ID = 2_000_000_000;

export async function seedLeader(
  owner: pg.Client,
  unitId: number,
  email: string,
  o: { name?: string; status?: "active" | "inactive"; admin?: boolean; positions?: string[] } = {},
): Promise<number> {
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

/** Deletes every unit; Đoàn sinh first, because the database refuses to delete a unit that has any. */
export async function resetUnits(owner: pg.Client) {
  await owner.query(`delete from member where kind = 'doan_sinh'`);
  await owner.query(`delete from unit`);
}

export async function seedTroop(
  owner: pg.Client,
  unitId: number,
  o: { name?: string; branch?: "dong" | "thieu" | "thanh"; gender?: "nam" | "nu" | "chung" } = {},
): Promise<number> {
  const { rows } = await owner.query(
    `insert into troop (unit_id, name, branch, gender) values ($1, $2, $3, $4) returning id`,
    [unitId, o.name ?? "Đoàn Thử", o.branch ?? "thieu", o.gender ?? "chung"],
  );
  return rows[0].id;
}

export async function seedSquad(
  owner: pg.Client,
  unitId: number,
  troopId: number,
  name = "Đội Thử",
  kind: "doi" | "chung" | "dan" = "doi",
): Promise<number> {
  const { rows } = await owner.query(
    `insert into squad (unit_id, troop_id, name, kind) values ($1, $2, $3, $4) returning id`,
    [unitId, troopId, name, kind],
  );
  return rows[0].id;
}

/** A Đoàn sinh, seeded as the owner role (bypasses row-level security). Fake names only. */
export async function seedDoanSinh(
  owner: pg.Client,
  unitId: number,
  troopId: number,
  o: {
    name?: string;
    dharma?: string;
    birth?: string;
    gender?: "nam" | "nu";
    status?: "active" | "inactive" | "transferred";
    squadId?: number;
    squadRole?: "leader" | "assistant";
    joinedOn?: string;
    vowOn?: string;
    level?: string;
    guardianName?: string;
    guardianPhone?: string;
  } = {},
): Promise<number> {
  const { rows } = await owner.query(
    `insert into member (unit_id, kind, full_name, dharma_name, birth_date, gender, troop_id, squad_id,
       squad_role, status, joined_on, vow_on, current_level, guardian_name, guardian_phone)
     values ($1, 'doan_sinh', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning id`,
    [
      unitId,
      o.name ?? "Nguyễn Văn An",
      o.dharma ?? null,
      o.birth ?? "2012-05-01",
      o.gender ?? "nam",
      troopId,
      o.squadId ?? null,
      o.squadRole ?? null,
      o.status ?? "active",
      o.joinedOn ?? null,
      o.vowOn ?? null,
      o.level ?? "huong_thien",
      o.guardianName ?? null,
      o.guardianPhone ?? null,
    ],
  );
  return rows[0].id;
}

/** Form fields for a POST; ids are numbers (ADR 0015) and are sent as text. */
export type Form = Record<string, string | number>;
export const formBody = (f: Form) =>
  new URLSearchParams(Object.entries(f).map(([k, v]) => [k, String(v)]));
