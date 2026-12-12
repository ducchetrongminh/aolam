# Tasks 012: Event attendance (Hoạt động và điểm danh hoạt động)

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0022 must be Accepted by the PO before T1.

- [ ] T1 Activity data, list, form, delete (mock first): migration `activity` and
  `activity_attendee` (ADR 0022) with RLS and grants; `src/activity-rules.ts` (`validateActivity`,
  kinds) with unit tests; `/hoat-dong` list with filters and paging, `/hoat-dong/them`,
  `/hoat-dong/:id/sua`, manager-only delete with confirm; home row; glossary and actors; isolation
  tests — covers home row, create, validation, same-day, edit, delete, list, A/B
- [ ] T2 Attendance (mock first): `activityPeople` with unit tests;
  `GET|POST /hoat-dong/:id/diem-danh` (checkboxes, guests, save under row lock, stale `base` → 409,
  eligibility on POST); detail page `/hoat-dong/:id` with counts and who/when; the script (live
  counts, search, Đoàn filter, "Chọn cả Đoàn", fetch save) — covers attendance ACs, detail page
- [ ] T3 Profile, cascades, export: section "Hoạt động đã tham dự" on the Đoàn sinh page and the
  Huynh trưởng record page; member delete, Đoàn delete, transfer, unit delete and waiting tests;
  sheets "Hoạt động" and "Tham dự hoạt động" in export and spec 006 Sửa đổi line — covers profile,
  spec 001/002/005/006 links
- [ ] T4 e2e: attendance on a 360px phone (44px rows, live count, "Chọn cả Đoàn", search, network
  error keeps choices), 150-member unit, layout 360/1280 for every new page — covers Giao diện,
  network error, 150 people
