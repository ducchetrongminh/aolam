# aolam

Community (unofficial) web app for running the operations of one local unit of Gia Đình Phật Tử (GĐPT).

Built and maintained by Claude (engineering owner) under the direction of a human product owner. Start at [`docs/constitution.md`](docs/constitution.md).

## Development (Node 22, PostgreSQL 16)

```bash
npm ci
docker compose up -d db   # or: createdb aolam && psql -f docker/roles.sql
npm run typecheck && npm run lint && npm test && npm run e2e -- --trace off
npm run dev               # http://localhost:8787, needs DATABASE_URL (see playwright.config.ts)
```

- Migrations run as `aolam_owner` (`MIGRATE_DATABASE_URL`), the app and tests as `aolam_app`
  (`DATABASE_URL`). Parallel sessions on one machine: a database of their own
  (`create database <name> owner aolam_owner`) and `E2E_PORT`. No Playwright browser: set
  `CHROMIUM_PATH`.
- New migration: edit `src/db/schema.ts`, then `npx drizzle-kit generate` (`--custom` for SQL
  functions).
- Local login without Google: `TEST_LOGIN=1` enables `/dang-nhap-thu-nghiem?email=…`.
