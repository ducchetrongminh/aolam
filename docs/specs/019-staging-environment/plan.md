# Plan 019: Staging environment

Spec: `./spec.md`

## Approach
Extend the existing Cloudflare Workers + Neon + GitHub Actions deployment pipeline (ADR 0009) with an isolated `staging` environment and defense-in-depth access protection when `TEST_LOGIN` is enabled.

- **Wrangler config (`wrangler.jsonc`)**:
  - Add `env.staging` with `name: "aolam-staging"`, `vars: { "APP_ENV": "staging" }`, and `hyperdrive: [{ "binding": "HYPERDRIVE", "id": "HYPERDRIVE_STAGING" }]`.
  - Using `HYPERDRIVE_STAGING` (which does NOT contain the substring `HYPERDRIVE_ID`) guarantees that `.github/workflows/deploy.yml`'s `sed -i "s/HYPERDRIVE_ID/..."` can never accidentally touch the staging block.
  - Never place `TEST_LOGIN` in `wrangler.jsonc` so production safety checks stay untouched.
- **Staging workflow (`.github/workflows/deploy-staging.yml`)**:
  - Triggers on `push` to `staging` and `workflow_dispatch`, gated by `vars.STAGING_DEPLOY_ENABLED == 'true'`.
  - Uses GitHub Actions `environment: staging` with `concurrency: deploy-staging`.
  - Guards before migrating: verifies `STAGING_HYPERDRIVE_ID` is non-empty and differs from `vars.HYPERDRIVE_ID` (preventing accidental writes to production).
  - Runs `npm ci` → `npm run css` → `npm run db:migrate` (with `secrets.STAGING_MIGRATE_DATABASE_URL`) → replaces `HYPERDRIVE_STAGING` → `npx wrangler deploy --env staging`.
- **Staging access gate (`src/env.ts`, `src/staging-gate.ts`, `src/app.tsx`, `src/auth.tsx`)**:
  - `STAGING_BASIC_AUTH?: string` (`user:pass`, set as a Worker secret on `--env staging`).
  - `stagingGate` middleware runs immediately after `parseEnv`: active ONLY when `APP_ENV === "staging"` and `STAGING_BASIC_AUTH` is non-empty, skipping AI/MCP and OAuth protocol routes (`/mcp`, `/oauth/*`, `/.well-known/*`) because they carry their own auth (Bearer token / OAuth / login session) and would collide with the single HTTP `Authorization` header. Compares credentials in constant time using SHA-256 digests (`crypto.subtle.digest`) so password lengths and prefixes never leak; returns `401` + `WWW-Authenticate: Basic realm="Ao Lam Staging", charset="UTF-8"` + `Cache-Control: no-store` on failure.
  - `isStagingProtected(env)`: returns true on `staging` ONLY when `STAGING_BASIC_AUTH` is configured (never trusts an unverified `Cf-Access-Jwt-Assertion` header). `GET /dang-nhap-thu-nghiem` in `src/auth.tsx` refuses (`404`) on `staging` unless `isStagingProtected` is true, preventing an accidentally exposed `TEST_LOGIN`.
- **Visual badge & crawler block (`src/layout.tsx`)**:
  - Reads `APP_ENV === "staging"` via `getContext()`. Renders `<meta name="robots" content="noindex, nofollow" />` in `<head>` and an amber `STAGING` badge next to the brand name in `<header>`.
- **Operations documentation (`docs/operations/runbook.md`)**:
  - Adds a complete `## Staging environment (spec 019)` setup guide covering Neon staging DB/branch (`aolam_owner` + `aolam_app`), Cloudflare Hyperdrive, Cloudflare Access / `STAGING_BASIC_AUTH`, Worker secrets, and GitHub `staging` environment setup.

## Data
- No database schema changes or new tables.
- Staging uses its own separate PostgreSQL 16 database (or Neon branch) with identical migrations (`npm run db:migrate`) and synthetic/demo data only (constitution VI).

## Screens / routes
- No new user routes.
- Existing header in `src/layout.tsx` displays an amber `STAGING` badge only when `APP_ENV === "staging"`.

## Testing
- `test/staging.test.ts`:
  - Verifies `STAGING` badge + `noindex, nofollow` meta appear on `APP_ENV = "staging"` and are absent on `APP_ENV = "production"` and local dev.
  - Verifies `STAGING_BASIC_AUTH` enforces `401` on missing/wrong credentials and `200` on valid credentials on `staging`, and is ignored on `production`.
  - Verifies `/dang-nhap-thu-nghiem` requires `STAGING_BASIC_AUTH` on `staging` (refuses forged `Cf-Access-Jwt-Assertion` headers with `404`), remains `404` on `production`, and remains unaffected in local dev.
  - Verifies `/mcp`, `/oauth/*`, and `/.well-known/*` bypass Basic Auth on staging so AI connections (spec 016) remain testable.
  - Verifies `wrangler.jsonc` structure (`aolam-staging`, `HYPERDRIVE_STAGING` non-overlapping with `HYPERDRIVE_ID`, no `TEST_LOGIN`).
- Full CI checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (including `wrangler deploy --dry-run --env staging`).

## Decisions
- Requires `STAGING_BASIC_AUTH` for `TEST_LOGIN` on staging rather than trusting an unverified `Cf-Access-Jwt-Assertion` header. Cloudflare Access (Zero Trust) can still be layered in front of `aolam-staging` as an extra perimeter gate; full JWT verification against Cloudflare Access certs can be added later if an operator wants Access-only without `STAGING_BASIC_AUTH`.
- Keeps `HYPERDRIVE_STAGING` placeholder string disjoint from `HYPERDRIVE_ID` to guarantee `deploy.yml` and `deploy-staging.yml` never cross-modify each other's config block.

## Risks
- If an operator accidentally puts production's Neon connection string into `STAGING_MIGRATE_DATABASE_URL`, staging migrations would run against production. Mitigated by storing staging credentials in a separate GitHub `staging` environment, documenting separate Neon branches/DBs in `runbook.md`, and checking `STAGING_HYPERDRIVE_ID != HYPERDRIVE_ID` in CI.
- `/mcp`, `/oauth/*`, and `/.well-known/*` bypass Basic Auth so AI clients can test OAuth/MCP flows on staging; each of those routes enforces its own authentication (`/mcp` requires a valid Bearer token, `/oauth/authorize` requires an active logged-in session behind `/dang-nhap`).
