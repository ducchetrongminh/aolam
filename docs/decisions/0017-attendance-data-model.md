# 0017. Attendance data model: two tables, one record per week

- Status: Accepted
- Date: 2026-12-10
- Decider: product owner (accepted 2026-12-10, PR #64)
- Amended: 2026-12-10, spec 007 sửa đổi (PO): the Đoàn sinh numbers are cũ and mới, entered
  separately (`returning_present`, `new_present`), no longer "hiện diện including mới"; the check
  `new_present ≤ doan_sinh_present` is gone. The meeting date is not chosen per week.

## Context
Spec 007 adds two weekly records that are independent and both optional:
- **Sĩ số gia đình** (headcount): per unit and week, per Đoàn four numbers (sĩ số, Đoàn sinh
  cũ hiện diện, Đoàn sinh mới hiện diện, Huynh trưởng hiện diện), plus a Ban Thường vụ row (sĩ số,
  hiện diện). No names.
- **Điểm danh Đoàn** (roll call): per Đoàn and week, one of three marks per Đoàn sinh and per
  Huynh trưởng in charge of the Đoàn.

Rules the data must hold, whatever the code does:
- **One record per week, never two** (PO, 10/12/2026): one headcount row per Đoàn per week, one
  mark per person per week. Saving again replaces it; there is no second version to choose from.
- A person is marked in at most one Đoàn per week.
- Marks of a deleted person go with them; deleting a Đoàn deletes its headcount rows and marks
  (PO); deleting a unit deletes all (spec 005).
- Unit isolation by row-level security (ADR 0006, 0007); integer ids (ADR 0015).
- Two Huynh trưởng may have the same week open on two phones. When both press "Lưu", the first
  is saved, the second is refused with "Đã có người lưu tuần này" and reopens to see it. Still
  one record; nobody's save is lost silently.

The roll call is children's personal data (who was absent, `docs/constitution.md` VI); the
headcount is not. The schema is hard to change once units have years of weeks in it.

## Options
1. **Two tables, one row per Đoàn and one row per person** (PO's proposal).
   - `headcount (unit_id, week_start, troop_id, meeting_on, enrolled, returning_present,
     new_present, huynh_truong_present, saved_by, saved_at)`: one row per Đoàn per week; the Ban
     Thường vụ row is the one with `troop_id` null (`enrolled` and `huynh_truong_present` used).
     `unique nulls not distinct (unit_id, week_start, troop_id)`.
   - `roll_call (unit_id, week_start, troop_id, meeting_on, member_id, status, saved_by,
     saved_at)`: one row per person per week. A Đoàn's roll call is its rows for that week; the
     counts ("Có mặt 18/24") are counted from them, not stored. `unique (unit_id, week_start,
     member_id)`.

   Pros: two tables; every rule is a key or a foreign key; counts never disagree with marks.
   Cons: `meeting_on`, `saved_by`, `saved_at` are repeated on each row of a Đoàn-week (or of the
   unit's week); the save writes them all at once in one transaction, so they stay equal.
2. **Four tables: a header row per week (or per Đoàn-week) plus detail rows.** Pros: date and
   "who saved" stored once; a check that `meeting_on` is one value comes free. Cons: two more
   tables, joins everywhere, and nothing the two-table design cannot keep with one save per
   transaction.
3. **One row per record, marks as `jsonb`.** Pros: fewest rows. Cons: the database cannot check
   that a member exists, is in the unit, or is marked once per week; deleting a member or Đoàn
   rewrites JSON in every week.

## Decision
Option 1. Details:
- **Week key** `week_start` (the Monday, `date`, check `extract(isodow) = 1`), `meeting_on`
  checked to be in `[week_start, week_start + 6]`. The unit's day is `unit.meeting_weekday`
  (`smallint`, ISO 1 = Thứ Hai … 7 = Chủ nhật, default 7). Changing it never rewrites saved weeks.
- **Foreign keys** `(unit_id, troop_id)` → troop and `(unit_id, member_id)` → member, `on delete
  cascade`; `unit_id` → unit cascade.
- **Who saved** `saved_by` → member, `on delete set null (saved_by)` (PostgreSQL 15+, we run
  16): deleting a Huynh trưởng keeps the week and drops their name.
- **Save** of a headcount week or a Đoàn's roll call: in one transaction, lock the rows of that
  week (`for update`), compare their `saved_at` with the one the form was loaded with (none for a
  first save), refuse if different, else delete and insert the rows. Two first saves meet the
  unique key (`23505`) and get the same refusal.

## Consequences
- Easier: two tables to secure and migrate; history, profile and export are plain queries on
  them; counts always match the marks.
- Harder: repeated per-row fields must be written together (one save function per table).
- Personal data: `roll_call` is children's data; kept until the person, Đoàn or unit is deleted
  (PO); no reason for absence is stored.
