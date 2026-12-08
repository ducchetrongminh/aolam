# Tasks 001: Member list

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's "Testing"
table. No ADR is needed; tasks can start in order once the plan is merged. Spec 002 must be
done before this feature is used (spec "Phụ thuộc"); its T11 is done in T2 below, and its T12
(deployment) is the PO's. Each task updates `docs/domain/glossary.md` with the code names it
introduces and runs `/uiux` before its screens, `/security-review` before its PR, and the
UI-checklist review of phone and laptop screenshots (shown to the PO in the session, never
committed).

- [ ] T1 Đoàn and Đội/Chúng/Đàn screens: `Squad` table (RLS, name index, `kind`), `src/member-access.ts`
  (`canManageStructure`, `canEditMember`, `canTransfer`), "Đoàn" list and page, create Đoàn,
  rename, change gender (with the "N Đoàn sinh sẽ khác giới tính" step; the count is 0 until
  `Member` exists), delete Đoàn, create, rename, delete group; unit home rows "Đoàn" — covers A1,
  A2, A3 (Đoàn and group part), A5, Q1, Q2 (Đoàn side), Q3
- [ ] T2 `Member`, `MemberLevel`, `MemberCamp` tables (all RESTRICT rules), `src/member-rules.ts`
  and `src/levels.ts` (fold, partial dates, current bậc, age, warnings, reminder, sort),
  "Đoàn sinh" list (grouped, counts, search, Đoàn filter, "Đã nghỉ / chuyển đi") and detail,
  `tel:` link, unit home row "Đoàn sinh"; refuse deleting a Đoàn or group that has Đoàn sinh; spec
  002 T11: hide "Xóa đơn vị" and refuse deletion when the unit has any Đoàn sinh (tick it in
  spec 002's `tasks.md`); tests seed members as the owner role since no screen adds them yet —
  covers A1, A2, A8, V1–V6, E5, E6, Q4, D3 (+ spec 002 D3)
- [ ] T3 Add Đoàn sinh: Đoàn picker, shared profile form (three-box dates with "chỉ biết năm",
  gender, group and role, parent), required-field and date validation, age and gender warnings,
  group rules by gender; the all-routes "view-only leader gets 403 on every POST" test — covers
  A2, A3 (Đoàn sinh part), E1–E4, E7–E10
- [ ] T4 Edit Đoàn sinh: same form, Đoàn fixed; in-charge rights (own Đoàn only, giao tạm, right
  ends when removed); changing gender while in an Đội/Chúng asks first; Đoàn gender change now
  counts real members — covers A2, A6, A7, E4, E8, E9, E10, E11, Q2
- [ ] T5 Quá trình tu học: add, edit, delete bậc and camp rows (any ngành, grouped, current ngành
  first), exam date, current bậc recomputed — covers A2, E2, E3, E5, L1, L2, L4
- [ ] T6 Status, transfer, delete: Đã nghỉ / Đã chuyển đi / restore, "Chuyển Đoàn" (key roles
  only, role dropped, optional group, history kept), delete for good with a second confirmation;
  when all tasks are merged, set the spec to `Trạng thái: Implemented` — covers A2, A3, A4, E8,
  E12, L3, S1, S2
