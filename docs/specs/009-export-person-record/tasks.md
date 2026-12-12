# Tasks 009: Export a person's record

Plan: `./plan.md`. Tick a task in the PR that completes it. T1 to T7 do not need ADR 0020; T8
onward need it Accepted. ADR 0019 before T1. Spec 009 open questions: 4 (Đoàn sinh lên Huynh trưởng giữ
số)
before T3 is merged. Answered: ngành Thanh keeps 4 bậc; terms re-consent is issue #86.

- [ ] T1 Camp year → date: migration (1 January of the year), schema, forms, rules, spec 003
  import columns, spec 006 export columns; amend specs 001, 003, 006 headers — covers S2b
- [ ] T2 Migration and schema: personal columns, decision numbers, Huynh trưởng bậc and camp
  columns, `LEADER_LEVELS`, `LEADER_CAMPS`, checks "number needs date", catalog and isolation
  tests — covers S4, S5
- [ ] T3 Số danh bộ: `register_sequence` table (one per unit), unique index, `create_unit` and
  migration rows, format and duplicate rules, auto number when a Đoàn sinh or Huynh trưởng has a vow date
  (forms and import), unit settings card, "fill the empty ones" — covers N1–N6
- [ ] T4 Đoàn sinh form and detail page: new fields, decision number beside each bậc and camp,
  validation — covers S1, S3
- [ ] T5 Huynh trưởng edit form and detail page: personal fields, dates, bậc and camps from
  Đoàn sinh years, Huynh trưởng Tu học; same permission as editing the name (`mayEdit`) —
  covers S2, S3
- [ ] T6 Excel export: fix "Ngày Quy y" label, add the new columns; data terms list the new
  data, bump `TERMS_VERSION` — covers S6, S7
- [ ] T7 Record model `src/record-page.ts`: `doanSinhRecord`, `leaderRecord`, `recordFileName`,
  height estimate; unit tests — covers X3, X4, X8, X9, X10
- [ ] T8 Word renderer `src/record-docx.ts`, route and download page with warning, "Xuất hồ sơ"
  button on both detail pages, role checks, isolation; sample file attached to the PR for the PO
  to review the layout — covers X2, X5, X6, X6b, X7, X11
- [ ] T9 PDF renderer `src/record-pdf.ts` with embedded Tinos subset (font asset, OFL notice);
  measure CPU first, stop if over the limit; PDF choice on the download page — covers X1, X2,
  X10
- [ ] T10 e2e `e2e/record.spec.ts`, phone and desktop layout check, screenshots of both mẫu —
  covers X12
