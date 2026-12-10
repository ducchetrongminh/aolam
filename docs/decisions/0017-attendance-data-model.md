# 0017. Attendance data model: weekly headcount and Đoàn roll call

- Status: Proposed
- Date: 2026-12-10
- Decider: product owner

## Context
Spec 007 adds two weekly records that are independent and both optional:
- **Sĩ số gia đình** (headcount): per unit and week, per Đoàn four numbers (sĩ số, Đoàn sinh
  hiện diện, Đoàn sinh mới, Huynh trưởng hiện diện), plus one Ban Thường vụ number. No names.
- **Điểm danh Đoàn** (roll call): per Đoàn and week, one of three marks per Đoàn sinh and per
  Huynh trưởng in charge of the Đoàn.

Rules the data must hold, whatever the code does: one headcount per unit per week; one roll call
per Đoàn per week; a person marked in at most one Đoàn per week; marks of a deleted person go
with them; deleting a Đoàn deletes its headcount rows and roll calls (PO); deleting a unit
deletes all (spec 005); unit isolation by row-level security (ADR 0006, 0007); integer ids
(ADR 0015). Two people may save the same week at once; the second must not overwrite the first.
The roll call is children's personal data (who was absent, `docs/constitution.md` VI); the
headcount is not.

The schema is hard to change once units have years of weeks in it.

## Options
1. **Rows per mark and per Đoàn (normalised).** Tables `headcount` (unit, week), `headcount_troop`
   (one row per Đoàn with numbers), `roll_call` (Đoàn, week), `roll_call_mark` (one row per
   person, with `week_start` copied in). Pros: every rule above is a key or a foreign key
   (`unique (unit_id, week_start, member_id)` on marks; `on delete cascade` from member and
   Đoàn); history and the profile's last 12 marks are plain indexed queries; the export reads
   rows. Cons: four tables; a roll call of 40 is 40 rows written per save (replace all).
2. **One row per record, marks as `jsonb`.** `roll_call.marks = {member_id: status}`,
   `headcount.troops = [{troop_id, ...}]`. Pros: two tables, one write per save. Cons: the
   database cannot check that a member exists, is in the unit, or is marked once per week;
   deleting a member or Đoàn means rewriting JSON in every week; the profile query scans JSON.
3. **Counts only, no per-person marks.** Pros: no children's attendance data at all. Cons: not
   the spec (PO wants per-person marks for the roll call).

Smaller choices inside option 1:
- **Week key** `week_start` (the Monday, `date`), with `meeting_on` checked to be in
  `[week_start, week_start + 6]`. The unit's day is `unit.meeting_weekday` (`smallint`, ISO 1 =
  Thứ Hai … 7 = Chủ nhật, default 7). Changing it never rewrites saved weeks.
- **Who saved** `saved_by` → member, `on delete set null (saved_by)` (PostgreSQL 15+, we run 16),
  so deleting a Huynh trưởng keeps the week and drops their name; `saved_at timestamptz`.
- **Concurrent saves**: the form carries the `saved_at` it was loaded with (empty for a new
  record). Save locks the row (`for update`), and refuses if `saved_at` differs; two first saves
  meet the unique key (`23505`), answered the same way. No version column.
- **Headcount Đoàn row** exists only for a Đoàn that was filled in ("Chưa ghi" = no row); a Đoàn
  created later simply has no row in old weeks.

## Decision
Option 1 with the smaller choices above. The rules are kept by the database, where unit
isolation already lives, and every screen of the spec is a simple query.

## Consequences
- Easier: correctness under concurrent saves and deletes; history, profile and export queries;
  a later per-person headcount or monthly totals read the same rows.
- Harder: four new tables with row-level security and grants in one migration; a roll-call save
  deletes and re-inserts its marks (fine at ≤ 100 rows).
- Personal data: `roll_call_mark` is children's data; kept until the person, Đoàn or unit is
  deleted (PO); no reason for absence is stored.
