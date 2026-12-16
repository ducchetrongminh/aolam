# Plan 019: Unit role hierarchy and role-based navigation

Spec: `./spec.md`

## Approach
Refactor server-side role predicates in `src/member-access.ts` and route guards across all feature modules so every permission check is enforced on the server (never UI-only), then render a single unified role-based navbar in `src/layout.tsx` starting with `Trang chủ`.

- **Central role helpers (`src/member-access.ts`)**:
  - `Roles` carries: `isAdmin`, `isSecretary`, `isTreasurer`, `isLeadershipReadOnly` (`unit_head` / `head_leader` / `deputy_head_leader`), `isThuongVu`, `isManager` (`isAdmin || isSecretary`), `canGrantKeyRoles` (`isAdmin || isSecretary`), `troops: number[]`.
  - Granular predicates:
    - `canEditMember(roles, troopId)` — `isManager` or `troops.includes(troopId)`
    - `canDeleteMember(roles, troopId)` — `isManager` or `troops.includes(troopId)`
    - `canTransferMember(roles)` — `isManager` only (Thư ký / Admin)
    - `canEditRollCall(roles, troopId)` — `troops.includes(troopId)` only (Đoàn trưởng / Đoàn phó / Giao tạm)
    - `canEditStudyLesson(roles, troopId)` — `troops.includes(troopId)` only
    - `canEditAsset(roles, troopId)` — `troopId === null ? roles.isTreasurer : roles.troops.includes(troopId)`
    - `canEditDocument(roles, troopId)` — `troopId === null ? roles.isManager : roles.troops.includes(troopId)`
    - `canEditActivity(roles)` / `canEditRegistry(roles)` / `canManageStructure(roles)` — `roles.isManager`
    - `canEditFinance(roles)` — `roles.isTreasurer`
    - `canUploadFiles(roles)` — every active Huynh trưởng of the unit (`true` behind `unitGuard`).
- **Role-based navbar & `Trang chủ` (`src/layout.tsx`, `src/unit.tsx`, `src/unit-home-view.tsx`)**:
  - `roleNavItems(unit, currentPath)` builds the navigation bar starting with `Trang chủ` (`/don-vi/:unit/`), followed by the deduplicated role items:
    - `isTreasurer`: `Khí mãnh tổng`, `Thu chi`
    - `isSecretary || isAdmin`: `Sổ danh bộ`, `Văn thư` (unit), `Hoạt động`
    - `activeTroop` (if `inChargeTroops.length > 0`): `Danh sách`, `Điểm danh`, `Tu học`, `Khí mãnh`, `Văn thư` (scoped to `activeTroop.id`).
  - `ScopeSwitcher` dropdown appears ONLY when `inChargeTroops.length >= 2`.
  - Desktop (`md+`/`lg+`): inline centered header bar; Mobile (`< md`): fixed bottom tab bar (`grid-cols-2..6` or horizontally scrollable for 7+ dual-role items).
  - Removed the old Ban Thường vụ cookie mode toggle (`Về Ban Thường vụ` / `Vào trang Đoàn`); unit home always renders the shared overview tiles plus role-specific quick-action strips.
- **Typography, button centering & a11y (`src/styles.css`, `src/*.tsx`)**:
  - Compact readable type scale in `src/styles.css` (`--text-base: 0.875rem`, `--text-sm: 0.8125rem`, `--text-2xl: 1.25rem`, `--text-4xl: 1.75rem`).
  - Consistent `inline-flex min-h-10 items-center justify-center text-center` across all buttons, pills, tabs, and nav links; replaced `border-l-4` on roll-call status pills with `ring-2 ring-red-600` for exact centering (`dx = 0px`).

## Data
- No new tables required for RBAC (reuses existing `position`, `troop_assignment`, `account.is_admin`).
- All queries remain scoped through `c.var.unit.tx` RLS (ADR 0006).

## Screens / routes
- `GET /don-vi/:unit` and `/don-vi/:unit/` — unified unit home for all 7 roles with role-aware quick bars and 8 common sections + Thu chi + Sổ danh bộ.
- `POST /don-vi/:unit/che-do` — retained strictly for switching active assigned Đoàn when a Huynh trưởng manages 2+ Đoàn.
- Server-side 403 enforcement updated across `src/assets.tsx`, `src/activity.tsx`, `src/doan-sinh.tsx`, `src/doan-sinh-actions.tsx`, `src/headcount.tsx`, `src/leaders.tsx`, `src/positions.tsx`, `src/roll-call.tsx`, `src/so-danh-bo.tsx`, `src/thu-chi.tsx`, `src/troops.tsx`, `src/tu-hoc-page.tsx`, `src/van-thu.tsx`.

## Testing
- Full 7-role end-to-end permission matrix in `test/roles-7-matrix.test.ts` testing every role (`unit_head`, `head_leader`, `deputy_head_leader`, `secretary`, `treasurer`, `troop_leader`, `assistant_troop_leader`) across GET/POST routes.
- Pure unit tests in `test/asset-rules.test.ts`.
- Updated integration suites (`test/unit-home.test.ts`, `test/assets.test.ts`, `test/roll-call.test.ts`, `test/activity.test.ts`, `test/headcount.test.ts`, `test/positions.test.ts`, `test/troops.test.ts`, `test/doan-sinh-actions.test.ts`).
- Live browser UX/UI & `a11y-debugging` audit across `1280×800`, `1024×768`, and `390×844`.

## Decisions
- `otherManagers()` in `src/leaders.tsx` now counts active `is_admin` or `secretary` holders so last-manager protection matches the new `isManager` definition.
- `Gia trưởng / Liên Đoàn trưởng / Liên Đoàn phó` remain strictly read-only at route level unless they also hold another operational role (`secretary`, `treasurer`, or a Đoàn role).

## Risks
- Units whose only existing manager in production held `unit_head` or `head_leader` without `is_admin = true` would lose admin rights unless migrated or granted `is_admin` / `secretary` before rollout. Must verify existing production unit accounts before deploying this change to prod.
