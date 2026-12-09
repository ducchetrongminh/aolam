# aolam — agent guide

Unofficial web app for one local unit ("đơn vị cơ sở") of Gia Đình Phật Tử (GĐPT). One shared
deployment for all units; units never see each other's data (ADR 0006). Only a unit's Huynh trưởng
log in. Rules that can be checked are tests and CI checks: run them, and read the failure.
`docs/constitution.md` wins over everything else.

## Domain

- UI is Vietnamese only; code, commits, ADRs, `plan.md`, `tasks.md` English; `docs/domain/` and
  `spec.md` Vietnamese (ADR 0004). New domain terms go in `docs/domain/glossary.md`.
- `docs/domain/noi-quy-gdpt.md` is the source of truth for org rules; cite `NQ III.15.4.e`.
  Never invent org facts: ask the PO.
- In docs too, Đội/Chúng/Đàn are never "nhóm".
- Users of all ages, mostly on phones: clarity and large targets over flair; laptops must use the
  width. Look: bright, clean, green (`src/styles.css`).

## Commands (Node 22, PostgreSQL 16)

`npm ci`; start PostgreSQL (`docker compose up -d db`, or `createdb aolam` and
`psql -f docker/roles.sql`). Then `npm run typecheck`, `npm run lint` (`npx biome check --write .`
fixes), `npm test` (migrates first), `npm run e2e -- --trace off`, `npm run dev` (:8787),
`npm run build`. New migration: edit `src/db/schema.ts`, `npx drizzle-kit generate` (`--custom` for
SQL functions).

- Migrations run as `aolam_owner`, app and tests as `aolam_app` (`MIGRATE_DATABASE_URL`,
  `DATABASE_URL`). Parallel sessions: own database (`create database <n> owner aolam_owner`) and
  `E2E_PORT`. No Playwright browser: set `CHROMIUM_PATH`.
- Tests that seed Đoàn sinh clean up with `resetUnits(owner)`. The test `pg` client returns `date`
  as JS `Date` unless you set the parser as `test/doan-sinh-actions.test.ts` does.
- Local login: `TEST_LOGIN=1` enables `/dang-nhap-thu-nghiem?email=…`.

Open (PO has not decided): what comes after the Đoàn sinh list; exports for Phân ban.
