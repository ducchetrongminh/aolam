# Tasks 017: AI full access

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's "Testing" table.
ADRs 0033–0035 are Accepted (PO, 2026-12-12); tasks can start in order once this plan is merged. Each task updates
`docs/domain/glossary.md` with the code names it introduces and runs `/security-review` before its PR;
screen tasks run `/uiux` and the phone/laptop screenshot review (shown in the session, never committed).
**Grouping:** T1–T3 are the foundation, in order, one PR each. Group tasks T4–T11 are independent of each
other once T3 is merged; where "ship with" is noted, one PR is fine. Each group task = extract the web rule
into a shared function (page tests unchanged) + read tools + the group's actions + tests.

- [x] T1 Scopes and who may connect (ADR 0033): migration (`ai_connection.scope`, backfill, `ai_audit.tool_group`
  and `action`, `ai_touch`, `ai_preview.kind` constraint, `ai_token_lookup` returns scope, purge, `APP_FUNCTIONS`
  and catalog test); `AI_GROUPS` table with group and access on every existing tool; guard allows any active
  Huynh trưởng and filters `tools/list` and `tools/call` by scope; consent page toggles (off by default);
  "Kết nối AI" page open to all leaders — covers P1, P2, P3 (guard part), P5, L3
- [x] T2 Field classification (ADR 0034): `ai-schema.ts` map for every AI-visible table, test that fails on an
  unclassified column, projection helpers, `describe_schema` generated from the map; guardian name moves to
  write-only; the PII scan harness (`test/ai-pii.ts`) — covers P6, W6 (harness)
- [x] T3 Write kit: `defineWrite` and the group pair with an `action` union, fingerprint of current row
  values, confirm under `FOR UPDATE`, write weight 5 in the rate limit, audit with group and action,
  `ai_touch` writes and the "Do AI" mark on the four detail pages; move the existing import and edit tools onto
  it with unchanged tests — covers W1, W2, W4, W5, L1, L2 (kit part)
- [x] T4 Members and structure (ship with T5): `get_member` with all `read` columns, `set_status`,
  `transfer` (with the Drive folder move), `set_study_level` / tự học, `list_squads`, `create_squad`,
  `rename_squad`, `assign_squad`; extract the writes from `doan-sinh-actions.tsx` and `doan.*` pages — covers
  R1, W3, W6, B2, L2
- [x] T5 Leaders: `list_leaders`, `get_leader`, `update_leader`, `update_leader_record`, `set_leave`,
  `return_leader`; extract writes from `leaders.tsx`, `leader-record.tsx`; PII fields write-only — covers R1,
  W3, W6, B3
- [x] T6 Attendance (ship with T7): `get_week`, `get_headcount`, `get_roll_call`, history, `set_headcount`,
  `set_roll_call`; extract from `headcount.tsx`, `roll-call.tsx`; preview flags overwrites — covers R1, W3, A1,
  A2
- [x] T7 Activities: `list_activities`, `get_activity`, `create_activity`, `update_activity`,
  `set_activity_roll_call`; extract from `activity.tsx` (`activity-rules.ts` already pure) — covers R1, W3, A3
- [x] T8 Assets (ship with T9): `list_assets`, `get_asset`, `create_asset`, `update_asset`, `set_quantity`;
  extract from `assets.tsx` — covers R1, W3, B1
- [x] T9 Unit info and guide: `get_unit`, `update_unit` (managers), `get_guide` (spec 010 articles); extract
  from `unit-info.tsx` — covers R1, W3, B3
- [x] T10 Drive tree: `list_files`, `create_folder`, `rename_folder`, `rename_file`; extract from
  `drive-files.tsx` (`drive-tree.ts` helpers already pure); fake Drive tests — covers R1, W3, B4
- [x] T11 Upload spike and tools (ADR 0035): **first** measure CPU and memory of base64 → Drive at 100 KB,
  500 KB, 1 MB on the free plan and set `AI_UPLOAD_MAX`; stop and ask the PO if no useful size fits; then
  `preview_upload`, `confirm_upload`, over-limit message — covers U1, U2
- [x] T12 Consent and connection UI: group descriptions and PII sentence, connection list shows groups,
  audit log group filter, Playwright e2e; `/uiux` — covers G1
- [ ] T13 Terms, consent wording and real-client check: extend spec 016 T7 (all leaders can connect; AI sees
  names, attendance, activities of children; PII is write-only) and T8 runbook and PO checklist (each provider:
  connect with a scope, read, preview a write, confirm, upload a small file, revoke; record which tools each
  provider calls correctly); spec 010 guide article updated — no code AC; gate for real data

Build notes (PR, 2026-12-12): T13 stays unticked: terms applied (version 2026-12-13, Điều 8/10/12; template in the runbook), PO to read the wording; the
checklist in `docs/operations/runbook.md` needs real provider runs. Deviations: existing `preview_import` and
`preview_member_edit` stay as their own tools (tests unchanged) beside the kit instead of moving onto it; the
UI word for a group is "mục" (the repo rule keeps "nhóm" for Đội/Chúng/Đàn); `AI_UPLOAD_MAX` is 100 KB until
measured on the real plan; the audit has no size column, so uploads log group, action and count only.
