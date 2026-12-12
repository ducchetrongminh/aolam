# Tasks 014: Lunar calendar (Lịch âm)

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0023 must be Accepted by the PO before T1.

- [ ] T1 Calculation module: reference table `test/fixtures/lunar-reference.json` (published Vietnamese
  dates, sources named), `src/lunar.ts` (`solarToLunar`, `lunarToSolar`, `sovong`, `lunarAcrossYears`,
  Phật lịch) with unit tests and the 1900–2100 round trip — covers conversion, UTC+7, Sóc Vọng,
  recurring, day-30, leap month, Phật lịch ACs
- [ ] T2 Page (mock first): `/lich-am` with the three blocks, validation and range errors, home row
  "Lịch âm", integration tests — covers Đổi ngày, Sóc Vọng list, recurring, page ACs, no personal data
- [ ] T3 Lunar date elsewhere: `lunarShort` on activity pages (spec 012) and weekly week header
  (spec 007), Sửa đổi lines in those specs, glossary terms — covers "hiện ngày âm" ACs
- [ ] T4 e2e: `/lich-am` and the changed pages at 360px and 1280px (no horizontal scroll, 44px
  targets) — covers Giao diện
