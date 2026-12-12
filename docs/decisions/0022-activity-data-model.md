# 0022. Activity data model: one record per activity, attendees in a second table

- Status: Proposed
- Date: 2026-12-12
- Decider: product owner

## Context
Spec 012 adds **hoạt động** (trại, lễ, khóa tu, khác): a name, a kind, a date range, optional place
and note, and one attendance record per activity: who attended, a count of outside guests, who
saved last and when.

Rules the data must hold, whatever the code does:
- **One attendance record per activity, never two.** Saving again replaces it.
- A person is listed at most once per activity.
- Attendees of a deleted person go with them (cascade). Deleting a Đoàn keeps the activity and the
  attendees; they lose only the Đoàn label ("Chưa xếp Đoàn", spec 012).
- A transfer to another Đoàn never rewrites old records: the Đoàn **at the time of saving** is kept
  per attendee (PO, 12/12/2026), like spec 007.
- Deleting an activity deletes its attendees; deleting a unit deletes all (spec 005).
- Unit isolation by row-level security (ADR 0006, 0007); integer ids (ADR 0015).
- Two Huynh trưởng may have the same activity open on two phones. When both press "Lưu", the first
  is saved, the second is refused with "Đã có người lưu" and reopens to see it (as ADR 0017).
- "No one attended" is a valid saved record, different from "not recorded yet".

The attendee rows are children's personal data (who went to a camp, `docs/constitution.md` VI);
the activity itself is not. Kept until the person, activity or unit is deleted.

## Options
1. **Two tables: `activity` (header, with the attendance summary) and `activity_attendee` (one row
   per person).**
   - `activity (id, unit_id, name, kind, starts_on, ends_on, place, note, created_by, created_at,
     guests, attendance_saved_by, attendance_saved_at)`. `attendance_saved_at` null = not recorded
     yet; non-null with no attendee rows = recorded, nobody came. `kind in ('camp','ceremony',
     'retreat','other')`, `ends_on` null or `>= starts_on`, `guests >= 0`.
   - `activity_attendee (id, unit_id, activity_id, member_id, troop_id, unique (activity_id,
     member_id))`; `troop_id` is the Đoàn at the time of saving (null for Huynh trưởng).
   Pros: "who saved, when, guests" stored once, on the row that is locked for the save; the
   database holds every rule above as a key or foreign key; counts are counted, never stored.
   Cons: the save touches two tables in one transaction.
2. **Reuse `roll_call` with a nullable `activity_id`.** Pros: no new table. Cons: `roll_call` keys
   and checks are weekly (`week_start` Monday, one mark per person per week, three statuses);
   loosening them weakens spec 007's rules; the profile, export and delete queries of 007 would all
   need a filter to stay correct.
3. **One table, attendees as a `jsonb` array on `activity`.** Pros: one row. Cons: the database
   cannot check that a member exists or is in the unit; deleting a member rewrites JSON in every
   activity; the profile query ("which activities did this person attend") needs a JSON scan.

## Decision
Option 1. Details:
- **Foreign keys** `(unit_id, member_id)` → member `on delete cascade`; `(unit_id, activity_id)` →
  activity `on delete cascade`; `(unit_id, troop_id)` → troop `on delete set null (troop_id)`
  (PostgreSQL 15+, we run 16); `unit_id` → unit cascade.
- **Who saved** `attendance_saved_by`, `created_by` → member `on delete set null (…)`: deleting a
  Huynh trưởng keeps the activity and drops their name.
- **Save** of the attendance: in one transaction, lock the activity row (`for update`), compare its
  `attendance_saved_at` (as epoch microseconds, the token the form was loaded with; empty for a
  first save) with the stored one, refuse if different, else delete and insert the attendees and
  update `guests`, `attendance_saved_by`, `attendance_saved_at`. Two first saves serialize on the
  row lock; the second sees a different token and is refused. Editing the activity's own fields
  (name, dates) does not touch `attendance_saved_at`.
- **Indexes** `(unit_id, member_id)` on attendees for the profile; `(unit_id, starts_on desc)` on
  activities for the list.
- **Dates** are plain `date` (no time zone), as every date in the app.

## Consequences
- Easier: two tables to secure and migrate; list, profile and export are plain queries; counts
  always match the marks; weekly attendance (spec 007) is untouched.
- Harder: `guests` and the saver live on the activity row, so a save writes two tables together
  (one save function).
- Personal data: `activity_attendee` is children's data; no reason, no free text per person.
