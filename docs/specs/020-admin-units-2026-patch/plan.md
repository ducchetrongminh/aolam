# Plan 020: Administrative units 2026 patch

Spec: `./spec.md`.

## Approach
Patch the existing `province` and `commune` reference data loaded by `drizzle/0007_admin_units_data.sql`
using a single idempotent data-only SQL migration (`drizzle/0040_admin_units_update.sql`). No schema
columns, RLS policies, or application code change.

## Files
- `drizzle/0040_admin_units_update.sql` — 4 statements separated by `--> statement-breakpoint`:
  1. Standardize all 34 `province.name` values (9 `Thành phố ...`, 25 `Tỉnh ...`).
  2. Insert/upsert `('23938', 'Xã Ia Mơ', '52')`, migrate any `unit.commune = '23737'` to `'23938'`, then
     delete `'23737'`.
  3. Rename 22 upgraded communes in Bắc Ninh (12) and Đồng Nai (10) from `Xã ...` to `Phường ...`.
  4. Normalize `province.name` and `commune.name` to Unicode NFC and replace `U+2019` with ASCII `'`.
- `drizzle/meta/_journal.json` + `drizzle/meta/0040_snapshot.json` — Drizzle migration journal entry and
  matching schema snapshot chained from `0039_snapshot.json`.
- `test/create-unit.test.ts` — extend the existing `"holds the official 2-level list, read-only for the app role"`
  test to assert the 9/25 province prefix split, 0 non-NFC or curly-apostrophe rows, `23938` / absence of
  `23737`, and sample upgraded wards (`26368`, `09319`).

## Risks & mitigations
- **FK integrity on `unit.commune`**: handled by inserting `23938` first, migrating `unit.commune`, then
  deleting `23737` inside the same migration.
- **No app role privilege changes**: `0040` runs under `MIGRATE_DATABASE_URL` (`aolam_owner`) and does not
  modify grants; existing `test/create-unit.test.ts` asserts `aolam_app` remains read-only.
