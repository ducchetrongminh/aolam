# 0027. Unit intro: one nullable column on `unit`, `null` means "use the default"

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner

## Context
Spec 015 adds **Giới thiệu đơn vị**: one short line (at most 120 characters) shown under the unit's
name on the unit home. Rules the data must hold:
- A unit that never set it, **including units created before this feature**, shows the default
  sentence "Cùng nhau tu học, sinh hoạt và lớn lên dưới mái nhà áo lam."
- A manager who clears the box and saves gets **no line at all**, and it must not fall back to the
  default later (PO, 12/12/2026).
- Only managers write it; every Huynh trưởng of the unit reads it (row-level security as the rest of
  `unit`, ADR 0006). The app role can update only the `unit` columns it is granted (migration 0023),
  so the new column needs its own `GRANT UPDATE`.
- Plain text, no markup. It is not personal data of Đoàn sinh.

## Options
1. **`unit.intro text null`; `null` = never set (show default), `''` = deliberately empty.**
   - Pros: one column, no backfill, existing units get the default with no data migration; if the PO
     rewords the default later, every unit that never set one follows it.
   - Cons: two "empty" values to remember; code must test `=== null`, not falsiness. Mitigated by one
     function `introOf(stored)` with unit tests.
2. **`unit.intro text not null default '<default sentence>'`; empty string = no line.**
   - Pros: no null handling; the stored value is what the page shows.
   - Cons: the default is copied into every row; rewording it needs a data migration, and cannot tell
     "chose the default" from "never chose".
3. **A separate `unit_profile` table** for this and future fields (cover image, founding year).
   - Pros: room to grow.
   - Cons: a join and a second RLS policy for one string; the other options are not needed yet
     (spec 015 "Ngoài phạm vi"). Can be split out later by a plain migration.

## Decision
Option 1. Smallest change that gives the PO's three behaviours.

## Consequences
- Migration adds `intro text` (nullable, `check (char_length(intro) <= 120)`) and
  `GRANT UPDATE ("intro") ON "unit" TO aolam_app`.
- Save writes `''` when the box is empty, never `null`; `null` only for rows that never saved.
- Export (spec 006) writes the displayed value, or an empty cell when `''`.
- Adding more profile fields later may justify option 3; not needed now.
