// Where the E2E specs seed data. Same variable and default as `src/db/migrate.ts`, so a private
// database (parallel sessions) only needs MIGRATE_DATABASE_URL and DATABASE_URL set.
export const OWNER =
  process.env.MIGRATE_DATABASE_URL ?? "postgres://aolam_owner:aolam_owner@localhost:5432/aolam";
