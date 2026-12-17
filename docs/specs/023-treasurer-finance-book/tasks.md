# Tasks 023: Simple finance book for treasurer

- [x] T1: Add `finance_book` and `finance_entry` schema, Drizzle migration + snapshot, column-scoped `ON DELETE SET NULL` foreign keys, RLS, and `aolam_app` grants.
- [x] T2: Expose `canManageFinance` on `UnitContext` in `src/unit.tsx` and add glossary entry in `docs/domain/glossary.md`.
- [x] T3: Build `src/thu-chi.tsx` with non-mutating GET, lazy main book creation on POST, activity books, entries CRUD, two-step deletes, responsive mobile cards + desktop table toggle (`tc-dang`), and Drive `Tài chính` shortcut.
- [x] T4: Mount routes in `src/unit.tsx` and add `Thu chi` tile to `src/unit-home-view.tsx`.
- [x] T5: Write integration tests (`test/thu-chi.test.ts`) covering RBAC, RLS isolation, balance math, CRUD, two-step deletes, validation, and verify full suite (`biome`, `tsc`, `vitest`, `build`).
