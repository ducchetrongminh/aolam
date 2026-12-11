# Tasks 007: Weekly attendance

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0017 accepted (PO, 10/12/2026).

Part 1 — sĩ số gia đình
- [x] T1 Week rules and meeting day: `src/week.ts` with unit tests (VN time, Chủ nhật and Thứ
  Bảy units, week picking); migration `unit.meeting_weekday`; field on `/thong-tin`
  (managers) — covers meeting day, default week, 23:30 Chủ nhật
- [x] T2 Headcount data and week page (mock first): migration `headcount` (ADR 0017);
  `GET /si-so` view and `GET|POST /si-so/ghi` entry (sửa đổi 10/12/2026), prefill Sĩ số,
  validation, totals, prev/next, who/when, one record per week
  (second save refused), every Huynh trưởng, no-Đoàn state; home row; isolation tests — covers part 1
  week ACs, permissions, A/B
- [x] T3 Headcount history, export, e2e: `/si-so/lich-su`; Đoàn delete drops rows; unit delete;
  "Sĩ số" sheet in export and spec 006 Sửa đổi line; e2e layout 360/1280 and 8-Đoàn phone page —
  covers history, delete, export, layout

Part 2 — điểm danh Đoàn
- [x] T4 Roll call data, list and save (mock first): migration `roll_call` (ADR 0017);
  `rollCallPeople` with unit tests; `/diem-danh` overview; `/diem-danh/doan/:id` view and save
  without script; all-marked rule, eligibility check on POST, one record per week,
  permissions (manager or in charge), read-only view; home row; isolation tests — covers
  overview, list, hidden count, save, reopen, refusals, A/B
- [x] T5 Roll call script and links: live counts, "Tất cả có mặt", "Mới thêm, chưa điểm danh" on
  reopen; headcount prefill from roll call — covers live counts, all present, reopen, prefill
- [x] T6 History, profile, deletes, export: `/diem-danh/doan/:id/lich-su`; "Điểm danh" on the
  Đoàn sinh profile; cascades on member and Đoàn delete, transfer; "Điểm danh" sheet in export and
  spec 006 Sửa đổi line — covers history, profile, spec 001/002/005/006 links
- [x] T7 e2e: 40-person roll call on a 360px phone, 44×44 targets, live counts, "Tất cả có
  mặt", save error keeps marks, layout 360/1280 for every new page — covers Giao diện, network
  error
