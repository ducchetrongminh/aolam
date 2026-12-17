# Tasks 020: Administrative units 2026 patch

Plan: `./plan.md`.

- [x] T1 Add `drizzle/0040_admin_units_update.sql`, `drizzle/meta/0040_snapshot.json`, and register `0040_admin_units_update` in `drizzle/meta/_journal.json`.
- [x] T2 Extend `test/create-unit.test.ts` with assertions for standardized province prefixes (9/25), NFC normalization, `Xã Ia Mơ` (`23938`), and 2026 ward upgrades.
- [ ] T3 PO review & confirmation of effective-date timing before merging to `main` (spec status `Draft` -> `Approved` / `Implemented`).
