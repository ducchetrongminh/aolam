# Tasks 009: Export a person's record

Plan: `./plan.md`. Tick a task in the PR that completes it. T1 to T4 do not need ADR 0020; T6
onward need it Accepted. Spec 009 open question 0 to 3 answered before the task that uses them
(T1: 1, 2; T3: 0; T4: 3).

- [ ] T1 Migration and schema: personal columns, decision numbers, Huynh trưởng bậc and trại
  columns, `LEADER_LEVELS`, `LEADER_CAMPS`, checks "number needs date", catalog and isolation
  tests — covers S4, S5
- [ ] T2 Đoàn sinh form and detail page: new fields, decision number beside each bậc and trại,
  validation — covers S1, S3
- [ ] T3 Huynh trưởng edit form and detail page: personal fields, dates, Tu học section; same
  permission as editing the name (`mayEdit`) — covers S2, S3
- [ ] T4 Excel export: fix "Ngày Quy y" label, add the new columns; data terms list the new
  data, bump `TERMS_VERSION` — covers S6, S7
- [ ] T5 Record model `src/record-page.ts`: `doanSinhRecord`, `leaderRecord`, `recordFileName`,
  height estimate; unit tests — covers X3, X4, X8, X9, X10
- [ ] T6 Word renderer `src/record-docx.ts`, route and download page with warning, "Xuất hồ sơ"
  button on both detail pages, role checks, isolation; sample file attached to the PR for the PO
  to review the layout — covers X2, X5, X6, X6b, X7, X11
- [ ] T7 PDF renderer `src/record-pdf.ts` with embedded Tinos subset (font asset, OFL notice);
  measure CPU first, stop if over the limit; PDF choice on the download page — covers X1, X2,
  X10
- [ ] T8 e2e `e2e/record.spec.ts`, phone and desktop layout check, screenshots of both mẫu —
  covers X12
