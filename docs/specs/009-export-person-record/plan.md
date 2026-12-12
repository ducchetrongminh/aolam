# Plan 009: Export a person's record

Spec: `./spec.md`. Builds on plans 001 and 002 (members, forms), 006 (`src/export.tsx`,
`src/xlsx-write.ts`) and ADRs 0006, 0013, 0015, 0016. ADR 0019 and ADR 0020 are **Accepted** (PO, 2026-12-12).

## Approach
Three layers, bottom up.

1. **Data** (T1–T6). New nullable columns on `member` and camp year → date (ADR 0019); one new
   table for the số danh bộ sequences; the two edit forms get the fields (a Huynh trưởng's form
   also gets the Đoàn sinh bậc and camps); the Excel export, import template and data terms
   follow.
2. **Record model** (T7). A pure module `src/record-page.ts`, no database and no Hono: given a
   member row, its Đoàn, Đội/Chúng/Đàn names and the unit name, it returns the page as a list of
   typed blocks (title, header line with the two danh bộ numbers, section heading, field line
   `label + value`, two-column row, level or camp line `label + date + decision number`, photo
   box, signature row). Two builders, `doanSinhRecord` and `leaderRecord`, so the content of
   each mẫu is unit-tested as text without any file format. Empty value = dotted leader, never
   "Chưa có". Dates `dd/mm/yyyy` with the existing `formatDate` in `member-rules.ts`.
3. **Files** (T8–T10). Two renderers of the same blocks: `src/record-docx.ts` (through
   `writeZip`) and `src/record-pdf.ts` (own PDF writer, embedded Tinos subset; ADR 0020). A
   route per person returns the file.

**Layout (designed here, PO reviews a sample from T8 on):** A4 portrait, 20 mm left and right, 12 mm top and bottom, Tinos or
Times New Roman 11 pt, headings 12 pt bold capitals. Top: unit name centred; below, "Số danh bộ
Gia đình: …… Số danh bộ BHD: ……" on one line. Section A: one field per line, label left,
value over a dotted leader to the right edge; a 30×40 mm photo box at the top right of the
section, fields beside it narrowed to fit. Section B and C: label column, "ngày" value, "Quyết
định số" value, dotted leaders; Đoàn sinh bậc grouped under Ngành Đồng, Thiếu, Thanh; Huynh
trưởng Kiên, Trì, Định, Lực. Bottom: "…, ngày … tháng … năm …" (export date) and two signature
blocks. The blocks have fixed heights, so a page never overflows: values longer than the line
wrap onto a second line, and 12 bậc + 3 camps + 11 fields fit one page (test: the model's
height estimate for the longest case ≤ the page).

**Access.** `/don-vi/:unit/doan-sinh/:id/xuat-ho-so?dinh-dang=pdf|docx` (any active Huynh
trưởng: same rule as the existing Đoàn sinh detail page) and `/don-vi/:unit/huynh-truong/:id/
xuat-ho-so?...` (`managerOrSelf`, the middleware already on that path). A miss is "not found"
as for every other route (ADR 0006; the id is looked up inside the unit under row-level
security). The download page, with the warning, is a normal page with two buttons; the file
route sends `Content-Disposition: attachment` and `Cache-Control: no-store`, like export 006.

**Forms.** Plain fields in the same sections of the existing forms, no JavaScript needed. Date
fields reuse the `dd/mm/yyyy` field of plan 001; the same range check (1900-01-01 … today) and
"vow not before join" rule apply to the Huynh trưởng's new dates. A decision number is trimmed
text, at most 60 characters, allowed only with its date (like exam date needs bậc date).

## Data
`*` = personal data (constitution VI). All on `member`, all nullable.

| Field | Column | Kind |
|---|---|---|
| Số danh bộ Gia đình, số danh bộ BHD | `family_register_no`, `bhd_register_no` | both, text |
| Nơi sinh* | `birth_place` | both, text |
| Địa chỉ* | `address` | both, text |
| Ngày Quy y* | `refuge_on` | both, date |
| Bổn sư truyền giới* | `ordination_master` | both, text |
| Tên cha*, tên mẹ* | `father_name`, `mother_name` | Đoàn sinh, text |
| Ngày sinh*, ngày vào, ngày phát nguyện | `birth_date`, `joined_on`, `vow_on` (exist) | Huynh trưởng now fills them |
| Số quyết định từng bậc, trại | `lv_<code>_decision_no`, `camp_<code>_decision_no` | both, text, from `LEVELS`, `CAMPS` |
| Ngày trại (thay năm) | `camp_<code>_on` replaces `camp_<code>_year` and is the day of passing; `camp_<code>_passed` is dropped (PO, 12/12/2026; migration 0031 clears the date where it was false) | both, date |
| Bậc Kiên, Trì, Định, Lực | `leader_lv_<code>_on`, `leader_lv_<code>_decision_no` | Huynh trưởng, from `LEADER_LEVELS` |
| Trại Lộc Uyển, A Dục, Huyền Trang, Vạn Hạnh | `leader_camp_<code>_on`, `leader_camp_<code>_decision_no` | Huynh trưởng, from `LEADER_CAMPS` |

The existing `lv_*` and `camp_*` columns are used for both kinds: a Huynh trưởng row fills them
with the bậc and camps of their Đoàn sinh years (no new column for that). Migration of camp
year: `camp_<code>_on = make_date(camp_<code>_year, 1, 1)`, then drop the year column; the
`camp_*_passed` is dropped in 0031.

**Số danh bộ sequence** — new table `register_sequence` (`unit_id` primary key, `prefix`,
`digits`, `next_no`; row-level security and policy as every table; foreign key to `unit`): one
sequence per unit, shared by Đoàn sinh and Huynh trưởng, never reset. Rows for existing units
come from the migration and for new units from `create_unit` (defaults: prefix empty, 3
digits, next 1). **Uniqueness is a database rule**: unique index on
`(unit_id, lower(trim(family_register_no)))` where not null, so a race or a bug cannot create a
duplicate; the form checks first to name the holder (`member-rules.ts`: `formatRegisterNo`,
`normaliseRegisterNo`). Taking the next number is a loop inside the request's transaction:
`UPDATE register_sequence SET next_no = next_no + 1 … RETURNING` (the row lock serialises two
saves), format it, skip it if the unique index already has it (a hand-typed number), repeat.
A hand-edited number never touches the sequence. **When it is assigned**: on saving a Đoàn sinh
(form, import) or Huynh trưởng whose `vow_on` is set and `family_register_no` is empty;
never from removing a vow date. Departed members keep their number, so the unique index
covers every status. "Fill the empty ones": Đoàn sinh and Huynh trưởng with `vow_on` and a null
number, ordered by `vow_on` then id, in one transaction. Only the family number is generated;
the BHD number is typed.

Existing constraint `member_kind_fields` (a Đoàn sinh has Đoàn, birth date, gender) stays; no
constraint demands the new fields. New checks: a decision number needs its date (per column,
generated like the exam-date checks). Row-level security: unchanged, same table. Isolation
tests extend to the new columns.

## Screens / routes
Built (T3–T5, T8): the Huynh trưởng's lý lịch is `/huynh-truong/:id/ly-lich` and tu học `/huynh-truong/:id/tu-hoc` (like the Đoàn sinh's `/tu-hoc`, one page per ngành, Huynh trưởng's own bậc on top), not one long form; the export page offers Word only until T9.
- Đoàn sinh edit form: new section "Lý lịch thêm", the số danh bộ field (shown after the vow date is set; filled when saved), a number field next to each bậc, trại; trại fields become dates.
- Huynh trưởng page (`?sua=ten` edit today edits name only): becomes an edit form with the
  personal fields, "Tu học lúc còn là Đoàn sinh" (the same bậc and camp rows as the Đoàn sinh
  form) and "Tu học Huynh trưởng" (Kiên … Lực, Lộc Uyển … Vạn Hạnh).
- Unit settings (`unit-info.tsx`): one "Số danh bộ" card with prefix, digits, next number,
  a 3-number preview and the "Điền số cho người chưa có" button (confirmation page shows the
  count).
- Detail pages of both: "Xuất hồ sơ" button, shows the new fields.
- `GET …/xuat-ho-so` (page with warning and two buttons) and `GET …/xuat-ho-so/tep` (file).
- Data terms page (`/dieu-khoan`) gets the new data categories (T6).

## Testing
Test files: `test/member-data.test.ts` (columns, checks, isolation), `test/doan-sinh-form.test.ts`,
`test/leaders.test.ts` (forms), `test/export.test.ts` (Excel), new `test/record-page.test.ts`,
`test/record-docx.test.ts`, `test/record-pdf.test.ts`, `test/record-routes.test.ts`;
`e2e/record.spec.ts`.

| Acceptance criterion (spec order) | Test |
|---|---|
| X1 PDF for Đoàn sinh with sections A, B, C | record-routes: 200, `application/pdf`, starts `%PDF`; record-pdf: extracted text has the section headings and every field label |
| X2 Word same content and layout | record-docx: reopen with `readZip`, text of `document.xml` equals the model's text; record-pdf text equals the same; e2e opens the file |
| X3 Huynh trưởng mẫu | record-page: leader record has Kiên … Lực, Lộc Uyển … Vạn Hạnh, no Đoàn, Đội lines; also prints B.1, C.1 from the Đoàn sinh-era columns |
| X4 nothing of other people | record-page: seed siblings in the same Đội and guardian phone; text of file contains none of their names |
| X5 unit B → not found | isolation test: id of unit B under unit A's URL, both kinds, both formats → 404, no body |
| X6 plain Huynh trưởng: self ok, other leader 403, Đoàn sinh ok | record-routes per role (reuse positions of `test/helpers.ts`) |
| X6b ex-Huynh trưởng, no login → refused | record-routes |
| X7 inactive Đoàn sinh / Huynh trưởng | record-routes |
| X8 empty value → dotted leader | record-page: empty field renders the leader token, never "Chưa có" |
| X9 diacritics, long names, file name | record-page unit test with "Nguyễn Thị Ánh Tuyết Ngọc …" 80 chars; `recordFileName` strips diacritics and `/\:*?"<>|` |
| X10 one A4 page | record-page: worst case (all 12 bậc, long address) height ≤ page; record-pdf: exactly one `/Type /Page` |
| X11 warning before download | record-routes: warning page contains the text; the file route is separate |
| X12 phone and desktop | e2e/layout.spec.ts adds the page to both viewport checks |
| S1 save new Đoàn sinh fields | doan-sinh-form: round trip all fields, then all empty |
| S2 save Huynh trưởng fields, incl. Đoàn sinh-era bậc and camps | leaders: round trip; record-page prints them |
| S2b camp as date, old year migrated | member-data: migration test seeds a year, expects 1 January; form takes a date |
| N1 auto number on vow | doan-sinh-actions and leaders: save with vow date and blank number → `ĐS-001`, next `ĐS-002`, Huynh trưởng takes from the same sequence; two concurrent saves get different numbers; no vow date → no number; removing the vow date keeps the number |
| N2 hand edit leaves sequence | doan-sinh-actions: edit to `X-9`, add another → still next of sequence |
| N3 no duplicates | doan-sinh-form and leaders: same number as another member (different case, extra spaces; Đoàn sinh vs Huynh trưởng, inactive holder too) → refused with the holder's name; member-data: the unique index rejects a direct insert; the auto loop skips a taken number |
| N4 fill empty | unit-info test: Đoàn sinh and Huynh trưởng with a vow date, order by vow date then id; existing numbers, Huynh trưởng and not-yet-vowed untouched; taken numbers skipped |
| N5 format change | unit-info test: old numbers unchanged, new follow new format |
| N6 who may change format | unit-info test per role; isolation test for unit B |
| S3 date rules | member-rules / leaders: future join, vow before join |
| S4 number without date | member-data: check constraint rejects; form shows the message |
| S5 isolation of new fields | isolation: read and update of unit B's member from unit A fails |
| S6 Excel columns and label fix | export.test: header has "Ngày phát nguyện" with `vow_on`, "Ngày Quy y" with `refuge_on`, new columns in both sheets |
| S7 terms | terms test: new categories present; `TERMS_VERSION` bumped |

## Decisions
- ADR 0019: where decision numbers and Huynh trưởng training are stored (columns).
- ADR 0020: how the PDF and Word files are generated (own writers, shared page model).

## Risks
- **CPU limit (10 ms) for the PDF**: parsing the font and compressing in one request. Mitigation:
  the font is subset by character set on first use and the glyph tables are cached in the
  isolate; T9 measures first and stops if it fails (ADR 0020).
- **Word fidelity**: the `.docx` is checked by reopening it with our reader and by hand in Word
  and Google Docs once (the PO's phone); dotted leaders use tab stops, which both support.
- **Template differs from what the PO prints in the book**: the first sample (T8) goes to the PO
  before the PDF is built.
- **More personal data** (addresses, parents' names): terms updated (T6); the re-consent flow is issue #86 (out of scope);
  this spec only changes the wording and `TERMS_VERSION`.
- **Wide `member` table**: accepted in ADR 0019.
