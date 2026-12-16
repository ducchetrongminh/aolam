# Plan 022: Unit finance book and event ledgers

Spec: `./spec.md`

## Approach
Add two unit-scoped PostgreSQL tables (`finance_book` and `finance_entry`) protected by row-level security (ADR 0006) and a server-rendered Hono module `src/thu-chi.tsx` gated strictly by `canEditFinance(roles)` (`roles.isTreasurer`).

- **Auto-bootstrapped main book (`ensureMainBook`)**:
  - Uses a partial unique index `finance_book_one_main` on `(unit_id) WHERE kind = 'main'` so every unit has at most one `Quỹ hiện còn` book, created lazily on first visit (`ON CONFLICT DO NOTHING`) inside `c.var.unit.tx`.
- **Ledger calculations**:
  - Computed in memory from the active book's entries (`totalIncome`, `totalExpense`, `currentBalance = openingBalance + totalIncome - totalExpense`) using integer VND (`bigint` in PostgreSQL, `number` in JS — safe up to `±9e15` VND) so there are zero floating-point rounding errors.
- **Strict Treasurer-only writes**:
  - Every `GET/POST` form or mutation route checks `canEditFinance(c.var.unit.roles)` before reading or mutating any row, returning 403 for all non-treasurer roles (including `secretary`, `unit_head`, `head_leader`, `troop_leader`).
- **UI & A11y**:
  - Horizontal table with `overflow-x-auto`, centered pill tabs, `min-h-10` buttons, `aria-label` on search/filter controls, and `tabular-nums` alignment on all currency columns.

## Data
Migration `drizzle/0044_finance_and_doc_kinds.sql` + `src/db/schema.ts`:
- `finance_book`:
  - `id serial primary key`
  - `unit_id integer not null references unit(id) on delete cascade`
  - `kind text not null check (kind in ('main', 'event'))`
  - `title text not null`
  - `opening_balance bigint not null default 0`
  - `note text`
  - `created_by integer references member(id) on delete set null`
  - `created_at timestamptz not null default now()`
  - Unique partial index `finance_book_one_main` on `(unit_id) where kind = 'main'`.
- `finance_entry`:
  - `id serial primary key`
  - `unit_id integer not null references unit(id) on delete cascade`
  - `book_id integer not null references finance_book(id) on delete cascade`
  - `entry_on date not null`
  - `kind text not null check (kind in ('income', 'expense'))`
  - `category text not null check (category in ('dues', 'donation', 'activity', 'event', 'asset', 'other'))`
  - `amount bigint not null check (amount > 0)`
  - `description text not null`
  - `counterparty text` (payer/payee name — **personal data**, constitution VI)
  - `note text`
  - `saved_by integer references member(id) on delete set null`
  - `saved_at timestamptz not null default now()`
- Both tables enable `ROW LEVEL SECURITY` (`unit_id = current_setting('app.unit_id')::int`) and grant `SELECT, INSERT, UPDATE, DELETE` + sequence `USAGE` to `aolam_app`.

## Screens / routes
- `GET /don-vi/:unit/thu-chi` — main `Quỹ hiện còn` book.
- `GET /don-vi/:unit/thu-chi/so/:bookId` — specific event book.
- `GET|POST /don-vi/:unit/thu-chi/so-moi` — open a new event book (Thủ quỹ only).
- `GET|POST /don-vi/:unit/thu-chi/so/:bookId/sua` — edit opening balance / title / note (Thủ quỹ only).
- `GET|POST /don-vi/:unit/thu-chi/so/:bookId/xoa` — delete an event book (main book cannot be deleted; Thủ quỹ only).
- `GET|POST /don-vi/:unit/thu-chi/so/:bookId/them` — add income/expense entry (Thủ quỹ only).
- `GET|POST /don-vi/:unit/thu-chi/muc/:entryId/sua` — edit entry (Thủ quỹ only).
- `GET|POST /don-vi/:unit/thu-chi/muc/:entryId/xoa` — confirm & delete entry (Thủ quỹ only).

## Testing
- Integration tests in `test/roles-7-matrix.test.ts` verifying:
  - All 7 roles can view `/thu-chi`.
  - Thủ quỹ can create event books, add income/expense entries, and compute balances accurately.
  - All non-treasurer roles (`unit_head`, `head_leader`, `deputy_head_leader`, `secretary`, `troop_leader`, `assistant_troop_leader`) receive HTTP 403 on write routes.
- Live browser verification on Desktop (`1280×800`, `1024×768`) and Mobile (`390×844`).

## Decisions
- Stored monetary amounts in integer VND (`bigint`) instead of `numeric`/`float` to eliminate rounding drift while keeping JS formatting simple via `Intl.NumberFormat("vi-VN")`.
- Prevented deletion of the `kind = 'main'` book so every unit always retains a stable default ledger.

## Risks
- If a unit temporarily has no assigned `treasurer`, nobody can edit `Thu chi` until Thư ký / Admin assigns a `treasurer` (intended per strict RBAC; documented clearly in the read-only banner on `/thu-chi`).
