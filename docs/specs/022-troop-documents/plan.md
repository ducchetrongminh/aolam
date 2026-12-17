# Plan 022: Unit and troop documents

## Data model
- Add `unique("drive_file_unit_id").on(unit_id, id)` on `drive_file` so unit-scoped tables can reference a Drive file safely within the same unit.
- Add table `troop_document`:
  - `id` (identity int PK), `unit_id` (int FK -> `unit.id` cascade), `troop_id` (nullable int; `null` = unit-wide), `code` (nullable text), `kind` (`report | plan | notice | incoming | outgoing | minutes | decision | other`), `title` (non-empty text), `issued_on` (date), `correspondent` (nullable text), `status` (`draft | active | archived`, default `active`), `note` (nullable text), `drive_file_id` (nullable int), `saved_by` (nullable int), `saved_at` (timestamptz default now).
  - Unit-scoped composite foreign keys added in migration with PostgreSQL 15+ column-scoped `ON DELETE SET NULL`:
    - `(unit_id, troop_id)` -> `troop(unit_id, id)` `ON DELETE SET NULL (troop_id)`
    - `(unit_id, drive_file_id)` -> `drive_file(unit_id, id)` `ON DELETE SET NULL (drive_file_id)`
    - `(unit_id, saved_by)` -> `member(unit_id, id)` `ON DELETE SET NULL (saved_by)`
  - Indexes on `(unit_id, troop_id, issued_on)` and `(unit_id, drive_file_id)`.
  - Standard `unit_isolation` RLS policy and `GRANT SELECT, INSERT, UPDATE, DELETE` + sequence `USAGE, SELECT` to `aolam_app`.

## Access rules (`src/member-access.ts`)
- `canEditDocument(roles, troopId)`: delegates to `canEditMember(roles, troopId)` — managers (`isManager`) can edit unit-wide (`troopId === null`) and every Đoàn; leaders in charge (`troopsInCharge`) can edit their own Đoàn(s).
- Every `POST` handler checks permission before parsing body or querying by id so view-only Huynh trưởng always receive `403` (including the global A3 POST sweep test).

## Drive scan integration (reusing spec 013)
- Map document scope & kind to existing `SYSTEM_TREE` folder targets in `src/drive-tree.ts`:
  - Unit-wide `minutes` -> `{ kind: "unit", slot: "bien_ban" }` (`Hành chính › Biên bản họp`)
  - Unit-wide `decision | incoming | outgoing | notice` -> `{ kind: "unit", slot: "quyet_dinh" }` (`Hành chính › Quyết định và công văn`)
  - Unit-wide `plan | report | other` -> `{ kind: "unit", slot: "tai_lieu" }` (`Hành chính › Tài liệu chung`)
  - Troop-scoped -> `{ kind: "troop", troop }` (`Đoàn › <Troop name>`)
- Add/edit form allows selecting any live (`gone_at IS NULL`) file from `drive_file` (excluding `manager_only` folders for non-managers).
- Dedicated upload route `/don-vi/:unit/van-thu/:id/tai-len` (plus `/bat-dau` and `/xong` JSON endpoints) reuses `ensurePath`, `startUploadIn`, `finishUploadIn`, and `/drive-upload.js`; upon completion `/xong` attaches the created `drive_file.id` to `troop_document.drive_file_id`.
- Viewing a scan links directly to spec 013's `/don-vi/:unit/tep/file/:fileId`.

## Routes and views (`src/van-thu.tsx`)
- `GET /don-vi/:unit/van-thu` — scope tabs, stacked mobile-safe filter toolbar, desktop table/list view toggle (`vt-dang` cookie), mobile vertical cards.
- `GET/POST /don-vi/:unit/van-thu/them` — create document.
- `GET/POST /don-vi/:unit/van-thu/:id/sua` — edit document, link Drive file, shortcut to upload scan or delete.
- `POST /don-vi/:unit/van-thu/:id/trang-thai` — cycle status (`draft -> active -> archived -> draft`).
- `GET/POST /don-vi/:unit/van-thu/:id/xoa` — two-step confirmation delete.
- `GET/POST /don-vi/:unit/van-thu/:id/tai-len{,/bat-dau,/xong}` — upload scan to Drive and auto-link.
- Update `src/unit.tsx` (mount routes), `src/unit-home-view.tsx` (add `Văn thư` tile), and `src/troops.tsx` (inform on `/doan/:id/xoa` that existing documents move to `Cả đơn vị`).
