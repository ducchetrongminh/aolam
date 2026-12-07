# Runbook: deploy and operate (ADR 0009, 0010)

Production = Cloudflare Worker (+ static files, daily cron) → Hyperdrive (caching off) → Neon
PostgreSQL in Singapore. Deploys run from `.github/workflows/deploy.yml` on merge to `main`:
migrate as `aolam_owner`, then `wrangler deploy --env production`.
Test units and fake data only until the gates in ADR 0010 are met.

## One-time setup (needs the PO's accounts)

1. **Neon** (free, region `aws-ap-southeast-1`): create a project and the `aolam` database. The
   console's roles join `neon_superuser`, so create the two roles with SQL, as the project
   owner, using real passwords: the statements in `docker/roles.sql` (owner owns the database;
   app role `NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB`). Run the migrations once as the
   owner (the workflow does it from then on). `npm test` has a catalog check; run it locally
   against a copy if unsure the app role has no extra rights.
2. **Cloudflare**: create a Hyperdrive config for the Neon database as `aolam_app`, **caching
   disabled**. Note its id. Create an API token limited to "Edit Cloudflare Workers" and
   Hyperdrive read.
3. **GitHub** (repository settings):
   - Secrets: `CLOUDFLARE_API_TOKEN`, `MIGRATE_DATABASE_URL` (owner role; Neon's direct, non-pooler connection string).
   - Variables: `CLOUDFLARE_ACCOUNT_ID`, `HYPERDRIVE_ID`, then `DEPLOY_ENABLED` = `true`.
4. **Google OAuth**: create the OAuth client; keep the consent screen in **Testing** and list
   the test accounts (max 100). Redirect URI: `https://<worker>.workers.dev/dang-nhap/google/phan-hoi`. Store the keys as Worker secrets, never in the repo:
   `npx wrangler secret put GOOGLE_CLIENT_ID --env production`, same for `GOOGLE_CLIENT_SECRET`.
5. Merge to `main`; the Deploy workflow runs. It fails if `TEST_LOGIN` is in `wrangler.jsonc` or
   a production secret. The code also ignores it when `APP_ENV` is `production`.

## Checks after the first deploy

- Open the site, log in with a listed account, create a unit, delete it.
- **Idle cost:** leave it idle a few days, then read Neon's compute hours. If Hyperdrive keeps
  the database awake (cap: 100 compute-hours a month), tell the PO; the plan's fallback is a
  paid plan or option 2 of ADR 0009.
- **Query use:** Cloudflare dashboard → Hyperdrive; free cap is about 100,000 queries a day.
- Cron: `purge_expired()` runs daily at 20:17 UTC; check the Worker's cron logs once.

## Backups and restore (before real data, ADR 0010)

Not done yet. Needed: nightly encrypted dump stored off Neon, an alert when it fails or is
stale, and a restore drill into a scratch database. Record the drill here when done.

## Moving off the free tiers

The app only needs `DATABASE_URL`, Google keys and `APP_ENV`. To leave Cloudflare or Neon:
dump, restore into the new PostgreSQL 16, point `DATABASE_URL` at it, run `docker/roles.sql`
equivalents first. A Node entry point is not written yet (ADR 0009).
