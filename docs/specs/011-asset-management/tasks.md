# Tasks 011: Asset management

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0021 must be accepted by the PO
before T1 (build).

- [x] T1 Rules and data: migration `asset` (ADR 0021), `schema.ts`; `src/asset-rules.ts`
  (`ASSET_KINDS`, `parseAssetForm`, `filterAssets`, `groupAssets`) with unit tests; `canEditAsset` in
  `member-access.ts` — covers validation, Thuộc về, filter rules
- [x] T2 List and add (mock first): `GET /khi-manh`, `GET|POST /khi-manh/them`, permissions, home
  row, empty state, isolation tests — covers home, empty state, add validation, permissions, A/B
- [x] T3 Edit, quantity, delete, filters: `GET|POST /khi-manh/:id`, `POST …/so-luong`, `…/xoa`,
  filter and search form, who/when line — covers filter, quantity in place, delete, refusals
- [x] T4 Links to other specs: Đoàn delete screen with "chuyển khí mãnh sang"; unit delete and
  waiting cases; "Khí mãnh" sheet in export and spec 006 Sửa đổi line — covers Đoàn delete, spec
  005, spec 006
- [x] T5 e2e: `e2e/assets.spec.ts` (add, change quantity, filter, delete a Đoàn with assets) and
  layout at 360 / 1280 for every new page, 44×44 targets — covers Giao diện
