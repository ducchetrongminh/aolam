# Tasks 006: Export unit data

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [x] T1 Integer ids (ADR 0015): migration for every table, key, policy and function; schema,
  route id parsing, `createUnit` with `nextval`, sequence `USAGE`; tests and fixtures; dated notes
  in plans 001 and 002 — covers Mã integers, isolation
- [x] T2 Writer (ADR 0016): `src/xlsx-write.ts` with text, number and date cells, N sheets, bold
  frozen header; `importTemplate` on it, output unchanged; CPU check — covers valid `.xlsx`, dates
- [x] T3 Export file: `GET /xuat-du-lieu/tep`, three sheets, labels shared with the screens,
  chức vụ / phụ trách joined; manual Excel and Google Sheets open — covers sheets, Mã stable,
  Đoàn/Đội names, commas, A/B isolation, inactive included, excluded tables
- [x] T4 Screens and access: warning page, links on settings, delete confirm and waiting pages,
  `unitGuard` allows `/xuat-du-lieu*` while waiting (mock first) — covers non-manager, waiting
- [x] T5 e2e: download and layout at 360 and 1280 — covers phone and computer
