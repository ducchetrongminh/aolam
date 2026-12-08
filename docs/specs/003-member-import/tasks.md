# Tasks 003: Import members from Excel/Google Sheets

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's "Testing"
table. **ADR 0013 must be Accepted before T1, ADR 0012 before T3.** T2 can start once the plan is
merged (its pure rules do not depend on either ADR, only the template writer waits for T1).
**T1 also needs two fixture files from the PO or a volunteer:** the filled template (fake data)
saved by Excel, and the same downloaded from Google Sheets as `.xlsx` (ADR 0013). Each
task updates `docs/domain/glossary.md` with the code names it introduces, runs `/security-review`
before its PR, and screen tasks run `/uiux`, a static mock-up approved by the PO, and the
UI-checklist review of phone and laptop screenshots (shown in the session, never committed).

- [ ] T1 File reading: `src/xlsx.ts` (ZIP reader on `DecompressionStream`, first sheet, shared and
  inline strings, date-cell detection from styles, 1904 system; ZIP writer with stored entries for
  T2) and `src/csv.ts` (strict UTF-8, BOM, `,` or `;`, RFC 4180 quotes); limits (5 MB,
  30 MB decompressed, 1,000 data rows, empty rows ignored) and error codes; fixtures generated in
  tests plus one real Excel file and one Google Sheets download with fake data; CPU time of a
  1,000-row file recorded — covers F3, F4, F5, F6, R7, Y2 (reader side)
- [ ] T2 Import rules, no screen: `src/import-rows.ts` (`IMPORT_COLUMNS` from `LEVELS`/`CAMPS`,
  loose header matching, value parsing, `nameKey`, `parsePhone`, `longDate`, `classify` with the
  spec's order (1)–(5), groups to create, current bậc, warnings and errors in Vietnamese,
  `fingerprint`); name length limits moved from `doan-sinh-form.tsx` to `member-rules.ts`;
  `importTemplate(troopNames)` (two sheets, Text columns) — covers F2 (file), F7, F8, F9 (parser),
  R1–R7, S1–S6, L1–L3, Y1–Y3, D1–D4
- [ ] T3 Upload and preview: app-wide `app.onError` (logs name, SQL state and constraint only;
  Vietnamese error page), `member_import` table (RLS, cascade, `purge_expired()` extended),
  start page (template download, Google Sheets help, file field, no-Đoàn reminder), upload →
  preview (counts, groups to create, ignored columns, rows; hidden rows field), cancel, the
  "không còn" page, `Cache-Control: no-store`, entry points for managers (unit home row, Đoàn sinh list button); console spy
  test; 1,000-row CPU check with rendering — covers P1, P2, F1, F2, F3–F6, F8, F9, S7, C1, C6, M1,
  M2 (cancel, purge), M3, U1
- [ ] T4 Confirm and result: unit lock, import row lookup by id and starter, hash check, re-parse
  and re-classify, new preview on any difference, multi-row insert of groups and members with tu
  học and `current_level`, delete the import row, result page; isolation and rights-change tests;
  E2E at 360px (download template, fill, upload, preview, confirm, list shows them); set the spec
  to `Trạng thái: Implemented` when merged — covers P1–P6, S1, S2, L1, L2, Y1, D1, C2–C5, M2, M3,
  U1
