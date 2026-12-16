# Tasks 019: Unit role hierarchy and role-based navigation

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [x] T1 Implement 7-role predicates in `src/member-access.ts` and update `otherManagers()` in `src/leaders.tsx` — covers AC 1–5
- [x] T2 Enforce role gates across all feature routes (Đoàn sinh, Điểm danh, Tu học, Khí mãnh, Văn thư, Thu chi, Sổ danh bộ, Hoạt động, Chức vụ, Tệp) — covers AC 1–5
- [x] T3 Build unified role-based navbar with `Trang chủ` (desktop top bar + mobile bottom bar) in `src/layout.tsx` and update `src/unit-home-view.tsx` — covers AC 6
- [x] T4 Standardize horizontal tables, typography scale (`src/styles.css`), button centering (`justify-center text-center`), tap targets (`min-h-10`) & `a11y` labels — covers AC 6
- [x] T5 Add `test/roles-7-matrix.test.ts` and align integration test suites with the 7-role matrix — covers AC 1–6
- [x] T6 Run live browser UX/UI & `a11y-debugging` audit across 4 roles and 3 viewports — covers AC 6
- [ ] T7 Verify production unit admin migration plan (ensure no unit is left without an `is_admin` / `secretary` holder) and get PO approval
