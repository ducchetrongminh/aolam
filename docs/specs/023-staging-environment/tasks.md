# Tasks 023: Staging environment setup

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [ ] T1 Confirm open questions 1–4 with PO / Engineering Owner (trigger branch, DB/Hyperdrive provisioning, auth/`TEST_LOGIN` policy, domain & badge)
- [ ] T2 Provision isolated staging PostgreSQL database (`aolam_owner` + `aolam_app`), Cloudflare Hyperdrive config, Worker secrets, and GitHub `staging` Environment variables/secrets — covers AC 1, 2
- [ ] T3 Add `env.staging` block to `wrangler.jsonc` (with distinct `STAGING_HYPERDRIVE_ID` placeholder and `APP_ENV: "staging"`) — covers AC 1, 3
- [ ] T4 Add `.github/workflows/deploy-staging.yml` with safety guard (`STAGING_HYPERDRIVE_ID != HYPERDRIVE_ID`), CSS build, migrate & deploy — covers AC 1, 3
- [ ] T5 Add subtle `STAGING` header badge in `src/layout.tsx` when `APP_ENV === "staging"` — covers AC 2
- [ ] T6 Update `docs/operations/runbook.md` with staging provisioning and reset instructions — covers AC 4
- [ ] T7 Run first staging deploy & end-to-end smoke test on staging URL (confirming production untouched) — covers AC 1–3
