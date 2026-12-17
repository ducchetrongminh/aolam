# Tasks 019: Staging environment

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [x] T1 Add `env.staging` (`aolam-staging`, `HYPERDRIVE_STAGING`) to `wrangler.jsonc` and create `.github/workflows/deploy-staging.yml` — covers AC 1
- [x] T2 Add `STAGING_BASIC_AUTH` in `src/env.ts`, implement `src/staging-gate.ts`, wire middleware in `src/app.tsx` and guard `/dang-nhap-thu-nghiem` in `src/auth.tsx` — covers AC 3, 4
- [x] T3 Render `STAGING` header badge and `noindex, nofollow` meta in `src/layout.tsx` when `APP_ENV === "staging"` — covers AC 2
- [x] T4 Add `test/staging.test.ts` covering badge, `noindex`, Basic Auth, `TEST_LOGIN` staging guard, and `wrangler.jsonc` invariants — covers AC 1–4
- [x] T5 Document staging provisioning (Neon, Cloudflare Hyperdrive, Cloudflare Access / Basic Auth, Worker secrets, GitHub Environment `staging`) in `docs/operations/runbook.md` — covers AC 5
- [x] T6 Provision Neon staging DB, Cloudflare Hyperdrive, secrets & GitHub `staging` environment, then verify live deploy on `staging` branch — covers AC 5
