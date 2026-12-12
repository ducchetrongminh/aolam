# Tasks 016: Promote a Đoàn sinh to Huynh trưởng

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0029 and ADR 0030 are Accepted.

- [ ] T1 Migration and schema: widen the `current_level` check (Huynh trưởng values, `kien_huynh_truong`, kind check), `allowed_email.member_id`,
  catalog and isolation tests — covers D3 (columns)
- [ ] T2 SQL: `join_unit` links to `member_id` when set, `unit_by_token` returns `linked_name`,
  join page shows the record's name; tests for cross-unit and already-linked cases — covers L1
- [ ] T3 Leader lists and pages accept a Huynh trưởng without account (left join in
  `leaders.tsx`, `positions.tsx`, "chưa có tài khoản" lozenge), `current_level` shown by kind
  and editable on the Huynh trưởng page; hidden guardian fields in page, Excel and record —
  covers A12
- [ ] T4 `promote-rules.ts` plus promote routes and pages (confirmation, one transaction,
  guarded update, bậc đang học, default Tập sự, số danh bộ kept) — covers A1–A11, N1, N2, D1, D2, D3
- [ ] T5 Email at promotion, and "Mời đăng nhập" on a Huynh trưởng record without account —
  covers L1–L3
- [ ] T6 Approval of a join request can link to a record without account (`ho-so`) — covers L4
- [ ] T7 Reverse route and page (`ve-doan-sinh`), last-manager and gender rules — covers R1–R3
- [ ] T8 E2E `e2e/promote.spec.ts`; user guide section (spec 010); amend headers of specs 001
  and 002 and `docs/domain/actors.md` (managers promote); spec 016 `Implemented` after the
  security review
