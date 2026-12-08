# Tasks 003: Import members from Excel/Google Sheets

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's "Testing"
table. ADRs 0012 and 0013 are Accepted (PO, 2026-12-08); tasks can start in order once this plan is
merged (T2's template writer uses T1's ZIP writer).
Fixtures (PO, 08/12/2026): Claude generates fake-data files and commits them with their script
(`test/fixtures/make-fixtures.py`: openpyxl, LibreOffice, a Windows-1258 CSV, and
`edge-cases.{xlsx,csv}` with one rule case per row for T2); files saved by real Excel or Google
Sheets can be added later, they are not a prerequisite. Each
task updates `docs/domain/glossary.md` with the code names it introduces, runs `/security-review`
before its PR, and screen tasks run `/uiux`, a static mock-up approved by the PO, and the
UI-checklist review of phone and laptop screenshots (shown in the session, never committed).

- [x] T1 File reading: `src/xlsx.ts` (ZIP reader on `DecompressionStream`, first sheet, shared and
  inline strings, date-cell detection from styles, 1904 system; ZIP writer with stored entries for
  T2) and `src/csv.ts` (strict UTF-8, BOM, `,` or `;`, RFC 4180 quotes); limits (5 MB,
  10 MB decompressed, 100 data rows (PO, 08/12/2026), empty rows ignored) and error codes; fixtures generated in
  tests plus real-writer files (openpyxl, LibreOffice) with fake data; CPU time of a
  1,000-row file recorded (it led to the 100-row limit) — covers F3, F4, F5, F6, R7, Y2 (reader side)
- [x] T2 Import rules, no screen: `src/import-rows.ts` (`IMPORT_COLUMNS` from `LEVELS`/`CAMPS`,
  loose header matching, value parsing, `nameKey`, `parsePhone`, `longDate`, `classify` with the
  spec's order (1)–(5), groups to create, current bậc, warnings and errors in Vietnamese,
  `fingerprint`); name length limits moved from `doan-sinh-form.tsx` to `member-rules.ts`;
  `importTemplate(troopNames)` (two sheets, Text columns) — covers F2 (file), F7, F8, F9 (parser),
  R1–R7, S1–S6, L1–L3, Y1–Y3, D1–D4
- [ ] T3 Upload and preview: app-wide `app.onError` (logs name, SQL state and constraint only;
  Vietnamese error page), start page (template download, Google Sheets help, file field,
  no-Đoàn reminder), upload → preview (counts, groups to create, ignored columns, rows; hidden
  rows field and fingerprint), "Hủy" as a plain link to the start page (`?da-huy=1`, notice "Đã
  hủy, không có gì được thêm."), `Cache-Control: no-store`, entry row "Nhập Đoàn sinh từ file" on
  the unit home (managers only; no button on the Đoàn sinh list); nothing is stored on the server
  (ADR 0012 amendment: no table, no purge); console spy test; 100-row CPU check with rendering —
  covers P1, P2, P3 (upload), F1, F2, F3–F6, F8, F9, S7, C1, C6, M1, M2, M3, U1
- [ ] T4 Confirm and result: `POST …/nhap-doan-sinh/xac-nhan` with the posted cells and fingerprint,
  unit lock, re-parse and re-classify against current data, fingerprint compare (differs → new
  preview with "Dữ liệu đã thay đổi, hãy xem lại", nothing added), multi-row insert of groups and
  members with tu học and `current_level`, result page; isolation and rights-change tests;
  E2E at 360px (download template, fill, upload, preview, confirm, list shows them); set the spec
  to `Trạng thái: Implemented` when merged — covers P1, P2, P3 (confirm), P5, P6, S1, S2, L1, L2,
  Y1, D1, C2–C5, M2, M3, U1
