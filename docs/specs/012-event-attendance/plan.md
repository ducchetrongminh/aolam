# Plan 012: Event attendance (Hoạt động và điểm danh hoạt động)

Spec: `./spec.md`

## Approach
Server-rendered Hono pages under `/don-vi/<unit>/hoat-dong…`, behind `unitGuard`, reading and writing
through `c.var.unit.tx` (row-level security, ADR 0006, 0007). No new dependency. Same shape as spec
007 (`headcount.tsx`, `roll-call.tsx`), without weeks.

- **Roles.** Every active Huynh trưởng (the `unitGuard` already guarantees it) creates, edits and
  records attendance; only managers (`roles.isManager`, `member-access.ts`) delete. A new
  `canDeleteActivity(roles)` next to `canManageStructure`; POSTs check it before reading the body.
- **Module `src/activity.tsx`** (routes, pages) and **`src/activity-rules.ts`** (pure: `KINDS` with
  labels, `validateActivity(input)` → fields or errors using `parseDate` from `member-rules.ts`,
  `activityPeople(...)`, `countAttendance(...)`). Pages, all in Vietnamese:
  - `GET /hoat-dong?loai=&nam=&trang=` list: newest `starts_on` first, row = name, kind, dates,
    "Tham dự X" or "Chưa điểm danh"; filters kind and year (years present in the data); 20 per page,
    "Xem thêm" asks for `trang + 1`; empty state; button "Thêm hoạt động".
  - `GET|POST /hoat-dong/them` and `/hoat-dong/:id/sua`: form name, kind (select), start date,
    end date, place, note. Date input reuses `DATE_SCRIPT`/`dd/mm/yyyy` from `doan-sinh-form.tsx`.
    Errors name the field and keep the input. Edit never touches attendance.
  - `POST /hoat-dong/:id/xoa` (managers): a confirm page first (`GET /hoat-dong/:id/xoa`), then delete.
  - `GET /hoat-dong/:id` detail: info, "Tham dự X người (Đoàn sinh A, Huynh trưởng B), khách K", who
    saved and when, attendees by Đoàn (Huynh trưởng own section) with per-Đoàn counts, buttons
    "Điểm danh"/"Sửa điểm danh" and "Sửa", "Xóa" (managers).
  - `GET|POST /hoat-dong/:id/diem-danh`: one column of rows, each a `<label>` ≥ 44px wrapping a
    native checkbox `p_<memberId>` and the name; grouped by Đoàn then Đội/Chúng/Đàn then "Chưa xếp",
    Huynh trưởng last; number field "Khách, người ngoài đơn vị" (`inputmode="numeric"`, default 0);
    live "Tham dự X" line; sticky "Lưu". A native checkbox works without script; the **script**
    (inline, like `roll-call.tsx`) only adds: live counts, search box (filter by name, accent-
    insensitive), Đoàn filter, Đoàn and Đội/Chúng/Đàn parent checkboxes (partial state; PO 12/12/2026), and save with `fetch` so a network or server
    error shows "Không lưu được" with the choices kept (409/400 replace the document, 303 follows).
    Counts include rows hidden by a filter.
- **Who is listed (`activityPeople`, pure, unit-tested).** Active Đoàn sinh and active Huynh trưởng of
  the unit, plus anyone already in the saved record (any status). A person's displayed Đoàn is the
  stored snapshot if in the record, else their current Đoàn. Sorted by Đoàn name, then
  Đội/Chúng/Đàn then "Chưa xếp" (reusing the order helper of `roll-call-people.ts`); nobody checked
  on a first record. On POST, every posted id must be an active member of the unit or already in the
  record, else 400; the snapshot of an existing attendee is kept, a new one takes the current Đoàn.
- **Save and two phones (ADR 0022).** Hidden `base` = loaded `attendance_saved_at` as epoch
  microseconds (empty if never recorded). In one transaction: `select … from activity where id = $1
  for update`, compare, delete attendees, multi-row insert, update guests, `attendance_saved_by`,
  `attendance_saved_at = now()`. Mismatch → page re-rendered with the user's choices and "Đã có người
  lưu hoạt động này. Mở lại để xem bản mới." (409). Saving zero attendees is allowed.
- **Profile.** `/doan-sinh/:id` (`doan-sinh.tsx`) and the Huynh trưởng record page
  (`leader-record.tsx`, visible only to managers and the person, spec 002) get a section "Hoạt động
  đã tham dự": the 10 latest by `starts_on` (name, kind, date, link), counts per kind, "Xem thêm"
  (`?hoat-dong=N`), "Chưa tham dự hoạt động nào". A shared `profileActivities(tx, memberId, limit)` query
  returns both.
- **Cascades.** Member delete: `activity_attendee` cascades (counts recompute because they are
  counted). Đoàn delete: `set null (troop_id)`, attendee stays under "Chưa xếp Đoàn". Transfer
  changes `member.troop_id` only: stored snapshots stay. Unit delete cascades; waiting units are
  already closed by `unitGuard` (spec 005). Nothing to add in `delete-unit.tsx` beyond tests, but
  check its row-count report if it lists tables.
- **Export (spec 006).** `export.tsx` adds sheets "Hoạt động" (name, kind label, start, end, place,
  guests, note) and "Tham dự hoạt động" (activity, start date, Mã, name, role, Đoàn) with
  `writeWorkbook` (ADR 0016); spec 006 gets a dated Sửa đổi line in the PR that adds them.
- **Home.** `NavRow` "Hoạt động" next to "Sĩ số", "Điểm danh" in `unit.tsx` (every Huynh trưởng).
- **Docs.** Glossary ("Hoạt động", "Điểm danh hoạt động") and the actors row for Huynh trưởng khác are
  updated in this planning PR; the manager-only delete needs no actors change (managers are
  already the "người quản lý").
- **Screens first:** T1 and T2 start with a mock-up for the PO (`/uiux`), as in plan 007.

## Data
One migration (ADR 0022, Accepted). Both tables: `unit_id` `on delete cascade`, row-level
security policy `unit_isolation`, grants to the app role, integer identity ids (as migrations
0026 and 0027).
- `activity (id, unit_id, name text not null, kind text not null, starts_on date not null, ends_on
  date, place text, note text, guests int not null default 0, created_by, created_at,
  attendance_saved_by, attendance_saved_at)`. Checks: `kind in ('camp','ceremony','retreat','other')`,
  `ends_on is null or ends_on >= starts_on`, `guests >= 0`. Index `(unit_id, starts_on desc)`.
  Not personal data, except that `note` is free text: the form says not to write personal details
  (spec 012).
- `activity_attendee (id, unit_id, activity_id, member_id, troop_id)`: `unique (activity_id,
  member_id)`; foreign keys as in the ADR; index `(unit_id, member_id)`. **Personal data**
  (constitution VI): which children attended; no reason, no free text; kept until the person,
  activity or unit is deleted.
- `src/db/schema.ts` gains both tables; `ACTIVITY_KINDS` constant with labels Trại, Lễ, Khóa tu,
  Khác.

## Screens / routes
- `GET /don-vi/<unit>/hoat-dong?loai=&nam=&trang=` — list.
- `GET|POST /don-vi/<unit>/hoat-dong/them` — create.
- `GET /don-vi/<unit>/hoat-dong/<id>` — detail.
- `GET|POST /don-vi/<unit>/hoat-dong/<id>/sua` — edit.
- `GET|POST /don-vi/<unit>/hoat-dong/<id>/xoa` — confirm and delete (managers).
- `GET|POST /don-vi/<unit>/hoat-dong/<id>/diem-danh` — attendance.
- `/doan-sinh/<id>` and the Huynh trưởng record page: section "Hoạt động đã tham dự".
- Unit home: "Hoạt động".

## Testing
Unit tests for `activity-rules.ts` (validation, `activityPeople`, counts); integration tests
`test/activity.test.ts` (Hono app against PostgreSQL 16 as the existing tests) and cases added to
`test/isolation.test.ts`, `test/unit-delete-wait.test.ts`, `test/export.test.ts`; e2e Playwright at
360 and 1280 (`e2e/activity.spec.ts`, `e2e/layout.spec.ts`).

| AC (spec 012) | Test | Task |
|---|---|---|
| "Hoạt động" on home | Integration `home.test.ts` | T1 |
| Create with name, kind, start; optional fields blank | Integration | T1 |
| Missing name/kind/start, end before start, bad date: not saved, field named, input kept | Unit `validateActivity` + integration | T1 |
| Two activities same day / on the weekly meeting day | Integration | T1 |
| Edit changes info, keeps attendance | Integration | T1 |
| Manager deletes with confirm, attendance gone; other Huynh trưởng refused (direct POST) | Integration | T1 |
| List newest first, row fields, filters kind and year, 20 per page, "Xem thêm", empty state | Integration | T1 |
| Attendance first open: everyone active, grouped, none checked, inactive absent | Unit `activityPeople` + integration | T2 |
| Tap toggles, row ≥ 44px, live count | e2e (box size, counts) | T4 |
| "Chọn cả Đoàn" checks the Đoàn, keeps others | e2e | T4 |
| Search and Đoàn filter; count includes hidden | e2e | T4 |
| Save with nobody ticked | Integration | T2 |
| Guests integer ≥ 0, error names field | Integration | T2 |
| Saved: count line, who/when | Integration | T2 |
| Reopen: replace, one record per activity | Integration + unique key | T2 |
| Reopen keeps inactive attendee with old mark, cannot add an inactive person | Integration | T2 |
| Second save after first: not overwritten, told, choices kept | Integration with stale `base` and two first saves | T2 |
| Network or server error keeps choices, retry message | e2e with route abort | T4 |
| Posted person outside unit or inactive and not in record: refused | Integration | T2 |
| 150-person unit: one scrolling page, no hang | e2e (fixture with 150 members) + integration (save time) | T4 |
| Detail page: info, attendees by Đoàn, per-Đoàn counts | Integration | T2 |
| Profile section: 10 latest, counts per kind, "Xem thêm", empty text, other activities absent | Integration (Đoàn sinh and Huynh trưởng pages) | T3 |
| Unit A user refused on unit B (path, ids, also member of both) | Integration + `isolation.test.ts` for new tables | T1, T2 |
| Delete Đoàn sinh or Huynh trưởng drops marks; counts recomputed | Integration | T3 |
| Transfer keeps old record's Đoàn | Integration | T3 |
| Delete Đoàn keeps activity and attendees as "Chưa xếp Đoàn" | Integration | T3 |
| Unit deleted: all gone; waiting: no writes | Integration (`unit-delete-wait.test.ts` cases for new routes) | T3 |
| Export has sheets "Hoạt động" and "Tham dự hoạt động" | Integration `export.test.ts` | T3 |
| Vietnamese UI, no "nhóm", 360–1920 without horizontal scroll, targets ≥ 44px | e2e `layout.spec.ts` on every new page | T4 |

## Decisions
- ADR 0022 (`docs/decisions/0022-activity-data-model.md`), Accepted by the PO 12/12/2026.
  Two tables, one attendance record per activity, Đoàn kept at time of saving, save under a row lock.
- Reused: ADR 0006/0007 (isolation), 0015 (integer ids), 0016 (xlsx writer). No new dependency.

## Risks
- Time zone: dates are plain `date`; the form's default start date is `todayVN()`; tests run with
  `TZ=UTC`. Future-dated activities are allowed (to record plans); spec 012 does not forbid them.
- CPU (10 ms free plan): a 150-person save is one delete and one multi-row insert plus one update;
  the profile query is indexed by `(unit_id, member_id)`; the list is one query with `limit`.
- Personal data: no names or marks in logs (`errorLogLine` logs codes only); fixtures use fake names.
  `note` is free text on the activity: the form warns against personal details.
- Name clash: ADR 0021 is taken by spec 011's PR (#92); this ADR is 0022. If #92 changes its number,
  renumber only the file name and links here.
- Huynh trưởng record page is visible only to managers and the person (spec 002), so the profile
  section there is too; opening it to all Huynh trưởng is a spec 002 decision, not made here.
