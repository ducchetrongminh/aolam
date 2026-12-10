# Plan 005: Delete unit (Xóa toàn bộ đơn vị)

Spec: `./spec.md`

## Approach
Builds on spec 002's delete flow (`src/delete-unit.tsx`: managers only, confirm, type the unit's
name). A unit with no Đoàn sinh is still deleted at once (spec 002 AC D2, unchanged). A unit with
Đoàn sinh goes through the 7-day wait: the same two confirmations set `unit.delete_requested_at`;
a daily job deletes it for real once 7 days have passed. All of the unit's tables already
`ON DELETE CASCADE` from `unit` (ADR 0014 for the two exceptions and the guard).

- **Database (ADR 0014).** Column `delete_requested_at`; `unit_delete_guard` allows a delete when
  there is no Đoàn sinh, or the column is 7 days old; owner functions `request_unit_delete(unit)`
  and `cancel_unit_delete(unit)` check `p_unit = current_setting('app.unit_id')` so a manager
  only touches their own unit; `purge_expired()` also deletes units past the wait (it already runs
  daily, bypassing row-level security). The app role loses `UPDATE` on the column. Member foreign
  keys to `troop`/`squad` become `NO ACTION`.
- **App.** `unitGuard` (`src/unit.tsx`): while a unit waits, a manager may open only
  `/don-vi/<unit>/xoa*` (notice with the delete date, "Hủy xóa" button); everyone else gets a
  "đơn vị tạm ngưng" page (HTTP 423) and every other route, GET or POST, is refused.
  `unit_by_token` and `join_unit` treat a waiting unit as suspended (link, requests).
  `my_units` still lists it so a manager finds the cancel button.
- **Confirm page** shows the Neon recovery window and backup retention (from one constant in
  `src/delete-unit.tsx`, owner fills the real number), and a disabled "Tải dữ liệu (sắp có)" button.
- **Terms record.** `unit` is deleted whole, including `terms_accepted_by_email`, so the proof
  of consent the spec keeps needs a place that survives: a `terms_record` table without foreign
  key (`unit_id` plain, `version`, `accepted_at`, `accepted_by_email`), written when the unit is
  created and copied for existing units in the migration. No app role access except insert via
  `create_unit`.

## Data
- `unit.delete_requested_at timestamptz null` — not personal.
- `terms_record(unit_id, version, accepted_at, accepted_by_email*)` — `*` personal (email), kept
  by spec 002 as proof of consent.
- FKs `member → troop` and `member → squad`: `RESTRICT` → `NO ACTION`.

## Screens / routes
- `GET/POST /don-vi/<unit>/xoa`, `/xoa/xac-nhan` — as now; with Đoàn sinh it sets the wait.
- `GET /don-vi/<unit>/xoa` while waiting — notice, date, `POST /xoa/huy`.
- Suspended page for non-managers and the join link.

## Testing
| AC | Test | Task |
|---|---|---|
| Typing the name sets the wait, data intact | Integration `test/delete-unit.test.ts` | T2 |
| Wrong name changes nothing | Integration | T2 |
| Non-manager: no button, direct call refused | Integration | T2 |
| Waiting: manager sees notice and cancel; others and join link suspended | Integration `test/delete-unit.test.ts`, `test/join.test.ts` | T1 |
| Cancel restores the unit | Integration | T2 |
| After 7 days all data gone (every table with `unit_id`, as the existing `leftOver`), link says not found | DB test: `purge_expired()` with the column set to 8 days ago; guard refuses a delete at 6 days and an app-role delete with the column unset | T1 |
| Unit A deleted, B unchanged | Isolation test (`test/isolation.test.ts`) | T1 |
| Confirm page shows recovery window and disabled export button | Integration | T2 |
| Layout at 360 and 1280 | e2e `e2e/layout.spec.ts` | T3 |

## Decisions
- ADR 0014 (`docs/decisions/0014-delete-unit-with-members.md`), Proposed: PO accepts before build.

## Risks
- Cascade through `troop`, `squad`, `member`, `position`, `account` in one statement: the DB test
  deletes a unit with every kind of row (that is why `NO ACTION` is needed).
- A late cron means deletion after 7 days, never before; the wait is a minimum.
- Neon recovery window and backup length are not in the repo; the owner supplies the numbers
  before the confirm page ships (T2).
