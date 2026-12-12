# 0023. Lunar calendar: compute in code with the astronomical method, UTC+7

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner

## Context
Spec 014 needs solar ↔ lunar conversion for the **Vietnamese** lunar calendar for years 1900–2100
(PO, 12/12/2026), plus the Phật lịch year. The Vietnamese calendar is the Chinese-style calendar
computed for **UTC+7**: a lunar month starts on the day (UTC+7) containing the new moon, month 11
contains the winter solstice, a leap month is the first month with no major solar term. Computed for
UTC+8 (China), a new moon or a solar term that falls between 0:00 and 1:00 Vietnam time lands on a
different day, so a few months, and in some years a whole Tết, differ. A calendar built for UTC+8
gives wrong dates for the Vietnamese unit.

Constraints: Cloudflare Workers (no filesystem, small bundle); no new dependency if avoidable
(`docs/constitution.md` VIII); results must be exact for every date in range, because a holiday on
the wrong day is worse than no calendar; no personal data involved.

## Options
1. **Astronomical algorithm in our own code** (Hồ Ngọc Đức's method: Julian day, new moon by
   Meeus-style series, sun longitude, timezone parameter 7). Pros: no data to maintain, any range, UTC+7
   is one parameter; about 150 lines, pure functions, easy to unit-test. Cons: borderline cases
   (new moon within minutes of 0:00 UTC+7) depend on the precision of the series; must be checked
   against published tables.
2. **Pre-computed table (1900–2100) generated once and committed**: for each lunar year, the 12 or
   13 month start days and the leap month. Pros: no float math at runtime, trivially correct if the
   source is correct. Cons: about 200 rows of data we cannot verify by eye; a wrong row is a silent
   wrong holiday; the range is fixed; the source still needs an algorithm or a trusted publication.
3. **npm library** (lunar calendar packages). Pros: no code to write. Cons: most are Chinese-calendar
   (UTC+8) or unmaintained; a dependency for 150 lines; bundle size on Workers.
4. **Call an external service/API.** Cons: network dependency and a third party for a calendar,
   violates "simple and boring"; rejected.

## Decision
PO, 12/12/2026: any method is fine as long as it is correct against the world standard. Option 1, with a safety net from option 2: the **test suite carries a table of known Vietnamese dates**
(Tết day for every year 1900–2100, the leap-month years, and the years where the Vietnamese and
Chinese calendars differ) taken from published Vietnamese calendars, and the algorithm must match every
row. If a row fails, the algorithm is fixed or the exception is added as a documented override in
`src/lunar.ts`; the table never goes to runtime. Details:
- `src/lunar.ts`, pure, timezone fixed at UTC+7, dates as `{y, m, d}` integers (no `Date`, so no
  runtime-timezone bug).
- **Phật lịch year** = solar year + 544 from the day of Phật đản (15th of lunar month 4) onward and
  solar year + 543 before it (world standard: WFB 1950, GHPGVN; PO, 12/12/2026, spec 014 Câu hỏi mở 6). Lives next to the conversion.
- Out of range (before 1900 or after 2100) is an error, never a guess.

## Consequences
Easier: no data files, no dependency, UTC+7 is explicit, range can be extended by changing a constant
and the test table. Harder: someone must source and keep the published reference table; borderline new
moons are the risk and the test table is the only guard, so T1 builds it before any screen.
