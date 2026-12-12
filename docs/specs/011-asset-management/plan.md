# Plan 011: Asset management (Quản lý khí mãnh)

Spec: `./spec.md`

## Approach
One new server-rendered Hono module `src/assets.tsx` under `/don-vi/<unit>/khi-manh`, behind
`unitGuard`, reading and writing through `c.var.unit.tx` (row-level security, ADR 0006, 0007). No
new dependency. One table (ADR 0021, Accepted).

- **Pure rules (`src/asset-rules.ts`):** `ASSET_KINDS` (code → Vietnamese label, fixed order),
  `parseAssetForm(body, troopIds)` → `{ ok, values } | { errors }` (name non-empty after
  `cleanText`, quantity integer ≥ 0 and ≤ 1,000,000, Loại in the list, Thuộc về empty or a Đoàn of
  the unit, location and note trimmed, length-capped), `filterAssets(rows, { troop, kind, q })`
  using `fold` (`member-rules.ts`: no case, no accents, `đ` → `d`).
- **Permissions (`member-access.ts`):** `canEditAsset(roles, troopId)` = manager, or `troopId`
  not null and in `roles.troopsInCharge` (same shape as `canEditMember`). Creating or moving needs
  it on the target Thuộc về and, for a move, on the old one. "Cả đơn vị" is manager-only. Every POST
  checks before reading the body; buttons are drawn only when the same helper says yes.
- **List (`GET /khi-manh?doan=&q=`):** every Huynh trưởng. Tabs "Cả đơn vị" and one per Đoàn
  (`doan` empty = Cả đơn vị; an unknown id falls back to it), search is a GET form. One query loads
  the unit's assets, filter and grouping run in code (`filterAssets`, `groupAssets`: Loại in fixed
  order, name order `vi`). Phone: cards with "−" / "+" / typed quantity; desktop (`md:`): a gridded
  table whose cells (Tên, Loại, Số lượng, Vị trí, Ghi chú) are inputs in one form
  (`POST /khi-manh/luu`): changed rows only are written, any wrong cell saves nothing and re-shows
  the typed values; no JavaScript. Read-only viewers get plain text and a line saying why.
- **Quantity in place (phone):** `POST /khi-manh/:id/so-luong`; "−" / "+" are submit buttons with
  `?buoc=±1` (floor 0), typing sets the number (a hidden default button keeps Enter = save). Writes
  `saved_by` and `saved_at`.
- **Add / edit / delete:** `GET|POST /khi-manh/them`, `GET|POST /khi-manh/:id`,
  `GET|POST /khi-manh/:id/xoa` (confirm page, like `DeleteTroop`). Errors re-render with the input.
  Id not found or of another unit → the existing `missing` page (404), via RLS.
- **Delete a Đoàn (`troops.tsx`):** the delete page counts the Đoàn's assets; when > 0 it shows a
  select "Chuyển N khí mãnh sang" with "Cả đơn vị" (default) and the unit's other Đoàn. POST reads
  `chuyen_den`; it must be empty or another Đoàn of the unit (else 400); `update asset set troop_id
  = ?` then the delete, in the one request transaction. The foreign key (`set null`) is the
  backstop.
- **Export (spec 006):** `export.tsx` adds sheet "Khí mãnh" (tên, Thuộc về, loại, số lượng, vị trí,
  ghi chú) with `writeWorkbook` (ADR 0016); spec 006 gets a dated Sửa đổi line in that PR.
- **Home:** `NavRow` "Khí mãnh" in `unit.tsx`, for every Huynh trưởng.
- **Waiting units (spec 005):** nothing to add: `unitGuard` already closes every page but delete
  and export.
- **Screens first:** each screen task starts with a mock-up for the PO (`/uiux` skill).

## Data
Migration `0032_asset.sql` (drizzle generate), ADR 0021: table `asset`, row-level security policy
`unit_isolation`, grants to the app role, integer identity id, foreign keys as in the ADR.
Not personal data (constitution VI): names of things; the note field says "không ghi thông tin cá
nhân" on the form.

## Screens / routes
- `GET /don-vi/<unit>/khi-manh?doan=&q=` — list (every Huynh trưởng).
- `GET|POST /don-vi/<unit>/khi-manh/them` — add.
- `GET|POST /don-vi/<unit>/khi-manh/<id>` — edit.
- `POST /don-vi/<unit>/khi-manh/<id>/so-luong` — change quantity (phone cards).
- `POST /don-vi/<unit>/khi-manh/luu` — save the table (desktop).
- `GET|POST /don-vi/<unit>/khi-manh/<id>/xoa` — delete.
- `GET|POST /don-vi/<unit>/doan/<id>/xoa` — gains the "chuyển khí mãnh sang" choice.
- Unit home: "Khí mãnh".

## Testing
Unit tests for `asset-rules.ts` (`test/asset-rules.test.ts`); integration tests
(`test/assets.test.ts`, Hono app against PostgreSQL 16 like the existing tests); e2e with
Playwright at 360 and 1280 (`e2e/assets.spec.ts`, plus `e2e/layout.spec.ts`).

| AC | Test | Task |
|---|---|---|
| "Khí mãnh" on home for every Huynh trưởng | Integration | T2 |
| Empty unit: says so, "Thêm khí mãnh" only with permission | Integration | T2 |
| Add: missing name / quantity not integer ≥ 0 → not saved, field named, input kept | Unit `parseAssetForm`; integration | T1, T2 |
| Thuộc về only "Cả đơn vị" or a Đoàn of this unit | Unit; integration (Đoàn id of unit B refused) | T1, T2 |
| Filter by Thuộc về, Loại; search by name without case or accents | Unit `filterAssets`; integration | T1, T3 |
| Change quantity in the list: saved at once, new number, who/when | Integration | T3 |
| Delete asks to confirm, then gone | Integration | T3 |
| Delete a Đoàn with assets: asks where, default Cả đơn vị or another Đoàn; no asset lost | Integration (both choices; bad target 400; FK backstop with a direct delete) | T4 |
| No permission: add/edit/delete/quantity refused even by direct POST; no buttons | Integration | T2, T3 |
| In charge of Đoàn A cannot touch Đoàn B's or Cả đơn vị's assets; cannot move one there | Integration | T2, T3 |
| Unit A user refused on unit B pages and ids, also when member of both | Integration + `test/isolation.test.ts` catalog check covers the new table | T2, T3 |
| Unit deleted: assets gone; waiting: no saves | Integration (`unit-delete-wait.test.ts` cases for new routes) | T4 |
| Export has sheet "Khí mãnh" | Integration (`test/export.test.ts`) | T4 |
| Vietnamese only, no "nhóm", 360 and 1920 px no horizontal scroll, ≥ 44×44 targets | e2e layout 360 and 1280 (box sizes, scroll width) | T5 |

## Decisions
- [ADR 0021](../../decisions/0021-asset-data-model.md): one table, nullable Đoàn, `set null` on
  Đoàn delete (Accepted, PO 12/12/2026).

## Risks
- Two phones change the same quantity: last save wins (ADR 0021); the row shows who saved last.
- A long list on a phone: cards stay one per row, filters collapsed in a `<details>`; revisit if a
  unit has hundreds of assets (paging is out of scope until then).
- "Đoàn delete" now has two outcomes (move, then delete) in one request: both in the request
  transaction, so a failed move deletes nothing.
