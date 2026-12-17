# Tasks 022: Unit and troop documents

- [x] T1: Add `troop_document` schema, `drive_file_unit_id` unique key, Drizzle migration + snapshot, column-scoped `ON DELETE SET NULL` foreign keys, RLS, and `aolam_app` grants.
- [x] T2: Add `canEditDocument` helper in `src/member-access.ts` and glossary entry in `docs/domain/glossary.md`.
- [x] T3: Build `src/van-thu.tsx` with responsive mobile list + desktop table toggle (`vt-dang`), accent-insensitive search, kind filter, status cycle, two-step delete, and Google Drive scan linking + direct upload (`tai-len`).
- [x] T4: Mount routes in `src/unit.tsx`, add `Văn thư` tile to `src/unit-home-view.tsx`, and show document preservation notice on Đoàn delete in `src/troops.tsx`.
- [x] T5: Write integration tests (`test/van-thu.test.ts`) covering RBAC, RLS isolation, CRUD, Drive scan linking/upload, Đoàn deletion preservation, and verify full suite (`biome`, `tsc`, `vitest`, `build`).
