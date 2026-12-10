import type pg from "pg";

// ADR 0007's one policy, as pg_get_expr prints it with spaces removed.
const POLICY = "(unit_id=(NULLIF(current_setting('app.unit_id'::text,true),''::text))::integer)";

// The same policy on `unit`, which is keyed by its own id.
const UNIT_POLICY = POLICY.replace("unit_id", "id");

/**
 * Catalog check of ADR 0007: returns what is wrong with the database's isolation setup
 * (empty = fine). The app role must be unable to bypass row-level security, and every
 * table with a unit_id must have row-level security and a policy.
 */
export async function isolationProblems(
  client: pg.Client,
  appRole = "aolam_app",
  allowedFunctions: string[] = [],
): Promise<string[]> {
  const problems: string[] = [];
  const q = async (text: string, values: unknown[] = []) =>
    (await client.query(text, values)).rows as Record<string, string>[];

  // The app role and every role it is a member of, directly or not.
  const roles = await q(
    `with recursive r as (
       select oid from pg_roles where rolname = $1
       union select m.roleid from pg_auth_members m join r on m.member = r.oid)
     select rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles
     where oid in (select oid from r)`,
    [appRole],
  );
  if (roles.length === 0) problems.push(`role ${appRole} does not exist`);
  for (const r of roles) {
    if (r.rolsuper) problems.push(`${r.rolname} is a superuser`);
    if (r.rolbypassrls) problems.push(`${r.rolname} has BYPASSRLS`);
    if (r.rolcreaterole) problems.push(`${r.rolname} can create roles`);
    if (r.rolcreatedb) problems.push(`${r.rolname} can create databases`);
  }

  // Ownership by any of those roles.
  const owned = await q(
    `with recursive r as (
       select oid from pg_roles where rolname = $1
       union select m.roleid from pg_auth_members m join r on m.member = r.oid)
     select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relowner in (select oid from r) and n.nspname = 'public'
     union all
     select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where p.proowner in (select oid from r) and n.nspname = 'public'`,
    [appRole],
  );
  for (const o of owned) problems.push(`${appRole} owns ${o.name}`);

  if ((await q(`select has_schema_privilege($1, 'public', 'CREATE') as c`, [appRole]))[0]?.c)
    problems.push(`${appRole} can create objects in schema public`);

  // Every table with a unit_id column: row-level security on, at least one policy.
  const tables = await q(
    `select c.relname, c.relrowsecurity,
       (select count(*) from pg_policy p where p.polrelid = c.oid and p.polpermissive
          and p.polcmd = '*' and p.polroles = '{0}'
          and replace(pg_get_expr(p.polqual, p.polrelid), ' ', '') = $1) as policies
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     join pg_attribute a on a.attrelid = c.oid and a.attname = 'unit_id' and not a.attisdropped
     where n.nspname = 'public' and c.relkind in ('r', 'p')`,
    [POLICY],
  );
  for (const t of tables) {
    if (!t.relrowsecurity) problems.push(`${t.relname} has unit_id but no row-level security`);
    if (Number(t.policies) === 0) problems.push(`${t.relname} has unit_id but no standard policy`);
  }

  // `unit` has no unit_id column; it is isolated by its own id.
  const unit = await q(
    `select c.relrowsecurity,
       (select count(*) from pg_policy p where p.polrelid = c.oid and p.polpermissive
          and p.polcmd = '*' and p.polroles = '{0}'
          and replace(pg_get_expr(p.polqual, p.polrelid), ' ', '') = $1) as policies
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'unit'`,
    [UNIT_POLICY],
  );
  if (unit[0] && (!unit[0].relrowsecurity || Number(unit[0].policies) === 0))
    problems.push("unit has no row-level security or no standard policy");

  // Functions the app role may call: only the listed ones (T2 onwards).
  const funcs = await q(
    `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege($1, p.oid, 'EXECUTE')`,
    [appRole],
  );
  for (const f of funcs) {
    if (!allowedFunctions.includes(f.name ?? "")) problems.push(`${appRole} can call ${f.name}()`);
  }
  return problems;
}
