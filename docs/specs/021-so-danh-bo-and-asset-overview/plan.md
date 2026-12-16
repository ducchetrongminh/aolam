# Plan 021: Member registry and unit-wide asset overview

Spec: `./spec.md`

## Approach
Reuse existing `member`, `troop`, `squad`, `position`, `account`, and `asset` tables with zero new schema migrations — all reads execute through `c.var.unit.tx` RLS (ADR 0006).

- **Member registry (`src/so-danh-bo.tsx`)**:
  - Registers `GET /don-vi/:unit/so-danh-bo` behind `unitGuard` (mounted in `src/unit.tsx`).
  - `?loai=huynh-truong` renders the Huynh trưởng registry tab (joining `member` + `account` + `position` + `troop_assignment`); default renders the Đoàn sinh registry tab with `familyRegisterNo` as the primary identifier column plus profile/guardian/address columns.
  - Accent-insensitive search via `matchesQuery` plus direct matching on register number and phone digits.
  - Action links (`+ Thêm Đoàn sinh`, `+ Mời Huynh trưởng`, `Sửa`, `Sửa lý lịch`) gated by `canEditRegistry(u.roles)` (`isAdmin || isSecretary`).
- **Unit-wide asset overview (`src/assets.tsx`)**:
  - Extends `TabScope` to `"all" | number | null`, defaulting to `"all"` (`Tổng hợp toàn đơn vị`) when `?doan` is absent; `?doan=don-vi` selects `null` (`Cả đơn vị`); `?doan=<id>` selects a troop.
  - Uses `matchesQuery(q, r.name, r.location, r.note, kindLabel(r.kind))` for accent-insensitive search on `tab === "all"`.
  - Renders a consolidated horizontal table on `tab === "all"` with a clickable `Thuộc về` badge linking to that scope tab, and per-row `Sửa` links gated by `canEditAsset(roles, r.troopId)`.
  - Preserves inline bulk-edit sheet (`POST /khi-manh/luu`) and single-item CRUD on the `Cả đơn vị` and troop tabs.

## Data
- Reads existing personal data columns from `member` and `account` (`full_name`, `dharma_name`, `birth_date`, `guardian_name`, `guardian_phone`, `address`, `email`, `family_register_no`, `bhd_register_no`) — strictly behind `unitGuard` (authenticated active Huynh trưởng of the same unit only; constitution VI, ADR 0006).
- No new tables or columns added.

## Screens / routes
- `GET /don-vi/:unit/so-danh-bo` — Sổ danh bộ Đoàn sinh (default) & `?loai=huynh-truong` (Sổ danh bộ Huynh trưởng).
- `GET /don-vi/:unit/khi-manh` — defaults to `Tổng hợp toàn đơn vị`; `?doan=don-vi` for `Cả đơn vị`; `?doan=<troopId>` for individual Đoàn.

## Testing
- `test/assets.test.ts` (32 tests): verifies `Tổng hợp toàn đơn vị` default view, `?doan=don-vi` & troop tabs, accent-insensitive search on `"all"`, Thủ quỹ vs Đoàn trưởng vs Thư ký write permissions, bulk table save, and cross-unit isolation.
- `test/roles-7-matrix.test.ts`: verifies `/so-danh-bo` read/edit UI visibility across all 7 roles.
- Live browser a11y audit confirmed `aria-label` on search inputs and `min-h-10` tap targets on action buttons.

## Decisions
- Kept `Sổ danh bộ` as a dedicated read/lookup view linking to existing `/doan-sinh/:id/sua` and `/huynh-truong/:id/ly-lich` edit routes so edit validation and audit rules live in one place with zero duplication.

## Risks
- Large units (200+ Đoàn sinh) load all active rows in a single table on `/so-danh-bo`; add pagination or lazy loading if unit sizes grow beyond ~500 members.
