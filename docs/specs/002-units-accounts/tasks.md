# Tasks 002: Units, accounts, login, roles

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's
"Testing" table. T1–T11 need ADRs 0006, 0007 and 0008 Accepted; T12 also needs ADR 0009.

- [ ] T1 Project skeleton: Django project, settings from environment variables, PostgreSQL
  with owner and app roles, test runner running as the app role, catalog test for forced
  row-level security, shared Vietnamese mobile layout, Playwright phone-layout check,
  GitHub Actions CI (tests + lint), `docker compose` for local PostgreSQL. Update
  `CLAUDE.md` (stack, build/test/run commands; close the "Open decisions" item) — covers
  I4 (catalog test), G1 (layout)
- [ ] T2 Google login (Authlib), 30-day sliding sessions, logout, return to the page
  first asked for, in-app-browser help on the login page, dev-only fake login —
  covers L1, L6, L7
- [ ] T3 Province/commune reference data (official 2025 list, source cited); `Unit`,
  `Leader`, `Position` (Thường vụ kinds) tables with row-level security;
  `units_in_commune`; terms placeholder page; "Tạo đơn vị" — covers C1–C5, I1, I4
- [ ] T4 Unit page decorator (unit from URL, active-leader check, roles from the
  database); `my_units`, `cancel_my_request`; "Đơn vị của tôi"; landing rule and
  `last_unit` cookie; unit home page — covers L1–L5, J9 (cancel), I2, I3
- [ ] T5 Join link and allowlist: `AllowedEmail`, `JoinRequest`, `unit_by_token`,
  `join_unit`; join link page and its messages; "Mời Huynh trưởng" (share, copy, Đổi link,
  allowlist add/remove) — covers J1–J7, J12, J13, P11, I1, I4
- [ ] T6 Join requests for managers: list, approve, reject, pending count on unit home,
  daily expiry job — covers J8, J9 (expiry), J10, J11, P11, I1
- [ ] T7 Leaders list, Đã nghỉ list, edit names, set status, delete leader, leave unit,
  edit unit info, last-manager guard — covers R1–R5, D1, U1, L5, P8, P11, I1, I3
- [ ] T8 Thường vụ positions and admin: assign/remove, who may grant key positions, no
  self-grant, single-holder rule, single-manager reminder — covers P1–P4, P7–P9, P11, I1
- [ ] T9 `Troop` table (spec 001 fields, no screens); Đoàn trưởng / Đoàn phó positions and
  giao tạm; cascade on Đoàn delete — covers P4–P7, P10, P11, I1
- [ ] T10 Delete a unit without Đoàn sinh (two confirmations) — covers D2, P11, I1
- [ ] T11 After spec 001 adds `Member`: hide "Xóa đơn vị" and refuse deletion when the unit
  has any Đoàn sinh — covers D3
- [ ] T12 Deployment per ADR 0009: production compose file, HTTPS, automatic security
  updates, nightly encrypted backup off the server, restore drill, uptime alert, daily
  jobs, runbook in `docs/operations/`. Needs the PO's server account, domain and Google
  OAuth client — no AC; required before real use
