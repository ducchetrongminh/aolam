# Tasks 021: Troop study program

Plan: `./plan.md`.

- [x] T1 Add `studyLesson` schema (`src/db/schema.ts`), Drizzle migration + snapshot (`drizzle/0040_study_lesson.sql`), `canEditStudyLesson` (`src/member-access.ts`), and glossary entry (`docs/domain/glossary.md`).
- [x] T2 Build `src/tu-hoc-page.tsx` with mobile list view (`360px`), desktop table/list toggle (`th-dang` cookie), collapsible branch-filtered level selector, accent-insensitive search & status filter, quick status cycle, and two-step delete confirmation (`min-h-12`, text `>= 16px`).
- [x] T3 Wire `tuHocRoutes` in `src/unit.tsx`, add `Tu học` tile in `src/unit-home-view.tsx`, and warn about cascading study lessons on `src/troops.tsx` Đoàn deletion.
- [x] T4 Add comprehensive integration tests (`test/tu-hoc.test.ts`) and verify `biome check`, `tsc --noEmit`, `vitest`, `isolation.test.ts`, `doan-sinh-form.test.ts`, `repo-rules.test.ts`, and `npm run build`.
- [ ] T5 PO spec & UI review before merging to `main` (spec status `Draft` -> `Approved` / `Implemented`).
