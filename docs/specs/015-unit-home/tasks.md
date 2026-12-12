# Tasks 015: Unit home (Trang chủ đơn vị)

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0027 must be Accepted by the PO
before T1, ADR 0028 before T3. Spec 015 must be merged (Approved) before T1.

- [ ] T1 Giới thiệu đơn vị: migration `0035_unit_intro.sql` (`unit.intro`, check, `GRANT UPDATE
  ("intro")`), `schema.ts`, `src/unit-home-rules.ts` (`DEFAULT_INTRO`, `INTRO_MAX`, `cleanIntro`,
  `introOf`) with unit tests, the field in `src/unit-info.tsx` (textarea, counter, validation,
  save `''` when empty), export row and spec 006 "Sửa đổi" line, tests through the app role —
  covers Hero: default intro, edit, escaped, cleared, 120 limit, non-manager refused, export row
- [ ] T2 Home numbers: `buildSeries`, `latestWeek`, `averageRate`, `newInWindow`, `dayMonth`,
  `windowWeeks` in `src/unit-home-rules.ts` with unit tests; `src/unit-home.ts` `loadHome` (member
  counts, headcount window, activities year and upcoming) with integration tests incl. two-unit
  isolation and no personal names — covers Số liệu (tiles 1–4, worked example, leaders change,
  Sắp tới data), no personal data, isolation
- [ ] T3 Line chart: `src/line-chart.tsx` (SVG lines, HTML labels and markers, legend, hidden
  table, `aria-label`), theme token `--color-chart-2`, unit tests incl. 3:1 contrast and gaps —
  covers Chart ACs
- [ ] T4 Quản lý đơn vị and moved links: `src/manage.tsx` (`GET /don-vi/:unit/quan-ly`, groups by
  role, footnote, badge), home reduced to six tiles plus the "Quản lý đơn vị" row (mock), update the
  tests and e2e that looked on the home (`join`, `import-routes`, `requests` tests; `import`, `join`,
  `leaders`, `troops`, `export` e2e; `openManage` helper), `guide-content.ts` steps — covers Lối vào
  and Quản lý ACs, waiting-for-delete case
- [ ] T5 New home page (mock first): hero with intro and lotus watermark
  (`public/img/hoa-sen-chim.png`, `styles.css` comment), manager warning, four tiles, chart card,
  "Sắp tới", empty states, "Việc hằng tuần" grid and badge on "Quản lý đơn vị" — covers Hero,
  Số liệu display, empty states, Sắp tới, Lối vào display
- [ ] T6 e2e and layout: `e2e/unit-home.spec.ts` at 360, 320 and 1280 (no horizontal scroll, labels
  not cut, text ≥ 16 px, targets ≥ 44 px), same-origin requests only, no new cookie, every tile and
  Quản lý row works, non-manager view of Quản lý; guide screenshots retaken if they show the home —
  covers Hiển thị ACs
