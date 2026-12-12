# Plan 014: Lunar calendar (Lịch âm)

Spec: `./spec.md`

## Approach
A pure module plus one server-rendered page; no database, no new dependency.

- **`src/lunar.ts`** (pure, ADR 0026, **Proposed**): `solarToLunar({y,m,d})` →
  `{d, m, y, leap, phatLich}`; `lunarToSolar({d,m,y,leap})` → solar date or `undefined` when that
  lunar date does not exist; `lunarYear(y)` → month list (start day, length 29/30, leap flag);
  `sovong(year)` → every 1st and 15th lunar day of a solar year with solar date, weekday, `"soc"|"vong"`;
  `lunarAcrossYears({d,m,leap}, from, to)` → solar date per year, day 30 of a 29-day month moves to 29 with a `shifted` flag (for spec #96).
  Range 1900–2100 (`MIN_YEAR`, `MAX_YEAR`), outside → `RangeError`. Timezone UTC+7 fixed, integers
  only. `phatLich` follows the WFB rule (spec 014 Câu hỏi mở 6).
- **Route `src/lunar-page.tsx`**, `GET /don-vi/<unit>/lich-am`, behind `unitGuard` (every Huynh trưởng).
  Pure GET with query strings (no state to save), three blocks on one page:
  1. "Đổi ngày": `?duong=dd/mm/yyyy` → lunar result; `?am=d/m/yyyy&nhuan=1` → solar result. Parse with
     `parseDate` from `member-rules.ts`; errors name the field, input kept.
  2. "Sóc Vọng": `?nam=yyyy` (default current year) → list.
  3. "Ngày âm hằng năm": `?ngay=&thang=&nhuan=&tu=&den=` → per-year solar dates, "không có ngày này".
- **Show lunar date elsewhere:** `lunarShort(solarIso)` helper → `"15/4 âm"` (adds "nhuận", and
  "Sóc"/"Vọng" mark) used in the activity pages (spec 012: list, detail, form hint) and the weekly
  roll-call/headcount week header (spec 007). Where the date shown is a range, show it for the start
  date (and end date if different).
- **Home:** `NavRow` "Lịch âm" in `unit.tsx` next to "Hoạt động".
- Mock-up for the PO first (`/uiux`), phone layout: three stacked cards, big date inputs.
- **Docs:** glossary gets "Lịch âm", "Sóc", "Vọng", "Phật lịch"; spec 012 and 007 get a dated
  Sửa đổi line when the lunar date is added to their pages. The `Meeting` glossary row already names
  Sóc Vọng.

## Data
None. No tables, no migration, no personal data (constitution VI). Pure computation from the date.

## Screens / routes
- `GET /don-vi/<unit>/lich-am[?duong=|am=&nhuan=|nam=|ngay=&thang=&tu=&den=]` — the page.
- Unit home: "Lịch âm".
- Lunar date text on activity pages (spec 012) and weekly attendance (spec 007).

## Testing
Unit tests `test/lunar.test.ts` against a committed reference table
`test/fixtures/lunar-reference.json` (Tết day 1900–2100, leap-month years, Vietnam ≠ China years;
sources named in the file), plus round-trip over every day 1900–2100. Integration `test/lunar-page.test.ts`
(Hono app, as `home.test.ts`). e2e Playwright at 360 and 1280.

| AC (spec 014) | Test | Task |
|---|---|---|
| Page has both converters | Integration | T2 |
| Solar → lunar correct with leap flag and Phật lịch | Unit vs reference table + integration | T1, T2 |
| Lunar → solar correct; leap month only in years that have it | Unit + integration | T1, T2 |
| Nonexistent lunar date: no result, field named, input kept | Unit + integration | T1, T2 |
| Bad format, 31/02, out of range: error with supported range | Integration | T2 |
| Round trip every day 1900–2100 | Unit (loop) | T1 |
| Vietnam ≠ China years follow UTC+7 | Unit (reference rows) | T1 |
| Short lunar date shown on page, spec 012 pages, spec 007 week | Integration (those pages) | T2, T3 |
| Sóc on day 1, Vọng on day 15, nothing else | Unit `sovong` + integration | T1, T2 |
| Phật lịch changes at Phật đản | Unit (day before / day of Phật đản, 2025, 2026) | T1 |
| Sóc Vọng list of a year complete, ordered, leap month included | Unit + integration | T1, T2 |
| Recurring lunar day across years matches table | Unit + integration | T1, T2 |
| Day 30 in a 29-day month moves to 29, marked | Unit + integration | T1, T2 |
| Leap month only in years that have it | Unit | T1 |
| Vietnamese UI, 360–1920px no horizontal scroll, 44px targets | e2e (`e2e/lunar.spec.ts`, `e2e/layout.spec.ts`) | T4 |
| No personal data stored or logged | Review: no tables, no logging in the module | T2 |

## Decisions
- [ADR 0026](../../decisions/0026-lunar-calendar-calculation.md): compute in code, UTC+7,
  reference-table tests. Accepted by the PO.

## Risks
- A new moon within minutes of 0:00 UTC+7 can land on the wrong day. Mitigation: reference table of
  published Vietnamese dates is built first (T1) and must pass for every row.
- Reference source: need a trustworthy published Vietnamese calendar; if two sources disagree on a
  year, ask the PO which one the Hội follows.
- Phật lịch year uses +544 from Phật đản (WFB 1950); the reference table must include Phật đản dates.
