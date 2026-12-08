# Tasks 002: Units, accounts, login, roles

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's
"Testing" table. ADRs 0006–0009 are Accepted; tasks can start in order.
Each task updates `docs/domain/glossary.md` with the code names it introduces.

- [x] T1 Project skeleton: Hono on Cloudflare Workers (Wrangler), TypeScript strict,
  Drizzle with `pg` (one client per request on Workers), Zod, Tailwind CLI, Biome, Vitest, Playwright; environment variables
  validated with Zod; PostgreSQL with owner and app roles, tests running as the app role,
  `withUnit`, catalog test for row-level security and the app role's rights (no
  ownership, superuser, bypass, or membership in a role with any of them); shared
  Vietnamese mobile layout; Playwright phone-layout check; GitHub Actions CI (type
  check, lint, tests, build); `docker compose` for local PostgreSQL. Update `CLAUDE.md`
  (stack, build/test/run commands) — covers I4 (catalog test), G1 (layout)
- [x] T2 Google login (openid-client), `Session` table and session functions, middleware
  (cookie renewal, `recent_units`), 30-day sliding sessions, logout, return to the page
  first asked for, in-app-browser help on the login page, test login for E2E — covers
  L1, L6, L7
- [x] T3 `Unit`, `Leader`, `Position` (Thường vụ kinds) tables with row-level security;
  `withUnit` guard on unit routes (unit from URL, active-leader check, role flags); unit
  home page; `my_units` (units part); "Đơn vị của tôi"; landing rule and `recent_units`
  cookie — covers L1–L5, I1–I4
- [x] T4 Province/commune reference data (official 2025 list, source cited);
  `units_in_commune`; terms placeholder page; "Tạo đơn vị" with the first Đoàn and the
  creator's positions. The `Troop` table and the Đoàn position kinds (with `troop`) move here
  from T9, because the create page enters Đoàn (spec amended after this plan was written) —
  covers C1–C5, I1, I4
- [x] T5 Join link and allowlist: `AllowedEmail`, `JoinRequest`, `unit_by_token`,
  `join_unit`, `cancel_my_request`; join link page and its messages; pending requests in
  "Đơn vị của tôi"; "Mời Huynh trưởng" (share, copy, Đổi link, allowlist add/remove) —
  covers L3 (requests), J1–J7, J9 (cancel), J12, J13, P11, I1, I4
- [x] T6 Join requests for managers: list, approve, reject, pending count on unit home,
  `purge_expired()` — covers J8, J9 (expiry), J10, J11, P11, I1
- [x] T7 Leaders list, Đã nghỉ list, edit names, set status, delete leader, leave unit,
  edit unit info, last-manager guard; terms record kept on leader delete (plan, Risks) — covers R1–R5, D1, U1, L5, P8, P11, I1, I3
- [x] T8 Thường vụ positions and admin: assign/remove, who may grant key positions, no
  self-grant, single-holder rule, single-manager reminder — covers P1–P4, P7–P9, P11, I1
- [x] T9 Đoàn trưởng / Đoàn phó assignment after creation (single-holder and at most 2 Đoàn phó
  rules, indexes), `TroopAssignment` (giao tạm; `retire()` in `src/leaders.tsx` must also clear it), `troops_in_charge`; the `Troop` table and
  the cascade on Đoàn delete already exist (T4) — covers P4–P7, P10, P11, I1
- [x] T10 Delete a unit without Đoàn sinh (two confirmations) — covers D2, P11, I1
- [ ] T11 In the same PR that adds spec 001's `Member` (with `unit_id` `ON DELETE
  RESTRICT`): hide "Xóa đơn vị" and refuse deletion when the unit has any Đoàn sinh —
  covers D3
- [ ] T12 Deployment per ADR 0009: Cloudflare Worker, Neon (Singapore) with owner and app
  roles created by SQL, Hyperdrive with caching off (checked), daily cron trigger,
  GitHub Actions deploy (migrate, then deploy) on merge to `main`, fails if production
  sets `TEST_LOGIN`; Google OAuth consent screen in "Testing" with listed test accounts;
  check after a few idle days that Hyperdrive does not keep Neon awake (compute-hours
  cap); runbook in `docs/operations/` (added to `CLAUDE.md`'s "Where things live").
  Needs the PO's Cloudflare, Neon and Google accounts — no AC. Repo side done (config, deploy workflow off until `DEPLOY_ENABLED`, runbook); account setup and the idle-days check are the PO's steps in the runbook, so this stays unticked until they are done. Backups and a restore
  drill come before real data (ADR 0010)
- [ ] T13 Members and accounts (ADR 0011, after the PO accepts it): create `member` (kind, name,
  dharma name, status, the common profile columns) and `account` (`member_id`, `email`,
  `is_admin`); migrate `leader` rows into them (test data only); repoint `position`,
  `troop_assignment`, join approval, "Mời Huynh trưởng", leaders pages, `unitGuard`, `retire()`,
  delete leader, `my_units`/`join_unit` SQL functions and tests; drop `leader`; glossary
  (`Leader` → `Member` kind `huynh_truong` + `Account`). No change for users; must be done before
  spec 001 T2 — covers the same AC as T3–T9 again (regression), I1, I3
