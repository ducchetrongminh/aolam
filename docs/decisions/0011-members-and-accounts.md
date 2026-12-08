# 0011. One `member` table for Đoàn sinh and Huynh trưởng; login in `account`

- Status: Accepted
- Date: 2026-12-08
- Decider: product owner (accepted 2026-12-08, PR #43)

## Context
Spec 002 (done, tasks T1–T10) stores a Huynh trưởng as a `leader` row: name, dharma name, email,
status (Đang sinh hoạt / Đã nghỉ), admin flag. Positions (`position`), giao tạm
(`troop_assignment`) and join requests point at it. Spec 001 (planned) adds the Đoàn sinh as a
separate `member` table.

PO (2026-12-08): Huynh trưởng and Đoàn sinh are both members of GĐPT, and a Huynh trưởng was
usually a Đoàn sinh before (so has bậc, trại and dates from then). Only people who are invited to
manage the web app need login data; for everyone else the app only keeps their member record.
No real data exists yet, so changing the model costs a migration of test data only; after real
data it would also cost a data migration.

## Options
1. **Keep two tables** (`leader` for Huynh trưởng with login, `member` for Đoàn sinh only).
   Pros: no change to spec 002's code. Cons: a Huynh trưởng's history as Đoàn sinh needs a second
   record or a copy; a Huynh trưởng without login (most of a big unit's) has no place; "Huynh
   trưởng và sách tịch" (a later spec) would add a third shape.
2. **One `member` table for every member, with a `kind` (`doan_sinh`, `huynh_truong`), plus an
   `account` table for login** (PO's proposal). `member` holds the person (name, dharma name,
   birth date, gender, join and vow dates, status, bậc and trại columns). `account` holds only
   what login and management need: `member_id`, `email`, `is_admin`; it exists only for people
   invited to the web app. Positions and giao tạm point at `member`. Pros: one record per person
   across their life in GĐPT; Huynh trưởng without login possible; a later Huynh trưởng spec adds
   columns, not a new table. Cons: a refactor of spec 002's code and tests before spec 001's
   Đoàn sinh work; many columns apply to one kind only (Đoàn, nhóm, phụ huynh to Đoàn sinh; chức
   vụ to Huynh trưởng), kept apart by checks; rules per kind (who may edit what) must be written
   down, because "Huynh trưởng" rows and Đoàn sinh rows now share one table and one policy.
3. **A common `person` table plus one profile table per kind** (`doan_sinh_profile`,
   `huynh_truong_profile`), and `account`. Pros: no kind-specific nulls. Cons: every screen joins
   two tables; the Huynh trưởng's old Đoàn sinh bậc and trại would live in the Đoàn sinh profile
   of someone who is no longer a Đoàn sinh, which is awkward; more tables and policies for about
   50 people per unit.

## Decision
Option 2 (PO).
- `member`: every member of the unit. `kind` is `doan_sinh` or `huynh_truong`. Columns that only
  apply to a Đoàn sinh (`troop_id`, `squad_id`, `squad_role`, guardian name and phone) are
  nullable, with a check that a Đoàn sinh has a Đoàn. The bậc and trại columns exist for both
  kinds, so a Huynh trưởng keeps what they did as a Đoàn sinh. Huynh trưởng's own levels and
  ranks (Kiên, Trì, Định, Lực; Tập, Tín, Tấn, Dũng) come with their spec, as columns here.
- `account` (replaces `leader`): `member_id` (unique), `unit_id`, `email` (unique per unit,
  lower case), `is_admin`, `created_at`. No status column: a person can log in when they have an
  `account` and their `member.status` is Đang sinh hoạt.
- `position` and `troop_assignment` refer to `member` (with a check in code, and for positions a
  database check, that the member is a Huynh trưởng).
- Unit isolation is unchanged: `unit_id` on every row, row-level security (ADR 0006, 0007). ADR
  0008 still holds (no user table, the verified email is the identity; the email is looked up in
  `account` where it used `leader`).
- For now every Huynh trưởng is created by joining through the link, as before, so each has a
  `member` and an `account`. Records of Huynh trưởng without an account, and linking an email to
  an existing record, are for a later spec.

## Consequences
- One refactor task in spec 002 (migrate `leader` to `member` + `account`, repoint `position`,
  `troop_assignment`, join, requests, leaders pages, tests) comes before spec 001's Đoàn sinh
  tasks. Behaviour for users does not change.
- "Xóa Huynh trưởng" removes the `account` and the `member`; "Đã nghỉ" is `member.status`.
- Code names: `Member` now means any member; a Đoàn sinh is a `Member` with `kind = doan_sinh`.
- Rights per kind: seeing and editing Huynh trưởng rows keeps spec 002's rules; Đoàn sinh rows
  follow spec 001's. Every route filters by `kind`, and tests check that a Đoàn sinh route
  cannot read or change a Huynh trưởng row and the other way round.
- Children's data and Huynh trưởng data share a table: the isolation tests and
  `/security-review` of each task matter more.
