# Tasks 021: Member registry and unit-wide asset overview

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [x] T1 Create `src/so-danh-bo.tsx` with 2 tabs (Đoàn sinh + mã định danh, Huynh trưởng), search/filter & `canEditRegistry` gate — covers AC 1
- [x] T2 Add `Tổng hợp toàn đơn vị` default overview tab, `Thuộc về` column & accent-insensitive search in `src/assets.tsx` — covers AC 2, 3
- [x] T3 Enforce `Thủ quỹ` (unit assets) vs `Đoàn trưởng/Đoàn phó` (own Đoàn assets) vs read-only (`Thư ký`, BTV) in `src/assets.tsx` and `src/member-access.ts` — covers AC 4
- [x] T4 Update `test/assets.test.ts` and `test/roles-7-matrix.test.ts` — covers AC 1–4
- [ ] T5 PO review of open questions and PR approval
