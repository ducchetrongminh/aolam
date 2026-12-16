# Plan 023: Staging environment setup

Spec: `./spec.md`

## Approach
Extend the existing Cloudflare Workers + GitHub Actions deployment pipeline (ADR 0009) with a strictly isolated `staging` environment so migrations, secrets, Hyperdrive bindings, and Worker deployments never intersect `production`.

1. **Wrangler environment (`wrangler.jsonc`)**:
   - Add `env.staging` alongside `env.production`:
     - `name`: `"aolam-staging"`
     - `vars`: `{ "APP_ENV": "staging" }`
     - `hyperdrive`: `[{ "binding": "HYPERDRIVE", "id": "STAGING_HYPERDRIVE_ID" }]`
   - Never commit real IDs, credentials, or `TEST_LOGIN` in `wrangler.jsonc` (preserves ADR 0008 and existing `deploy.yml` safety grep).
2. **Dedicated GitHub Actions workflow (`.github/workflows/deploy-staging.yml`)**:
   - Triggered per PO answer to Open Question 1 (e.g., `push` to `staging` branch + `workflow_dispatch`).
   - Uses GitHub Actions Environment `staging` (isolated secrets & variables):
     - `vars.STAGING_DEPLOY_ENABLED == 'true'`
     - `vars.CLOUDFLARE_ACCOUNT_ID`, `vars.STAGING_HYPERDRIVE_ID`
     - `secrets.CLOUDFLARE_API_TOKEN`, `secrets.STAGING_MIGRATE_DATABASE_URL`
   - Steps: `npm ci` → validate `STAGING_HYPERDRIVE_ID` is non-empty and distinct from `HYPERDRIVE_ID` → `npm run css` → `npm run db:migrate` (against `STAGING_MIGRATE_DATABASE_URL`) → substitute `STAGING_HYPERDRIVE_ID` placeholder → `npx wrangler deploy --env staging`.
3. **Visual environment indicator (`src/layout.tsx`)**:
   - When `c.env.APP_ENV === "staging"`, render a small high-contrast `STAGING` badge beside the brand name in the header so testers immediately distinguish staging from prod.
4. **Runbook update (`docs/operations/runbook.md`)**:
   - Document step-by-step provisioning for:
     - Isolated Postgres staging DB (owner role `aolam_owner` + least-privilege `aolam_app` role with RLS enabled).
     - Cloudflare Hyperdrive config (caching disabled, matching ADR 0009) pointing to staging `aolam_app`.
     - Worker secrets on `--env staging` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_ORIGIN`, optional `TEST_LOGIN` per PO decision, R2/AI secrets if tested).
     - Google Cloud Console Authorized Redirect URI for staging.
     - GitHub Environment `staging` secrets/variables setup.

## Data
- Zero schema changes to application tables.
- Provision a completely separate PostgreSQL database (or Neon/Supabase branch) for staging; run `npm run db:migrate` cleanly from scratch.
- Seed only synthetic/demo data on staging (never dump production member data — constitution VI).

## Screens / routes
- No new routes; optional `STAGING` badge rendered in `Layout` header only when `APP_ENV === "staging"`.

## Testing
- Dry-run validation: verify `wrangler.jsonc` parses cleanly for both `--env production` and `--env staging` (`npx wrangler deploy --dry-run --env staging`).
- Verify `.github/workflows/deploy.yml` production safety check (`grep TEST_LOGIN wrangler.jsonc`) still passes untouched.
- Post-deploy smoke test on staging URL: health/home load, login flow, create/read/write demo unit, confirm zero changes in production DB, confirm `STAGING` badge is visible on staging and absent on production.

## Decisions
- Use a separate GitHub Actions workflow (`deploy-staging.yml`) and a dedicated GitHub `staging` Environment rather than sharing secrets with `production`, preventing accidental credential cross-wiring.
- Keep `STAGING_HYPERDRIVE_ID` placeholder distinct from `HYPERDRIVE_ID` in `wrangler.jsonc` so `sed` in `deploy.yml` and `deploy-staging.yml` can never overwrite the wrong block.

## Risks
- **Credential mix-up**: If `STAGING_MIGRATE_DATABASE_URL` or `STAGING_HYPERDRIVE_ID` accidentally points to production, staging migrations or test writes would hit live data. Mitigate by asserting `STAGING_HYPERDRIVE_ID != HYPERDRIVE_ID` in CI and storing secrets under scoped GitHub Environments (`production` vs `staging`).
- **Public access to `TEST_LOGIN`**: If PO allows `TEST_LOGIN=1` on staging, restrict staging behind Cloudflare Access (Zero Trust email allowlist) or disable `TEST_LOGIN` and use real Google OAuth + password accounts.
- **Cron jobs**: `triggers.crons` at top-level `wrangler.jsonc` is inherited unless overridden; decide whether `env.staging` keeps daily `purge_expired()` or sets `"triggers": { "crons": [] }`.
