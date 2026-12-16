# Plan 020: Study curriculum and official documents

Spec: `./spec.md`

## Approach
Build two server-rendered Hono feature modules (`src/tu-hoc-page.tsx` and `src/van-thu.tsx`) backed by unit-scoped PostgreSQL tables with row-level security (ADR 0006), reusing the shared horizontal table layout and granular role predicates from `src/member-access.ts`.

- **Study curriculum (`src/tu-hoc-page.tsx`)**:
  - Maps each troop's `branch` (`dong`, `thieu`, `thanh`) to its exact GĐPT study levels from `src/levels.ts`.
  - Renders a collapsible `<details id="level-menu">` defaulting to `Tất cả các bậc` (all lessons for the selected troop), closed on outside click / Escape via `CLOSE_MENU` in `src/layout.tsx`.
  - Supports filtering by level (`?bac=`), status (`?trang-thai=`), and accent-insensitive search (`?q=`), plus one-click status toggle (`POST /tu-hoc/:id/trang-thai`) and full CRUD (`/them`, `/:id/sua`, `/:id/xoa`).
  - Enforces `canEditStudyLesson(roles, troopId)` on every write route.
- **Official documents (`src/van-thu.tsx`)**:
  - Scope tabs: `Cả đơn vị` (`troop_id IS NULL`) + each troop of the unit.
  - Scope-aware document kinds:
    - Unit scope (`troopId === null`): `report` (Báo cáo), `plan` (Kế hoạch), `incoming` (Văn thư đến), `outgoing` (Văn thư đi), `minutes` (Biên bản cuộc họp).
    - Troop scope (`troopId !== null`): `report` (Báo cáo), `plan` (Kế hoạch), `notice` (Thông báo).
  - Supports search (`?q=`), kind filter (`?loai=`), quick status toggle (`POST /van-thu/:id/trang-thai`), and CRUD (`/them`, `/:id/sua`, `/:id/xoa`).
  - Enforces `canEditDocument(roles, troopId)` on every write route.

## Data
- `study_lesson` (`drizzle/0042_study_lesson.sql`, `src/db/schema.ts`):
  - `id`, `unit_id`, `troop_id` (FK to `troop` on delete cascade), `level`, `subject`, `title`, `scheduled_on`, `instructor` (optional leader name — **personal data**), `status` (`planned | done`), `note`, `saved_by`, `saved_at`.
  - RLS policy `unit_id = current_setting('app.unit_id')::int`; grants to `aolam_app`.
- `troop_document` (`drizzle/0043_troop_document.sql` + kind constraint expansion in `drizzle/0044_finance_and_doc_kinds.sql`, `src/db/schema.ts`):
  - `id`, `unit_id`, `troop_id` (nullable FK to `troop` on delete cascade; `NULL` = unit-level), `code`, `kind` (`incoming | outgoing | minutes | plan | decision | report | notice | other`), `title`, `issued_on`, `correspondent`, `status`, `note`, `saved_by`, `saved_at`.
  - RLS policy `unit_id = current_setting('app.unit_id')::int`; grants to `aolam_app`.

## Screens / routes
- `GET /don-vi/:unit/tu-hoc` — lesson schedule list & filters.
- `GET|POST /don-vi/:unit/tu-hoc/them` — add lesson.
- `GET|POST /don-vi/:unit/tu-hoc/:id/sua` — edit lesson.
- `POST /don-vi/:unit/tu-hoc/:id/trang-thai` — toggle `planned` ↔ `done`.
- `GET|POST /don-vi/:unit/tu-hoc/:id/xoa` — confirm & delete lesson.
- `GET /don-vi/:unit/van-thu` — document register with unit & troop tabs.
- `GET|POST /don-vi/:unit/van-thu/them` — add document.
- `GET|POST /don-vi/:unit/van-thu/:id/sua` — edit document.
- `POST /don-vi/:unit/van-thu/:id/trang-thai` — cycle document status.
- `GET|POST /don-vi/:unit/van-thu/:id/xoa` — confirm & delete document.

## Testing
- Covered in `test/unit-home.test.ts` (per-Đoàn Tu học scoping, lesson CRUD, status toggle, Văn thư per-Đoàn CRUD & scope rejection) and `test/roles-7-matrix.test.ts` (strict 7-role edit/read-only boundaries across both modules).
- Verified live on local dev across Thư ký, Gia trưởng, and Đoàn phó roles.

## Decisions
- Storing `troop_document` with nullable `troop_id` keeps unit-level and troop-level registers in one RLS-protected table while presenting distinct allowed `kind` lists per scope.

## Risks
- Deleting a `troop` cascades to its `study_lesson` and `troop_document` rows; consider warning counts on the delete-troop confirmation page (similar to `asset` transfer prompt) in a future enhancement.
