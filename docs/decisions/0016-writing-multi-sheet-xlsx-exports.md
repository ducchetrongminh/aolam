# 0016. Writing multi-sheet `.xlsx` exports

- Status: Accepted
- Date: 2026-12-10
- Decider: product owner (accepted 2026-12-10, PR #76)

## Context
Spec 006 writes the whole unit to one `.xlsx`: three sheets, Vietnamese text, integer ids as
number cells, dates as real Excel date cells shown `dd/mm/yyyy`, a bold frozen header row. ADR
0013 chose our own minimal reader and writer for spec 003 and said: "If a later spec needs richer
files (exports with formatting, many sheets), revisit this ADR rather than growing the reader."
This is that revisit, for the writer only; the reader does not change.

What exists: `writeZip` (stored ZIP, about 60 lines, `src/xlsx.ts`) and the template builder
(`src/import-template.ts`: inline strings, styles, two sheets, about 115 lines). What is new:
number and date cells, a custom number format, any number of sheets. Limits: Cloudflare Workers
free plan, 10 ms CPU per request, 3 MB compressed bundle (ADR 0009); constitution VIII (fewest
dependencies). Size: at most 100 Đoàn sinh per unit for now (issue #50) plus Huynh trưởng, about
45 columns on the Đoàn sinh sheet: a few hundred kilobytes of XML.

## Options
1. **Grow our writer into a small module** (`src/xlsx-write.ts`): typed cells (text, number,
   date as serial with a `dd/mm/yyyy` style), N sheets, header style, frozen row, column widths;
   the import template moves onto it. Stored ZIP as now; optional deflate with
   `CompressionStream("deflate-raw")` if file size matters. Pros: no dependency; one writer for
   both files; about 150 lines, mostly moved code; tested by reading the output back with our own
   reader and opening it in Excel and Google Sheets once. Cons: our code; we must get the
   workbook parts right (content types, relationships, styles) or Excel says "repair".
2. **`fflate` for ZIP plus our XML.** Pros: compressed files with a known library. Cons: a
   dependency for what `CompressionStream` already does; the XML part, the real work, is ours
   anyway.
3. **ExcelJS (or SheetJS) for writing.** Pros: formats, styles and sheets handled. Cons: the
   reasons ADR 0013 rejected them hold (size, Node streams, SheetJS off npm); bundle and CPU for
   a file of plain values; two spreadsheet stacks in one app.

## Decision
Option 1. The export is still plain values with one date format; the code it needs is
mostly the template code made general. Revisit if a spec needs formulas, charts, merged cells or
files much larger than one unit.

## Consequences
- Easier: no new package; the template and the export share one tested writer.
- Harder: correctness of the workbook parts rests on our tests plus a one-time manual open in
  Excel and Google Sheets (fake data), recorded in the PR.
- Builds the whole file in memory per request; fine for one unit, revisit if units grow past
  thousands of members (measure CPU in the build task).
