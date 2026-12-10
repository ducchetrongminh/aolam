# 0014. Deleting a unit that has Đoàn sinh

- Status: Proposed
- Date: 2026-12-10
- Decider: product owner

## Context
Spec 005 lets managers delete a unit that has Đoàn sinh, after a 7-day wait they can cancel.
Today `unit_delete_guard` (migration 0022) refuses any `DELETE` on `unit` while a Đoàn sinh
exists, and the app role has full DML on `unit`. Two more things stand in the way: the member
foreign keys to `troop` and `squad` are `ON DELETE RESTRICT`, which Postgres checks per row, so a
cascade from `unit` that removes a `troop` before its `member` rows can fail by order. The guard
must still stop an accidental `DELETE` from app code.

## Options
1. Drop the trigger — simplest; loses the backstop against deleting children's data by mistake.
2. Trigger bypassed by a session setting (a custom `SET`) that only the purge job sets — the app
   role can set any custom setting too, so the backstop is not real.
3. Trigger allows the delete only when the unit's own row says it waited out the 7 days
   (`delete_requested_at <= now() - 7 days`); the app role cannot write that column (column
   privileges), only owner functions can. Needs one column and two small functions.

## Decision
Option 3. The wait the PO asked for and the database rule become the same fact, so no code path
(including a bug) deletes a unit with Đoàn sinh early. Also change the two member foreign keys to
`NO ACTION` (checked at the end of the statement): a single `DELETE` of a `troop` still refuses
while members use it, and a cascade from `unit` works in any order.

## Consequences
- New `unit.delete_requested_at` (null = normal). Revoking `UPDATE` on that column from the app
  role means `request_unit_delete` and `cancel_unit_delete` (owner functions, same style as
  `purge_expired`) are the only writers.
- `purge_expired()` also deletes units past the wait, so the daily job needs no new trigger.
- A unit stays readable by the database during the wait; the app hides it (plan 005).
- Neon's recovery window and backups keep the data after the real delete (spec 005).
