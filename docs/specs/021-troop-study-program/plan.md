# Plan 021: Troop study program

Spec: `./spec.md`.

## Approach
Add a unit-isolated `study_lesson` table with standard PostgreSQL RLS (`unit_isolation`), composite
FK `(unit_id, troop_id) -> troop(unit_id, id) ON DELETE CASCADE`, and partial-column FK
`(unit_id, saved_by) -> member(unit_id, id) ON DELETE SET NULL (saved_by)`. Serve the feature under
`/don-vi/:unit/tu-hoc` using Hono SSR JSX with zero required client JS (progressive date picker &
popover close script only), matching the responsive List/Table pattern of `src/doan-sinh.tsx`.

## Files
- `src/db/schema.ts` — export `STUDY_SUBJECTS`, `STUDY_STATUSES`, and `studyLesson` table with checks
  and `isolation(t.unitId)`.
- `drizzle/0040_study_lesson.sql` + `drizzle/meta/0040_snapshot.json` + `drizzle/meta/_journal.json`
  — migration generated with `drizzle-kit generate`, plus `saved_by` `ON DELETE SET NULL (saved_by)`
  FK and `GRANT` statements for `aolam_app` (table + sequence).
- `src/member-access.ts` — add `canEditStudyLesson(roles, troopId)` delegating to `canEditMember`.
- `src/tu-hoc-page.tsx` — routes:
  - `GET /don-vi/:unit/tu-hoc` (troop tabs, collapsible branch-filtered level dropdown, search &
    status filter, mobile list view + desktop table/list toggle remembered via `th-dang` cookie)
  - `GET` & `POST /don-vi/:unit/tu-hoc/them`
  - `GET` & `POST /don-vi/:unit/tu-hoc/:id/sua`
  - `POST /don-vi/:unit/tu-hoc/:id/trang-thai` (quick status cycle)
  - `GET` & `POST /don-vi/:unit/tu-hoc/:id/xoa` (two-step delete confirmation)
- `src/unit.tsx` — mount `tuHocRoutes`.
- `src/unit-home-view.tsx` — add `Tu học` tile under `Việc hằng tuần`.
- `src/troops.tsx` — count `studyLesson` rows in `deleteInfo` and show a clear notice on `DeleteTroop`
  when `lessons > 0`.
- `docs/domain/glossary.md` — add `Chương trình tu học` (`study_lesson`).
- `test/tu-hoc.test.ts` — integration tests for RLS isolation, role permissions (manager, own troop
  leader, giao tạm, revoked giao tạm, other troop leader, plain leader), branch-level validation,
  CRUD, quick status toggle, two-step delete, filters/search, responsive List/Table cookie toggle,
  troop deletion warning + cascade, and `saved_by` `SET NULL` on leader deletion.

## Security & data rules
- Every `POST` handler checks `!u.roles.isManager && u.roles.troopsInCharge.length === 0` before
  reading the request body (satisfies `test/doan-sinh-form.test.ts` view-only POST sweep).
- `level` is checked against `levelsOf(troop.branch)` on both GET form and POST validation so a
  lesson can never store a level from another ngành.
- `back` redirect on quick status toggle validates `back.startsWith(listUrl(c))` to prevent open
  redirects.
- `study_lesson` is NOT added to `AI_CLASSIFICATION` (out of scope per spec).
