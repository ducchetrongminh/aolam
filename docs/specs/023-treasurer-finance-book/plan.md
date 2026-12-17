# Plan 023: Simple finance book for treasurer

## Data model
- Table `finance_book`:
  - `id` (identity int PK), `unit_id` (int FK -> `unit.id` cascade), `title` (non-empty text), `kind` (`main | activity`, default `activity`), `opening_balance` (integer default 0), `note` (nullable text), `created_by` (nullable int), `created_at` (timestamptz default now).
  - `unique("finance_book_unit_id").on(unit_id, id)`.
  - Partial unique index `finance_book_main_unique` on `(unit_id)` where `kind = 'main'`.
  - Column-scoped FK `(unit_id, created_by) -> member(unit_id, id) ON DELETE SET NULL (created_by)` in SQL migration.
  - RLS `unit_isolation` + `aolam_app` CRUD and sequence grants.
- Table `finance_entry`:
  - `id` (identity int PK), `unit_id` (int FK -> `unit.id` cascade), `book_id` (int NOT NULL), `entry_on` (date), `kind` (`income | expense`), `amount` (int > 0), `description` (non-empty text), `category` (`dues | donation | sponsor | activity | asset | food | other`, default `other`), `counterparty` (nullable text), `note` (nullable text), `saved_by` (nullable int), `saved_at` (timestamptz default now).
  - Composite FK `(unit_id, book_id) -> finance_book(unit_id, id) ON DELETE CASCADE`.
  - Column-scoped FK `(unit_id, saved_by) -> member(unit_id, id) ON DELETE SET NULL (saved_by)` in SQL migration.
  - Index `(unit_id, book_id, entry_on)`.
  - RLS `unit_isolation` + `aolam_app` CRUD and sequence grants.

## Access rules
- Expose `canManageFinance: boolean` on `UnitContext` from `loadUnitContext` (`me.isAdmin || held.some((h) => h.kind === "treasurer")`), keeping spec 002's `Roles` shape untouched.
- Every `POST` handler checks `u.canManageFinance` before parsing body or querying by id, returning `403` for non-treasurer non-admin leaders (including the global A3 view-only POST sweep).
- `GET` routes never insert into the database; if no `main` book exists yet, `GET /thu-chi` renders an empty virtual `Quỹ chung đơn vị` book and creates the real row lazily on first `POST` (`ensureMainBook`).

## Routes and views (`src/thu-chi.tsx`)
- `GET /don-vi/:unit/thu-chi` — main fund ledger (`Quỹ hiện còn`), 4 summary cards, tabs for activity books, stacked mobile-safe filter bar, desktop List/Table toggle (`tc-dang`), Drive `Hành chính › Tài chính` shortcut.
- `GET/POST /don-vi/:unit/thu-chi/quy-chinh/sua` — edit main fund opening balance and note (lazily creates `main` book on POST).
- `GET/POST /don-vi/:unit/thu-chi/quy-chinh/them` — add entry to main fund (lazily creates `main` book on POST).
- `GET/POST /don-vi/:unit/thu-chi/so/moi` — create a new activity finance book.
- `GET /don-vi/:unit/thu-chi/:bookId` — view specific book.
- `GET/POST /don-vi/:unit/thu-chi/:bookId/sua` — edit book.
- `GET/POST /don-vi/:unit/thu-chi/:bookId/xoa` — two-step delete of an activity book (refuses `main` with `409`).
- `GET/POST /don-vi/:unit/thu-chi/:bookId/them` — add entry to book.
- `GET/POST /don-vi/:unit/thu-chi/:bookId/khoan/:entryId/sua` — edit entry.
- `GET/POST /don-vi/:unit/thu-chi/:bookId/khoan/:entryId/xoa` — two-step delete of an entry.
- Mount in `src/unit.tsx` and add `Thu chi` tile to `src/unit-home-view.tsx`.
