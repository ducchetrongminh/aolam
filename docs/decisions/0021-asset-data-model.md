# 0021. Asset data model: one table, nullable Đoàn, type as a check constraint

- Status: Accepted (PO, 12/12/2026)
- Date: 2026-12-12
- Decider: product owner

## Context
Spec 011 adds a per-unit list of khí mãnh (assets): name, Thuộc về ("Cả đơn vị" or one Đoàn), Loại
(six fixed values), Số lượng (integer ≥ 0, edited in place), Vị trí, Ghi chú; who saved last and
when. No borrowing, no history, no photos, no money (PO, 12/12/2026).

Rules the data must hold, whatever the code does:
- Unit isolation by row-level security (ADR 0006, 0007); integer ids (ADR 0015).
- Deleting a Đoàn must never delete its assets: they move to "Cả đơn vị" or to another Đoàn
  (spec 011). The Đoàn delete screen lets the person choose; the database must still not lose
  assets if some other path deletes a Đoàn.
- Deleting a unit deletes its assets (spec 005); deleting a Huynh trưởng keeps the asset and drops
  the "saved by" name (as ADR 0017).
- Not personal data (constitution VI): names of things, no people.

## Options
1. **One table `asset`; `troop_id` nullable (null = Cả đơn vị); `kind` text with a check
   constraint; Đoàn foreign key `on delete set null (troop_id)`.**
   - Pros: one table, one query for the list and the export; the Đoàn delete screen moves assets
     with one `update` and the foreign key is the backstop (an unexpected Đoàn delete falls back to
     "Cả đơn vị", nothing lost); same shape as `headcount` and `roll_call` (check constraints on
     text, ADR 0017).
   - Cons: a new Loại value needs a migration (rare; six values are fixed by the PO).
2. **Two tables: `unit_asset` and `troop_asset`.** Pros: "Thuộc về" is structural. Cons: two
   copies of every query, form, export and test; moving between them on Đoàn delete is a
   copy-and-delete.
3. **`troop_id` with `on delete cascade`.** Pros: nothing to write. Cons: loses assets when a Đoàn
   is deleted; the PO decided it must not.
4. **Loại as a lookup table or a Postgres enum.** Pros: names editable per unit (lookup). Cons: the
   PO fixed the list; a lookup table is more tables and a screen nobody asked for; a Postgres enum
   is awkward to change in drizzle migrations.

## Decision
Option 1. Table `asset (id, unit_id, troop_id null, name, kind, quantity, location null, note
null, saved_by null, saved_at)`:
- `kind in ('ritual','activity','camp','arts','books','other')` (labels Nghi lễ, Sinh hoạt, Trại và
  ngoài trời, Văn nghệ, Kinh sách và tài liệu, Khác); `quantity >= 0`; `name` non-empty after trim.
- `(unit_id, troop_id)` → `troop (unit_id, id)` `on delete set null (troop_id)`; `unit_id` →
  `unit` `on delete cascade`; `(unit_id, saved_by)` → `member (unit_id, id)` `on delete set null
  (saved_by)`; policy `unit_isolation`.
- Index `(unit_id, troop_id)` for the list filter.
- Two phones may change the same quantity: the last save wins (no `base` check, unlike ADR 0017:
  a count the person just saw is cheap to correct, and the row shows who saved last and when).

## Consequences
Assets are one simple table; Đoàn deletion cannot lose them. The Đoàn delete screen
(`troops.tsx`) gains a "chuyển khí mãnh sang" choice. Adding a Loại later is a migration plus a
label. Two quick edits can overwrite each other's quantity; accepted for a list of counts.
