# Plan 003: Import members from Excel/Google Sheets

Spec: `./spec.md`. Builds on plans 001 and 002 and ADRs 0006 (isolation), 0007 (stack), 0009,
0010 (hosting, real data), 0011 (members), all Accepted. Needs **ADR 0012** (where an import's rows
wait between preview and confirm) and **ADR 0013** (reading and writing spreadsheet files), both
**Accepted** (PO, 2026-12-08). Acceptance criteria are referred to by the IDs in "Testing", in spec order.

## Approach
Same shape as specs 001 and 002: server-rendered Hono JSX, every form a normal `POST`, no
JavaScript needed (the file is sent with a plain `multipart/form-data` form). Every route lives
under `/don-vi/<unit>/nhap-doan-sinh…` behind `unitGuard`, so the unit comes from the URL, the
request runs in one transaction with `app.unit_id` set, and roles are read fresh on every request
(plan 002). Every route first checks `canManageStructure(roles)` (= Thường vụ or Quản trị viên,
the same right as adding a Đoàn sinh) and answers 403 otherwise, before reading the body.

**Four layers, three of them pure.**
1. *File → table of cells* (`src/xlsx.ts`, `src/csv.ts`; ADR 0013). No dependency. An `.xlsx`
   is unzipped with `DecompressionStream("deflate-raw")`; the reader takes the first sheet (via
   `workbook.xml` and its relationships), shared and inline strings, and each cell's style to know
   whether it is an Excel date cell (built-in date and time formats 14–22, 27–36, 45–47, 50–58,
   and custom formats with d or y outside quotes and brackets; 1904 date system honoured; a
   time-only cell comes out as a date before 1910, which layer 2 refuses). A cell comes out as text,
   number or date (`YYYY-MM-DD`). A `.csv` is decoded with `TextDecoder("utf-8", { fatal: true })`
   (BOM stripped), the separator is whichever of `,` and `;` occurs more often outside quotes in
   the first line, quotes follow RFC 4180 (an unclosed quote is `broken`); every cell is text.
   The XML is scanned with `indexOf` only (no backtracking regex), an unclosed element is
   `broken`, and the sheet is read chunk by chunk as it unzips, so a big file stops at row 102
   without unzipping the rest. Limits: file ≤ 5 MB (checked from the upload's size before reading
   it); total decompressed size ≤ 10 MB, one row ≤ 2 MB, shared-string index < 100,000, custom
   number formats ≤ 255 characters (past any: `broken`; ZIP bombs and crafted files stay under
   about 100 ms and bounded memory, tested);
   ≤ 100 rows with any
   value besides the header (PO, 08/12/2026, was 1,000; empty rows do not count, so a Google
   Sheets file with 1,000 empty rows passes, AC F6). `readTable` cuts every text cell to 1,000 characters
   (`MAX_CELL_CHARS`): every template value over 100 is refused or dropped anyway, and it bounds
   layers 2 and 3, which normalise every cell (one shared string can fill all 25,856 cells).
   Errors are codes (`unsupported`, `xls`, `broken`, `too_big`, `too_many_rows`, `not_utf8`), never
   cell values, so nothing personal can reach a log through an error message.
2. *Cells → parsed rows* (`src/import-rows.ts`, pure). `IMPORT_COLUMNS` is the template's column
   list, built from `LEVELS` and `CAMPS` (`src/levels.ts`) so the template, the reader and the
   database share one list. Headers are matched loosely (`looseKey`: `fold` from
   `member-rules.ts` plus collapsed spaces); missing required or repeated columns stop the import;
   unknown columns are listed by header and their cells dropped right here, so no later layer ever
   holds them (AC F9). Each value is parsed by the spec's rules into a `ParsedRow`: the Đoàn sinh's
   fields, tu học columns, `warnings[]` and `errors[]`, each naming its column ("Ngày gia nhập: ở
   tương lai, đã bỏ"). Dates: Excel date cell (< 1910 → unreadable), text through the existing
   `parseInputDate` (`d/m/yyyy` with `/ - .`, `yyyy-mm-dd`, 4-digit year), or a year 1900 … this
   year (number or text, not a date cell) → `YYYY-01-01` with the "chỉ ghi năm, lấy ngày 1/1"
   warning. Everything already defined by spec 001 is reused: from `member-rules.ts`
   `parseInputDate`, `profileDateErrors`, `tuHocErrors`, `ageWarning`, `genderWarning`,
   `suggestLevel`, `todayVN`; from `levels.ts` `smallestLevel`. The name length limits that only
   live in `doan-sinh-form.tsx` today move to `member-rules.ts` so the form and the import share
   them. New pure helpers: `nameKey` (see below), `parsePhone` (strip spaces, `.`, `-`; `+84` →
   `0`; 9 digits not starting with 0 → add `0`; must end as 10 digits starting with 0), and
   `longDate` ("15 tháng 8 năm 2012").
3. *Parsed rows + the unit's data → classified preview* (`classify`, pure, same file). Input: the
   parsed rows, the unit's Đoàn, its groups, and every Đoàn sinh's `nameKey` + birth date (any
   status). Output: each row's group (Sẽ thêm / Đã có / Lỗi) by the spec's order (1)–(5), its Đoàn
   and group, the groups to create, and a `fingerprint` (SHA-256 of a canonical JSON of that
   output). Group creation follows the spec, counting only "Sẽ thêm" rows: Đồng → Đàn; Thiếu/Thanh
   Nam → Đội if at least one male row, Nữ → Chúng if at least one female row; Chung → Đội if all
   rows are male, Chúng if all female; otherwise "Chưa xếp" with a warning. The new group takes the
   spelling of the first row that names it. Bậc đang học: `suggestLevel` over the imported bậc
   dates (latest, ties → later in `NQ V.24`), else the smallest bậc of the Đoàn's ngành.
4. *Routes and screens* (`src/import.tsx`): upload, preview, confirm, cancel, result, template.

**Name comparison (`nameKey`).** NFC, lower case, trimmed, inner spaces collapsed, and the tone
mark of the syllable-final `oa`, `oe`, `uy` moved to one canonical position, the first vowel
("old style": `hoà` → `hòa`, `thuỷ` → `thủy`; `qu` + vowel is left alone, `quý` stays). Accents are kept, so "Đức" ≠ "Duc" and
"Hoa" ≠ "Hòa". Used for member names (duplicates), Đoàn names and group names. Matching runs in
code over the unit's rows (about 50; plan 001 does the same for search), not in SQL. The database's
existing unique indexes on Đoàn and group names ignore only case and spaces, so a unit can hold
"Hoà" and "Hòa" as two Đoàn; a file naming either then matches two and the row is an error, as
the spec says.

**Where the rows wait (ADR 0012, option 2).** The upload request parses the file in
memory and never stores it. It inserts one `member_import` row (no personal data: id, unit,
starter's member id, SHA-256 of the rows, the preview's fingerprint, time) and answers with the
preview page directly (no redirect). The page carries layer 1's output for the template columns
only — each row's file row number and its typed cells (text, number or date), not the normalised
values, so the warnings ("chỉ ghi năm", a dropped phone or bậc) can be rebuilt — as JSON in a
hidden field of the confirm form (`autocomplete="off"`); `rows_sha256` covers that JSON. The
fingerprint covers each row's group, Đoàn, group, stored values and warnings, and the groups to
create; layers 2 and 3 are deterministic for the same cells, data and day, so an unchanged import
gives the same fingerprint. Preview, result and "không còn" responses send `Cache-Control:
no-store` so the browser does not keep the rows in its back/forward cache or history. Confirm posts
them back to `/nhap-doan-sinh/<id>/xac-nhan`:
1. lock the unit row (`SELECT … FOR UPDATE`, as plan 002) so two confirms, or a confirm and a
   manager's edit, run one after the other;
2. load `member_import` by id **and** the caller's member id (row-level security limits it to the
   unit). Missing, someone else's, older than 24 hours, or a hash that does not match → the same
   "Lần nhập này không còn" page with 404 for every case (AC P4; a person not active in the unit
   never gets here: `unitGuard` redirects them to `NO_ACCESS` whatever the id, AC P3);
3. run the posted cells through layers 2 and 3 again (they come from the client) against the
   current data; if the fingerprint differs from the stored one, store the
   new one and answer with the new preview and a notice "Dữ liệu đã thay đổi, hãy xem lại" (AC C4);
4. otherwise insert the groups to create and all "Sẽ thêm" rows (one multi-row `INSERT` each,
   status `active`, tu học columns, `current_level`), delete the `member_import` row, and answer
   with the result page (not a redirect: the lists exist only in this response, AC C3).
Any error rolls the whole transaction back (`unitGuard` already does). A second click finds no
import row (deleted by the first, which held the lock) → "không còn" page; nothing is added twice
(AC C5). Cancel deletes the row and redirects to the start page. An import row older than 24
hours is refused at once (step 2) and removed by the next daily `purge_expired()` run (cron at
20:17 UTC), so the row itself can last up to about 48 hours; it holds no personal data, so I read
AC M2 as met by the refusal. The PO may prefer an hourly cron (one line in `wrangler.jsonc`).
Nothing personal is stored, so nothing is in backups (AC M3).

**Template (`importTemplate(troopNames)`).** Built per request by the same `xlsx.ts` (stored ZIP
entries, no compression): sheet "Đoàn sinh" with the header row (bold, frozen) and every column in
Text format (`numFmtId` 49) so `2012` stays `2012` (AC Y3); sheet "Hướng dẫn" with one line per
column (meaning, required or not, accepted values, date forms, the year rule) and the names of the
unit's current Đoàn. Listing the Đoàn is my addition (the spec does not ask for it): it prevents the
most likely error (a Đoàn name that does not match) at no cost; the PO can drop it at the mock-up.
No data validation drop-downs (Google Sheets and old Excel handle them differently; plain text is
enough because values are matched loosely).

**Logs and errors.** No `console.*` in the import code; parse errors are codes. The app has no
`app.onError` today, so Hono's default handler runs `console.error(err)` and answers "Internal
Server Error" in English. A failed query throws drizzle's `DrizzleQueryError`, whose message holds
the SQL and every bound value: a failed multi-row insert at confirm would log every name, birth
date and phone of the batch. T3 therefore adds an app-wide `app.onError` that logs only the error's
name, SQL state code and constraint name (never the message, params or detail) and answers a
Vietnamese error page ("Có lỗi, chưa có gì được lưu. Hãy thử lại."), which also gives AC C2's "người
dùng được báo". This applies to every route of the app, not only the import. A test spies on
`console` during upload, preview, confirm, a parse failure and a forced database error (a
constraint violation on insert) with known fake names, and checks that none appears (AC M3).

**Rows shown.** The preview lists every row (spec), grouped Lỗi → Sẽ thêm with warnings → Sẽ thêm →
Đã có, each with its file row number and the values read (dates as `longDate`). On a phone each row
is a card; from `md` up a table. Counts per group at the top, the groups to create and the ignored
columns below them. `/uiux` and a static mock-up for the PO come before the screens (CLAUDE.md).

## Data
`*` = personal data. One new table; no new column on existing tables; no `SECURITY DEFINER`
function (the import runs as the app role inside the unit, like adding a Đoàn sinh).

| Table | Fields | Notes |
|---|---|---|
| `MemberImport` (lần nhập) | `id` (uuid), `unit_id`, `member_id` (the Huynh trưởng who started it), `rows_sha256`, `preview_sha256`, `created_at` | No personal data (ADR 0012). Row-level security with the standard policy (the catalog test checks it). FK (`unit_id`, `member_id`) → `member` **cascade** (a deleted Huynh trưởng's pending import goes too), `unit_id` → `unit` cascade. Deleted on confirm and cancel; `purge_expired()` deletes rows older than 24 hours (migration replaces the function). |

Rows added on confirm are ordinary `member` (`kind = doan_sinh`) and `squad` rows, exactly as the
add form and the group form create them (plan 001), so every rule and policy of plan 001 applies.

## Screens / routes
Vietnamese UI, 360px first, wider layout from `md` (768px) to 1920px, tap targets ≥ 44×44px.
Entry points for managers only: a row "Nhập từ file" on the unit home and a secondary button on
the Đoàn sinh list (next to "Thêm Đoàn sinh"); final placement decided at the mock-up.

| Route | Screen | Who |
|---|---|---|
| `GET /don-vi/<u>/nhap-doan-sinh` | Start: download the template, short Google Sheets help (open the template in Google Sheets, fill it, **Tệp → Tải xuống** as `.xlsx` or `.csv`), file field, "Xem trước". No Đoàn → only the reminder and a button to `/doan` (AC F1) | `isManager` |
| `GET /don-vi/<u>/nhap-doan-sinh/file-mau.xlsx` | The template (`Content-Disposition: attachment; filename="mau-nhap-doan-sinh.xlsx"`) | `isManager` |
| `POST /don-vi/<u>/nhap-doan-sinh` | Upload → preview (counts, groups to create, ignored columns, rows; "Thêm N Đoàn sinh", "Hủy"), or the start page again with the file or column error | `isManager` |
| `POST /don-vi/<u>/nhap-doan-sinh/<id>/xac-nhan` | Confirm → result ("Đã thêm N Đoàn sinh", rows not added with reasons, rows added with warnings, the reminder that re-importing will not fix them, link to the list) or a new preview | `isManager`, starter only |
| `POST /don-vi/<u>/nhap-doan-sinh/<id>/huy` | Cancel → start page with "Đã hủy, không có gì được thêm." | `isManager`, starter only |
| `GET /don-vi/<u>/nhap-doan-sinh/<id>` | "Lần nhập này không còn" + link to the start page (a reload or a pasted URL; nothing is stored to show) | `isManager` |

## Testing
Vitest against a real PostgreSQL as the app role (`npm test`). "Unit" = pure functions (`xlsx.ts`,
`csv.ts`, `import-rows.ts`) with no database; "Int" = request through the Hono app with a test
session (real routes, middleware, row-level security); "DB" = SQL constraints and functions;
"E2E" = Playwright against `wrangler dev`; "UI" = the layout check at 360px and 1280px (no
horizontal scroll, ≥ 44×44px) on every screen, plus phone and laptop screenshots shown to the PO.
Fixtures: `.xlsx` and `.csv` files built by test helpers (with `xlsx.ts`'s writer, plus hand-made
variants: shared vs inline strings, date cells, 1904 system, data descriptors, a ZIP bomb) and
real-writer files with fake data built by `test/fixtures/make-fixtures.py` (openpyxl, LibreOffice,
a Windows-1258 CSV, `edge-cases.{xlsx,csv}` with one rule case per row). PO, 08/12/2026: Claude
generates the fixtures; files saved by real Excel or downloaded from Google Sheets are welcome
later but no longer required (this relaxes the fixture line of ADR 0013's consequences). Every route is also posted directly by a non-manager and by a manager of unit B.

| AC | Spec criterion (short) | Test | Task |
|---|---|---|---|
| P1 | Non-manager: no entry, every route refused, also posted directly | Int (each route × each non-manager position; the "Nhập từ file" entry points absent from their unit home and Đoàn sinh list) | T3, T4 |
| P2 | Everything added belongs to unit A; matching and duplicates only against A, even for a manager of A and B who edits the request | Int (B's Đoàn and member with the same names; posted ids of B), DB (composite FKs) | T3, T4 |
| P3 | Not active in A (incl. manager of B) opening or confirming A's import → same as non-existent | Int (outsider's response for an existing import id equals that for a random id: `unitGuard`'s redirect) | T4 |
| P4 | Another manager of A → same as non-existent | Int | T4 |
| P5 | Start in A, open B in another tab, confirm on A's page → into A | Int | T4 |
| P6 | Starter loses manager rights or becomes Đã nghỉ before confirm → refused, nothing added | Int | T4 |
| F1 | Unit with no Đoàn → reminder and button to create Đoàn | Int | T3 |
| F2 | Template: exact header row, "Hướng dẫn" sheet; the filled template imports with no column error | Unit (read the written file back), Int (download, fill, upload) | T2, T3 |
| F3 | `.xlsx`, `.csv` UTF-8 with `,` or `;`, with accents → shown right | Unit (each form, BOM and no BOM), Int | T1, T3 |
| F4 | Non-UTF-8 `.csv` → refused with the "CSV UTF-8" help | Unit (Windows-1258 bytes), Int | T1, T3 |
| F5 | `.xls`, `.pdf`, broken file, > 5 MB, > 100 data rows → reason in Vietnamese, nothing added; `.xls` → "lưu lại thành .xlsx" | Unit (each code, ZIP bomb), Int (message per code) | T1, T3 |
| F6 | 1,000 empty rows + 50 data rows → imports | Unit, Int | T1, T3 |
| F7 | Headers in other case, without accents, extra spaces, other order → recognised | Unit | T2 |
| F8 | Missing required column or a column twice → stops, names the column | Unit, Int | T2, T3 |
| F9 | Extra column (address) → listed as ignored; no value of it stored anywhere | Unit (dropped at layer 2), Int (search every `member` column and the page's hidden field for the value) | T2, T3 |
| R1 | Date forms → 15 tháng 8 năm 2012; other text or 2-digit year → unreadable | Unit | T2 |
| R2 | "nam", "NỮ", "nu" read; anything else → row error | Unit | T2 |
| R3 | Đoàn matched by name ("oanh vũ nam"); "Oanh Vu Nam", "Nam Oanh Vũ" → error naming the file's value and listing the unit's Đoàn | Unit | T2 |
| R4 | Phone forms → `0912345678`; two numbers or not 10 digits → empty, warning, still added | Unit | T2 |
| R5 | Required column empty, unreadable or against spec 001 (future birth date) → row error with row number and reason; age outside band → warning only | Unit | T2 |
| R6 | Join or vow date unreadable, future, before birth → dropped with warning; vow before join → both dropped | Unit | T2 |
| R7 | Row with every template column empty → skipped, not an error | Unit | T1, T2 |
| S1 | Group matched by name and gender → placed, none created; "Đàn Hoa" and "Đàn Hòa" → two created | Unit, Int | T2, T4 |
| S2 | New name in a Đồng Đoàn → Đàn created on confirm, rows placed | Unit, Int | T2, T4 |
| S3 | New name in a Nam (Nữ) Thiếu/Thanh Đoàn with ≥ 1 male (female) row → Đội (Chúng); other gender → "Chưa xếp"; all other gender → none created | Unit | T2 |
| S4 | New name in a Chung Thiếu/Thanh Đoàn, all "Sẽ thêm" rows male (female) → Đội (Chúng); error and "Đã có" rows not counted; mixed → none, "Chưa xếp" | Unit | T2 |
| S5 | Female in a Nam Đoàn (male in Nữ) → added with warning; Chung → no warning | Unit | T2 |
| S6 | Existing group of the wrong gender → "Chưa xếp" with warning | Unit | T2 |
| S7 | Preview lists groups to create; cancel creates none | Int | T3 |
| L1 | Bậc date → tu học column set; current bậc = latest date, ties → later bậc, none → smallest of the Đoàn's ngành | Unit, Int (stored columns) | T2, T4 |
| L2 | Camp year → year set; passed iff "Có" (loose); empty or "Không" → not passed | Unit, Int | T2, T4 |
| L3 | Bậc or camp unreadable or against spec 001, or "trúng cách" Có with empty year → that entry dropped, member still added, warning names the cell | Unit | T2 |
| Y1 | Year 1900 … this year in a birth, join, vow or bậc cell → 01/01, preview "1 tháng 1 năm 2012" with warning, stored and shown `01/01/2012`; outside the range → unreadable (birth: row error; others: dropped, warning) | Unit, Int | T2, T4 |
| Y2 | Excel date cell stays a full date; date cell before 1910 → unreadable | Unit (date-style detection, built-in and custom formats) | T1, T2 |
| Y3 | Template's date and bậc columns are Text | Unit (styles of the written file) | T2 |
| D1 | Same name (case, spaces) and birth date as an existing Đoàn sinh of any status → "Đã có", old record unchanged | Unit, Int | T2, T4 |
| D2 | "Duc" ≠ "Đức"; "Hoà" = "Hòa" = decomposed Unicode | Unit (`nameKey`) | T2 |
| D3 | Row X equal to an existing member and to row Y → X "Đã có" (and so Y; see "Spec amendment" below); one group per row | Unit | T2 |
| D4 | Two or more equal rows in the file, none existing → all "Trùng với dòng …" | Unit | T2 |
| C1 | Preview: counts, every row with values and warnings; nothing stored but the import row | Int (no `member`/`squad` change) | T3 |
| C2 | Confirm adds every "Sẽ thêm" row, tu học and new groups at once, status Đang sinh hoạt, visible in the list; a failure midway adds nothing | Int (forced failure on the last insert → no rows) | T4 |
| C3 | Result: "Đã thêm N Đoàn sinh", rows not added with reasons, rows added with warnings, the reminder; gone once left | Int | T4 |
| C4 | Data changed between preview and confirm (member added, group created, Đoàn renamed or deleted, same file confirmed in another tab) → nothing added, new preview | Int (each case) | T4 |
| C5 | Confirm twice, or import the same file again → nothing added twice | Int | T4 |
| C6 | Cancel at any step → nothing added, import row deleted | Int, DB | T3 |
| M1 | After the preview the file is gone; only template columns kept | Int (no table holds file bytes or ignored values; the hidden field holds only template columns) | T3 |
| M2 | After confirm or cancel nothing of the import is left; abandoned → gone within 24 hours | Int (a 25-hour-old row refused; `Cache-Control: no-store` on preview and result), DB (`purge_expired()` removes it) | T3, T4 |
| M3 | Not in backups; no content in logs | Review (ADR 0012: nothing personal stored), Int (console spy with fake names, incl. a forced database error) | T3, T4 |
| U1 | Vietnamese only, template included; works at 360px (template, choose file, preview); ≥ 44×44px | UI per task, E2E (download, fill, upload, preview, confirm at 360px) | T3, T4 |

## Spec amendment (in this PR, approved when the PO merges it)
The example under "Trùng" in the spec (X born "2012", Y born 01/03/2012, existing A born
15/08/2012) is left over from the year-only dates removed on 08/12/2026: X is now read as
01/01/2012, which matches neither A nor Y. With full dates on both sides "trùng" is transitive, so
a row that matches another row which matches an existing Đoàn sinh also matches that Đoàn sinh,
and rule (3) only ever fires when none of the equal rows exist in the app. The rule text is
unchanged; only the example is replaced by that sentence.

## Decisions
- **ADR 0012 (Accepted):** where an import's rows wait between preview and confirm. Chosen:
  in the manager's browser, the server keeps only an id and a hash.
- **ADR 0013 (Accepted):** our own minimal `.xlsx`/`.csv` reader and template writer, no new
  dependency (`fflate` as fallback).
- Existing, Accepted: isolation by `unit_id` and row-level security (0006, 0007), hosting and real
  data (0009, 0010), one `member` table (0011).

## Risks
- **Workers CPU (10 ms on the free plan).** Parsing, classifying and rendering many rows
  exceeds it. Measured in T1 (Node 22, reading only, 28 template columns, files from openpyxl and
  LibreOffice): 50 rows ≈ 4 ms, 200 ≈ 10 ms, 400 ≈ 15 ms, 1,000 ≈ 35–45 ms. PO, 08/12/2026: stay
  on the free plan and allow at most 100 data rows per file (spec amended). After the T1 rework
  (chunked sheet, early stop): 100 full rows ≈ 6–7 ms CPU, a 1,000-row file refused at row 102 in
  ≈ 7 ms; about 4 ms of that is fixed cost, mostly Node's stream and zlib wrappers, which Workers
  implements natively, so the real figure is likely lower but is only known once deployed. Rules
  and rendering (T2, T3) add to it. If the deployed app exceeds 10 ms on 100 rows, the options are
  a lower limit or the Workers Paid plan (PO).
- **Real-world files.** Excel, LibreOffice and Google Sheets write slightly different XML (shared
  vs inline strings, date styles, data descriptors). Fixtures come from openpyxl and LibreOffice
  (PO, 08/12/2026), not from the Excel and Google Sheets that users have, so Excel's extra markup
  (`mc:AlternateContent`, `x14ac`) and Google Sheets' styles are untested until such a file is
  added; anything unknown is "file hỏng" with a clear message, never a wrong value.
- **Excel's plain "CSV" on a non-Vietnamese Windows** writes letters it cannot encode (ạ, ễ, Đ, ư)
  as "?". Such a file can still be valid UTF-8 (pure ASCII), so it is accepted with "?" in names.
  PO, 08/12/2026: no extra check; the preview shows the names, and wrong ones are fixed in the app.
- **Children's data in bulk.** The import is where most children's data enters (spec). Nothing
  of a pending import is stored (ADR 0012); `/security-review` on every task; fake data only in
  fixtures and screenshots; the ADR 0010 gates still apply before real data. When the data
  protection dossiers are written (`docs/legal/`, not yet in the repo) they must list the import
  as a processing activity.
- **Large posted forms.** The confirm form re-posts up to about 100 KB of JSON. Workers accept it;
  the hidden field is in a form that phones handle fine. Measured with a 100-row file in T4.
- **Rows in the browser (ADR 0012).** While the preview is open the rows live in that tab, often
  on a shared phone. `Cache-Control: no-store` keeps them out of the back/forward cache and history;
  closing the tab or confirming ends them.
- **Tone-mark normalisation.** `nameKey` covers the common old/new placements (`oa`, `oe`, `uy`);
  rarer variants are treated as different names, which at worst shows a duplicate as "Sẽ thêm"
  (the manager sees the preview). Covered by a table of examples in tests.
- **Spec 001 coupling.** The import inserts `member` and `squad` directly; any new rule added to
  the add form must also be applied here. The shared checks live in `member-rules.ts`; a test runs
  the same invalid inputs through the form and the import and expects both to refuse.
