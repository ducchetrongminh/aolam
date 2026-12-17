# Tasks 001: Member list

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's "Testing"
table. **spec 002 T13 must be merged before T2** (ADR 0011 is Accepted); T1 can start once the
plan is merged. Spec 002 must be
done before this feature is used (spec "Phụ thuộc"); its T11 is done in T2 below, and its T12
(deployment) is the PO's. Each task updates `docs/domain/glossary.md` with the code names it
introduces and runs `/uiux` before its screens, `/security-review` before its PR, and the
UI-checklist review of phone and laptop screenshots (shown to the PO in the session, never
committed).

- [x] T1 Đoàn and Đội/Chúng/Đàn screens: `Squad` table (RLS, name index, `kind`), `src/member-access.ts`
  (`canManageStructure`, `canEditMember`, `canTransfer`), "Đoàn" list and page, create Đoàn,
  rename, change gender (with the "N Đoàn sinh sẽ khác giới tính" step; the count is a stub
  returning 0 until T2), delete Đoàn, create, rename, delete group; unit home row "Đoàn" —
  covers A1, A2, A3 (Đoàn and group part), A5, Q1, Q2 (Đoàn side), Q3
- [x] T2 Data and rules, no new screen: Đoàn sinh columns on `Member` (created by spec 002 T13), `current_level`, tu học columns
  (generated from `LEVELS` and `CAMPS`), the RESTRICT rules, checks and the unit-delete trigger, `MEMBER_GENDERS`, `src/member-rules.ts` and `src/levels.ts` (fold,
  partial dates, current bậc, age, warnings, reminder, sort; unit-tested), glossary reconciled
  with the schema; the real count in the Đoàn gender-change step replaces T1's stub; refuse
  deleting a Đoàn or group that has Đoàn sinh; spec 002 T11: hide "Xóa đơn vị" and refuse deletion
  when the unit has any Đoàn sinh (tick it in spec 002's `tasks.md`); tests seed members as the
  owner role — covers A2 (DB), Q2, Q4, D3 (and spec 002 D3)
- [x] T3 Đoàn sinh list and detail: grouped list with counts, search, Đoàn filter, "Đã nghỉ /
  chuyển đi", detail with age, ngành and gender, current bậc, tu học by date, warnings,
  reminder, `tel:` link; unit home row "Đoàn sinh"; member counts on the Đoàn list; 150-member
  CPU check — covers A1, A2, A8, V1–V6, E4 (display), E5
- [x] T4 Add Đoàn sinh: Đoàn picker, shared profile form (date pickers, gender, group and
  role, parent), required-field and date validation, age and gender warnings, group rules by
  gender; the test that posts every `POST` route as a view-only leader — covers A2, A3 (Đoàn sinh
  part), E1–E4, E7–E10, E13, L6
- [x] T5 Edit Đoàn sinh: same form, Đoàn fixed; in-charge rights (own Đoàn only, giao tạm, right
  ends when removed); role dropped when the group changes; changing gender while in an Đội/Chúng
  asks first — covers A2, A6, A7, E4, E7–E13 (E12: group change)
- [x] T6 Quá trình tu học: one page per Đoàn sinh with the 12 bậc (grouped by ngành, current
  ngành first) and 3 camps, record, overwrite or empty each; exam date,
  level proposal on a new ngày lên bậc or ngày trúng cách — covers A2, A3, A6, A7, E2, E3, E4, E5, L1, L2, L4, L5
- [x] T7 Status and delete: Đã nghỉ / Đã chuyển đi / restore, delete for good with a second
  confirmation — covers A2, A3, A6, A7, S1, S2
- [x] T8 Chuyển Đoàn: key roles only, role dropped, optional group (same group rules, age and
  gender warnings), history kept; when all tasks are merged, set the spec to `Trạng thái:
  Implemented` — covers A2, A4, E7, E10, E12, E14, L3
- [x] T9 Amendment (17/12/2026): allow Huynh trưởng in charge of a Đoàn (Đoàn trưởng, Đoàn phó,
  or giao tạm) to add and permanently delete Đoàn sinh of their own Đoàn only (`canAddMember`,
  `canDeleteMember`), keeping 403 for other Đoàn and plain Huynh trưởng — covers A2, A3, A6, A7, S2
