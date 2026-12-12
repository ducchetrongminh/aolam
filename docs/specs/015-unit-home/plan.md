# Plan 015: Unit home (Trang chủ đơn vị)

Spec: `./spec.md`

Planned while the spec is **Draft** at the PO's request (12/12/2026: "plan luôn trên nhánh này"; all
open questions answered). `/build` starts only after the spec PR is merged (Approved) and ADRs 0027,
0028 are Accepted.

## Approach
Server-rendered Hono pages behind `unitGuard`, reading through `c.var.unit.tx` (row-level security,
ADR 0006, 0007). No new dependency. The static mock the PO approved (hero, four tiles, chart,
"Sắp tới", tile grid, Quản lý đơn vị, Thông tin đơn vị field) is attached to the first PR; each task
that draws a screen follows it.

- **`src/unit-home-rules.ts`** (pure, unit-tested): `DEFAULT_INTRO`, `INTRO_MAX = 120`,
  `cleanIntro(raw)` (trim, collapse whitespace, count characters not bytes), `introOf(stored)`
  (`null` → default, `''` → none; ADR 0027), `windowWeeks(today, weekday)` (13 week starts ending at
  the current week, from `week.ts`), `buildSeries(rows, weeks, leaders)` → per week
  `{ week, enrolled, present, rate | null }`, `latestWeek(series)`, `averageRate(series)`,
  `newInWindow(rows)`, `dayMonth("2026-12-07")` → "7/12".
- **`src/unit-home.ts`**: `loadHome(tx, today)`, one function, five reads, all inside the open unit:
  1. active Đoàn sinh and active Huynh trưởng counts (`member`);
  2. `headcount` rows with `week_start >= start of window`: per week
     `sum(enrolled) where troop_id is not null`, `sum(returning_present + new_present +
     huynh_truong_present)` over all rows (Ban Thường vụ row adds its Huynh trưởng present), and
     `sum(new_present)`. A week is "recorded" if it has any row; a Đoàn without a row adds nothing
     (spec 007 "Chưa ghi");
  3. activities: `count(*) where extract(year from starts_on) = <year in VN>`;
  4. up to 2 upcoming: `coalesce(ends_on, starts_on) >= today order by starts_on, id limit 2` (a
     camp still running today is shown; a finished one is not);
  5. `pendingCount(tx)` and `managerCount(tx)` reused from `requests.tsx`, `leaders.tsx`
     (managers only).
- **Sĩ số / hiện diện (spec "Cách tính").** Week enrolled = Σ Đoàn `enrolled` + active Huynh trưởng
  count now (the same number for every week, ADR-free simplification the PO accepted); week present
  = spec 007's "hiện diện toàn gia đình"; rate = present / enrolled, weeks with enrolled 0 skipped.
  Tile 1 = active Đoàn sinh + active Huynh trưởng from the list. Tile 3 = mean of weekly rates,
  rounded. Rate is not capped; if present exceeds enrolled the page shows what the data says.
- **`src/line-chart.tsx`** (pure, ADR 0028): two series, 13 slots, gaps as `null`; SVG for the lines
  only (`preserveAspectRatio="none"`, `vector-effect: non-scaling-stroke`), HTML for axis numbers
  (0/50/100 style ticks chosen from the data), week labels (month names at month changes), end-point
  marker (circle for Sĩ số, diamond for Hiện diện) and its number to the right, legend, and a
  visually hidden `<table>` of the 13 weeks. `role="img"` with `aria-label` naming the latest numbers.
- **Home page** replaces `home` in `src/unit.tsx` (moved to `src/unit-home.tsx` with the loader):
  hero (name as `h1`, intro from `introOf`, lotus watermark as CSS background of a decorative
  element, `aria-hidden`), manager warning (existing `alone` check, restyled as a section message
  with the word "Cảnh báo"), four tiles, chart card, "Sắp tới" card, "Việc hằng tuần" grid, "Quản lý
  đơn vị" row with a count badge for managers. Empty states per spec. Links are `<a>`; navigation
  to another page is a link style, not a button (`button.md`).
- **Watermark asset.** `public/img/hoa-sen-chim.png`: the PO's emblem, white shapes on transparent,
  512 px, made from the 1280 px image the PO sent. The PO supplies an SVG later; swapping the file
  changes nothing else. A CSS background has no layout shift and loads nothing from outside.
  `src/styles.css` header comment says "the emblem itself is not used"; this plan updates that line
  (PO decision 12/12/2026, spec question 2). The "không chính thức" line stays (spec 004, constitution IV).
- **Quản lý đơn vị** `GET /don-vi/:unit/quan-ly` (new `src/manage.tsx`): every Huynh trưởng may open
  it; groups and rows by role, using `roles.isManager` as the other pages do; the footnote for
  non-managers. Links point at the existing routes; the existing role checks on those routes stay
  the real gate (hiding a row is not security). The count badge uses `pendingCount`.
- **Giới thiệu đơn vị** in `src/unit-info.tsx` (already behind `managersOnly`, so Huynh trưởng who are
  not managers are refused for GET and POST): new `<textarea name="intro" maxlength="120">`
  with a character counter (small inline script, form still works without it), label "Giới thiệu đơn
  vị", helper "Hiện ở đầu trang chủ đơn vị."; prefilled with `introOf(row.intro)`; POST validates
  `cleanIntro` ≤ 120 characters, saves `''` when empty, otherwise the text (ADR 0027). The page
  renders it as text (JSX escapes); no HTML.
- **Moved links break old tests and the guide.** Rows leaving the home: "Đoàn", "Nhập Đoàn sinh từ
  file", "Mời Huynh trưởng", "Thông tin đơn vị", "Rời đơn vị", "Yêu cầu tham gia". Tests that read
  the home for them (`test/join.test.ts`, `test/import-routes.test.ts`, `test/requests.test.ts`,
  `e2e/{import,join,leaders,troops,export}.spec.ts`) are changed to open "Quản lý đơn vị" first
  (helper `openManage(page)` in `e2e/layout.ts`). `src/guide-content.ts` steps that say "vào đơn vị,
  bấm Mời Huynh trưởng" now say "bấm Quản lý đơn vị, rồi Mời Huynh trưởng"; `test/guide*.test.ts` and
  the guide screenshots (`public/img/huong-dan/*`) are checked and retaken only if they show the home.
- **Export (spec 006).** The "Đơn vị" sheet gets one row "Giới thiệu đơn vị" with the displayed value
  (empty cell when `''`), and the spec 006 "Sửa đổi" line is added in the same PR (small, keeps
  "export everything of the unit" true). Flagged for the PO in the PR; drop the task if refused.
- **No new route for stats**, no JSON endpoint, no client script besides the character counter.

## Data
- `unit.intro text null` + `check (char_length(intro) <= 120)` + `GRANT UPDATE ("intro") ON "unit"
  TO aolam_app` (migration `0035_unit_intro.sql`, ADR 0027). Not personal data.
- No other table or column. Home figures are counted from `member`, `headcount`, `activity` at
  request time (counts only, no names reach the page: constitution VI). Nothing is stored or cached.
- Row-level security already isolates every table read (ADR 0006); the loader adds no query outside
  `c.var.unit.tx`.

## Screens / routes
- `GET /don-vi/:unit` and `/don-vi/:unit/` (new home; same paths).
- `GET /don-vi/:unit/quan-ly` (new).
- `GET|POST /don-vi/:unit/thong-tin` (one more field).
- No change to any other path or permission.

## Testing
Test names: `test/unit-home-rules.test.ts` (pure), `test/line-chart.test.ts` (pure),
`test/unit-home.test.ts` (integration through the app, like `test/headcount.test.ts`),
`e2e/unit-home.spec.ts` (browser). Existing files listed above are updated, not duplicated.

| Acceptance criterion (spec group: short name) | Verified by |
|---|---|
| Hero: tên, giới thiệu, huy hiệu; no chùa, no "Gia Đình Phật Tử" | `unit-home.test.ts` (h1 is the unit name; html has intro; has no `templeName`, no "Gia Đình Phật Tử" in hero; watermark element present, `aria-hidden`) |
| Hero: default intro; field prefilled | `unit-home-rules.test.ts` `introOf(null)`; `unit-home.test.ts` new unit home and Thông tin đơn vị |
| Hero: manager edit shows at once; HTML escaped | `unit-home.test.ts` post `<b>x</b>`, home shows `&lt;b&gt;` |
| Hero: cleared → no line, never default again | `unit-home.test.ts` post empty, home has no intro element, second load still none; DB value `''` |
| Hero: over 120 characters refused, input kept | `unit-home-rules.test.ts` (121 chars, 120 Vietnamese characters of multi-byte text ok); `unit-home.test.ts` 400 with the text still in the field |
| Hero: non-manager refused, also direct POST | `unit-home.test.ts` 403/redirect like `headcount.test.ts` T1 |
| Số liệu: four tiles in order | `unit-home.test.ts` reads the four labels in order |
| Tile 1: 86 + 12 = 98, Đã nghỉ not counted | `unit-home.test.ts` seeds members with statuses |
| Tile 1 line: 6 mới; 0 → no line | `unit-home-rules.test.ts` `newInWindow`; `unit-home.test.ts` |
| Tile 2: 74, "Hiện diện 7/12"; no percent | `unit-home.test.ts`; `buildSeries` / `dayMonth` unit tests |
| Tile 3: mean of rates, rounded; skip weeks with 0 sĩ số | `unit-home-rules.test.ts` `averageRate` (several weeks, rounding, a zero week) |
| Worked example 86 + 12, 74 → 98 / 74 / 76% | `unit-home-rules.test.ts` `buildSeries` |
| Leaders change moves every week's sĩ số | `unit-home.test.ts` add then retire a Huynh trưởng, chart table changes |
| Tile 4: 5 this year, 3 other years | `unit-home.test.ts` seeds activities across years (VN year at 31/12 and 1/1 edge) |
| No Đoàn count, no percent in tile 2 | `unit-home.test.ts` |
| Chart: 13 weeks, gaps, solid lines, markers, labels beside, aria-label | `line-chart.test.ts` (13 slots, `null` gap breaks nothing, two marker shapes, numbers next to points, label text); contrast of the two colours ≥ 3:1 computed in `line-chart.test.ts` from the theme values |
| Chart empty state with "Ghi sĩ số tuần này"; tiles 2, 3 "—" | `unit-home.test.ts` new unit |
| Sắp tới: max 2, nearest first, none → empty state, past hidden, running camp shown | `unit-home.test.ts` |
| No personal data on the page | `unit-home.test.ts` seeds Đoàn sinh with distinctive names, asserts none appear in the html |
| Isolation between two units | `unit-home.test.ts` units A and B with different data (pattern of `isolation.test.ts`) |
| Lối vào: six tiles to existing pages, "Quản lý đơn vị" row | `unit-home.test.ts` hrefs; `e2e/unit-home.spec.ts` clicks each |
| Not on home: Rời đơn vị, Đoàn, Nhập, Mời, Thông tin | `unit-home.test.ts` absent from home html |
| Badge on Quản lý and Yêu cầu tham gia for managers only | `unit-home.test.ts` with a pending request (existing `requests.test.ts` updated) |
| Quản lý: groups and targets for a manager | `unit-home.test.ts`; e2e |
| Quản lý for non-manager: only Đoàn and Rời đơn vị, footnote; direct URL still refused | `unit-home.test.ts` (existing refusals are re-asserted) |
| Unit waiting for delete: spec 005 behaviour unchanged | `delete-unit.test.ts` stays green; one new case for `/quan-ly` |
| Hiển thị: 360, 320, 1280, no horizontal scroll, labels not cut, ≥ 16 px text, ≥ 44 px targets | `e2e/unit-home.spec.ts` with `checkPhoneLayout` plus a computed-style font-size check over text nodes |
| No outside requests, no new cookie; watermark is a local file | `e2e/unit-home.spec.ts` request log (all same origin), cookie names before and after |
| Mọi chữ tiếng Việt; no "nhóm" for Đội/Chúng/Đàn | `test/repo-rules.test.ts` existing rules run on the new files |
| Export row | `export.test.ts` |

The four checks (`typecheck`, `lint`, `npm test`, `npm run e2e -- --trace off`) run in every PR.

## Decisions
- [ADR 0027](../../decisions/0027-unit-intro-column.md): `unit.intro`, `null` = default, `''` = none.
- [ADR 0028](../../decisions/0028-server-rendered-line-chart.md): server-rendered chart, no library.
- Not ADRs: the emblem file (swappable), the second chart colour (theme token), moving links
  (reversible UI).

## Risks
- **Sĩ số of Huynh trưởng is today's number for every week** (spec "Cách tính"). The chart can
  mislead when many leaders joined or left; accepted by the PO, flagged in the spec. A weekly
  Huynh trưởng sĩ số in `headcount` would fix it (spec 007 change; not planned).
- **Rate above 100%** if more Huynh trưởng attend than are listed active (someone not yet added).
  Shown as is; not capped.
- **Moved links** break muscle memory and the guide; mitigated by tests, guide text and the badge
  on "Quản lý đơn vị". Consider a one-time notice only if units complain (not in this plan).
- **Emblem.** Constitution IV (unofficial app). Kept: the "không chính thức" line, no claim of
  endorsement. PO accepted and may remove it later; only the CSS background and the file change.
- **Column grant.** Forgetting `GRANT UPDATE ("intro")` makes saving fail only on real databases;
  `unit-home.test.ts` saves through the app role to catch it.
- **Time zone.** "This year" and "from today" use Vietnam time (`todayVN`), as the other pages.
