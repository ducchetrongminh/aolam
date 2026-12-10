# Plan 007: Weekly attendance (Sĩ số và điểm danh hằng tuần)

Spec: `./spec.md`

## Approach
Two parts built in order (PO): part 1 (meeting day, sĩ số gia đình), then part 2 (điểm danh
Đoàn). Both are server-rendered Hono pages under `/don-vi/<unit>/…`, behind `unitGuard`, reading
and writing through `c.var.unit.tx` (row-level security, ADR 0006, 0007). No new dependency.

- **Week rules (`src/week.ts`, pure).** From `todayVN()` (`member-rules.ts`, already Asia/Ho_Chi_Minh):
  `weekStart(date)` (Monday), `defaultWeek(today, weekday)` (week of the last meeting weekday on or
  before today), `defaultMeetingOn(weekStart, weekday, today)` (that weekday, or today if it is
  later in the current week), `checkMeetingOn(on, weekStart, today)` (in the week, not after
  today), `weekLabel` ("Thứ Bảy 05/12/2026"). Weeks in URLs as `?tuan=YYYY-MM-DD` (the Monday);
  a bad or future value falls back to the default week.
- **Meeting day.** `unit.meeting_weekday` (ADR 0017), a select "Ngày sinh hoạt hằng tuần" on
  the existing settings form `/thong-tin` (`unit-info.tsx`, managers only).
- **Sĩ số gia đình (`src/headcount.tsx`).** `GET /si-so?tuan=` is the week: one form with a row
  per Đoàn (Sĩ số, Đoàn sinh hiện diện, Đoàn sinh mới, Huynh trưởng hiện diện;
  `inputmode="numeric"`), one Ban Thường vụ row (Sĩ số prefilled with the
  count of distinct active Huynh trưởng holding a `THUONG_VU` position, and hiện diện), the meeting date, totals, "ai lưu lần cuối".
  Every active Huynh trưởng may save (no role check beyond `unitGuard`). Prefill for an unsaved
  Đoàn row: Sĩ số = active Đoàn sinh of the Đoàn now (`activeCounts`, `member-queries.ts`); the
  two "hiện diện" from that week's roll call if any (part 2; "Có mặt" Đoàn sinh, "Có mặt"
  Huynh trưởng). A Đoàn row is "Chưa ghi" when both hiện diện fields are empty; other empty
  numbers in a filled row are 0. Validation: integers ≥ 0, Đoàn sinh mới ≤ Đoàn sinh hiện diện;
  errors keep the input. `POST /si-so` replaces the week (rows of filled Đoàn only).
  `GET /si-so/lich-su?trang=` lists saved weeks, 12 per page, newest first.
- **Điểm danh Đoàn (`src/roll-call.tsx`).** `GET /diem-danh?tuan=` lists Đoàn with "Đoàn sinh có
  mặt X/Y, Huynh trưởng có mặt A/B" or "Chưa điểm danh". `GET /diem-danh/doan/:id?tuan=` shows
  the record: editable (radio groups, three labelled options ≥ 44×44px) for
  `canEditMember(roles, troopId)` (manager — Thường vụ, Quản trị viên — or in charge of the Đoàn,
  `member-access.ts`), read-only otherwise. `POST` the same path saves.
  - **Who is listed (`rollCallPeople`, pure, unit-tested):** Đoàn sinh active in the Đoàn with
    `joined_on` empty or ≤ meeting date, not marked in another Đoàn that week, sorted by
    Đội/Chúng/Đàn then "Chưa xếp" (reuse the list order of `doan-sinh.tsx`); Huynh trưởng active
    and in charge (position Đoàn trưởng/phó or `troop_assignment`), not marked elsewhere that
    week. Thường vụ not in charge are not listed (PO). Hidden counts with reasons. On reopen:
    saved people with their marks first, then "Chưa có trong tuần này" (eligible now, not in the
    record; optional).
  - **Save:** every listed person outside "Chưa có trong tuần này" needs a mark; every posted id
    must be eligible or already in the record (else 400); replace marks in one transaction.
  - **Script** (inline, like `DATE_SCRIPT`): live "có mặt X/Y" and "còn N người chưa đánh dấu",
    "Tất cả có mặt" (unmarked only). The page works without it (counts after save).
  - `GET /diem-danh/doan/:id/lich-su?trang=`: 12 weeks per page. Profile (`/doan-sinh/:id`):
    section "Điểm danh" with the last 12 marks and the three counts.
- **One record per week, two phones (both parts, ADR 0017):** never two versions of a week. If
  two people have the same week open, the first "Lưu" wins; the second is refused, not merged:
  hidden `base` = loaded `saved_at` (empty if new); mismatch or unique violation → page
  re-rendered with the user's input and "Đã có người lưu tuần này. Mở lại để xem bản mới."
  (status 409).
- **Waiting units (spec 005):** nothing to add: `unitGuard` already closes every page but delete
  and export.
- **Export (spec 006):** `export.tsx` adds sheets "Sĩ số" (part 1) and "Điểm danh" (part 2) with
  `writeWorkbook` (ADR 0016); spec 006 gets a dated Sửa đổi line in the PR that adds each.
- **Home:** "Sĩ số" (part 1) and "Điểm danh" (part 2) rows in the unit home `NavRow` list, for
  every Huynh trưởng.
- **Screens first:** each screen task starts with a mock-up for the PO (`/uiux` skill), as in
  plan 006 T4.

## Data
One migration per part (ADR 0017, Accepted). All tables: `unit_id` with `on delete cascade`,
row-level security policy `unit_isolation`, grants to the app role, integer identity ids.
- Part 1: `unit.meeting_weekday smallint not null default 7 check (1..7)`.
  `headcount (id, unit_id, week_start date, troop_id, meeting_on date, enrolled,
  doan_sinh_present, new_present, huynh_truong_present, saved_by, saved_at)`: one row per Đoàn per
  week; the row with `troop_id` null is Ban Thường vụ (`enrolled` and `huynh_truong_present`).
  `unique nulls not distinct (unit_id, week_start, troop_id)`; numbers `int ≥ 0`,
  `new_present ≤ doan_sinh_present`; `week_start` a Monday, `meeting_on` in its week;
  `(unit_id, troop_id)` → troop cascade. Not personal.
- Part 2: `roll_call (id, unit_id, week_start, troop_id, meeting_on, member_id, status in
  ('present','excused','unexcused'), saved_by, saved_at)`: one row per person per week; a Đoàn's
  roll call is its rows of the week, counts are counted. `unique (unit_id, week_start,
  member_id)` (one Đoàn per person per week); `(unit_id, troop_id)` → troop cascade, `(unit_id,
  member_id)` → member cascade; index `(unit_id, member_id)` for the profile. **Personal data**
  (constitution VI): children's attendance; no reason for absence; kept until the person, Đoàn
  or unit is deleted (PO).
- One record per week (PO): saving again replaces the rows; `meeting_on`, `saved_by`,
  `saved_at` are written equal on every row of a save.
- `saved_by` → member `on delete set null (saved_by)`; the screen says "Huynh trưởng đã bị xóa"
  then.

## Screens / routes
- `/thong-tin`: field "Ngày sinh hoạt hằng tuần" (managers).
- `GET|POST /don-vi/<unit>/si-so?tuan=` — sĩ số gia đình of a week (every Huynh trưởng).
- `GET /don-vi/<unit>/si-so/lich-su?trang=` — history.
- `GET /don-vi/<unit>/diem-danh?tuan=` — Đoàn of the week.
- `GET|POST /don-vi/<unit>/diem-danh/doan/<id>?tuan=` — one Đoàn's roll call.
- `GET /don-vi/<unit>/diem-danh/doan/<id>/lich-su?trang=` — Đoàn history.
- `/doan-sinh/<id>`: section "Điểm danh".
- Unit home: "Sĩ số", "Điểm danh".

## Testing
Unit tests for `week.ts` and `rollCallPeople`; integration tests (`test/headcount.test.ts`,
`test/roll-call.test.ts`, Hono app against PostgreSQL 16 as the existing tests); e2e with
Playwright at 360 and 1280 (`e2e/layout.spec.ts` plus `e2e/attendance.spec.ts`).

| AC | Test | Task |
|---|---|---|
| Managers set meeting day, default Chủ nhật; others refused, also by direct POST | Integration | T1 |
| Default week for Chủ nhật and Thứ Bảy units, by weekday; title shows meeting date | Unit `week.test.ts` (every weekday × both settings); integration on title | T1, T2 |
| 23:30 Chủ nhật VN is Chủ nhật on a UTC server | Unit with fixed `Date`, `TZ=UTC` | T1 |
| Prev/next week; no next on current week | Integration | T2 |
| Meeting date in week saves; outside week or after today refused with reason | Unit `checkMeetingOn`; integration both parts | T1, T2, T4 |
| Changing the unit's day keeps saved weeks' dates | Integration | T2 |
| "Sĩ số" on home; rows per Đoàn, Sĩ số prefilled with active count, Ban Thường vụ row prefilled with distinct Thường vụ; saved numbers kept | Integration | T2 |
| Prefill hiện diện from roll call; empty if none | Integration | T5 |
| Integers ≥ 0, new ≤ present, error names the field, input kept | Integration | T2 |
| Totals = Σ ĐS + Σ HT + BTV, plus Σ sĩ số and Σ mới; empty Đoàn "Chưa ghi", not added | Integration | T2 |
| Saved week shows numbers, who/when; save replaces; one per week | Integration + unique key | T2 |
| History newest first, 12 per page, "xem thêm"; empty state | Integration | T3 |
| No Đoàn: message and link to create Đoàn; Ban Thường vụ still saves | Integration | T2 |
| Đoàn without roll call: headcount works, no warning | Integration | T2 |
| "Điểm danh" on home; overview per Đoàn with counts or "Chưa điểm danh" | Integration | T4 |
| Eligible Đoàn sinh sorted by group, Huynh trưởng in charge; Thường vụ not in charge absent | Unit `rollCallPeople`; integration | T4 |
| Hidden count and reason (joined later, marked in another Đoàn) | Unit; integration | T4 |
| Changing meeting date recomputes the list | Integration (GET with `ngay=`) and script e2e | T4, T7 |
| Three options, ≥ 44×44px; live counts | e2e (box size, counts) | T5, T7 |
| "Tất cả có mặt" marks unmarked only | e2e | T5, T7 |
| Save with unmarked refused, count shown, marks kept | Integration | T4 |
| Save returns to overview with counts | Integration | T4 |
| No eligible person: says so, no save button | Integration | T4 |
| Network or server error keeps marks, retry message | e2e with route abort (form stays, script-held state) | T7 |
| Reopen shows marks, who/when; replace; never two per week | Integration + unique key | T4 |
| Reopen keeps moved/inactive people; "Chưa có trong tuần này" optional | Integration | T5 |
| Second save after first: not overwritten, told, input kept (both parts) | Integration with stale `base` and with two first saves | T2, T4 |
| Edit any old week | Integration | T4 |
| Đoàn history, 12 per page; empty state | Integration | T6 |
| Profile: last 12 marks and three counts; "Chưa có điểm danh" | Integration | T6 |
| Not manager, not in charge: refused (direct POST), read-only screen with per-person marks | Integration | T4 |
| Every Huynh trưởng incl. Tập sự saves headcount | Integration | T2 |
| Unit A user refused on unit B pages and ids, also when member of both | Integration + `test/isolation.test.ts` for new tables | T2, T4 |
| Posted person not in Đoàn / not eligible / not in old record refused | Integration | T4 |
| Deleting Đoàn sinh or Huynh trưởng drops their marks; headcount unchanged | Integration | T6 |
| Deleting Đoàn drops its headcount rows and roll calls; totals recomputed; rename shows new name | Integration | T3, T6 |
| Transfer keeps old record; next week in new Đoàn | Integration | T6 |
| Unit deleted: all gone; waiting: no saves | Integration (`unit-delete-wait.test.ts` cases for new routes) | T3, T6 |
| Export has "Sĩ số" and "Điểm danh" sheets | Integration `export.test.ts` | T3, T6 |
| Vietnamese UI, no "nhóm", 360–1920 without horizontal scroll, targets ≥ 44px | e2e `layout.spec.ts` on every new page | T3, T7 |
| 40 people on one phone page; 8 Đoàn headcount on one page, numeric keyboard | e2e (fixture with 40 Đoàn sinh, 8 Đoàn; `inputmode`) | T3, T7 |

## Decisions
- ADR 0017 (`docs/decisions/0017-attendance-data-model.md`), **Accepted** (PO, 10/12/2026): two tables (`headcount`, `roll_call`), keys, week
  key, `saved_by`, one record per week. 
- Reused: ADR 0006/0007 (isolation), 0015 (integer ids), 0016 (xlsx writer). No new dependency.

## Risks
- Time zone: every "today" goes through `todayVN()`; tests run with `TZ=UTC` and a fixed clock.
- A week edited long after: eligibility uses today's Đoàn and status (spec, PO accepted); the
  hidden-count line explains missing names.
- CPU (10 ms free plan): a 40-person save is one delete and one multi-row insert; the profile
  query is indexed by `(unit_id, member_id)`. 
- Personal data: no marks in logs (`errorLogLine` already logs only codes); test fixtures use
  fake names.
- The headcount page is open to every Huynh trưởng (PO): a mistaken save is visible by "ai lưu
  lần cuối", not prevented.
