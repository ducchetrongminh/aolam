# 0013. Reading and writing spreadsheet files

- Status: Accepted
- Date: 2026-12-08
- Decider: product owner (accepted 2026-12-08, PR #57)

## Context
Spec 003 must read `.xlsx` files (from Excel and from Google Sheets' download) and UTF-8 `.csv`
files, and produce the template `.xlsx` (two sheets, Vietnamese text, date and bậc columns in
Text format). It must tell an Excel date cell from a plain number (`2012` typed in a General cell
is a year; `2012` typed in a date cell becomes 04/07/1905), so it needs the cell's number format,
not only its value. The app runs on Cloudflare Workers (ADR 0009): no Node file system or
streams, a 3 MB compressed bundle on the free plan, and 10 ms of CPU per request on the free plan.
The constitution (VIII) asks for the fewest dependencies. Files are small (5 MB, 1,000 rows at
most).

An `.xlsx` file is a ZIP archive of XML files. Workers and Node 22 both have
`DecompressionStream("deflate-raw")`, which is what a ZIP reader needs.

## Options
1. **SheetJS (`xlsx`).** Pros: reads and writes everything, well known. Cons: current versions are
   published only on SheetJS's own CDN, not the npm registry (the npm `xlsx@0.18.5` is old and has
   published advisories); large (about 1 MB unminified); more than this feature needs.
2. **ExcelJS.** Pros: popular, reads styles and number formats, writes formatted files. Cons:
   APIs centred on Node streams and `fs` (the Worker's `nodejs_compat` flag covers some of it,
   untested); large bundle and CPU cost for one sheet of values.
3. **A small ZIP library (`fflate`, about 8 KB) plus our own reader of the few XML parts we
   need.** Pros: one tiny, widely used, dependency-free package; synchronous unzip is easy to
   bound. Cons: still a dependency for what the platform already does.
4. **Our own minimal reader and writer on platform APIs** (`DecompressionStream` for ZIP,
   `TextDecoder`, an estimated 400–500 lines with the XML tokenizer): read the first sheet, shared and inline strings, cell styles
   and number formats (to detect date cells), the 1904 date system; write the template as a ZIP
   with stored (uncompressed) entries. CSV: a small RFC 4180 parser with a strict UTF-8
   `TextDecoder`. Pros: no dependency; only what the spec needs; easy to bound (stop decompressing
   past a size cap, protecting against ZIP bombs; stop at 1,000 data rows). Cons: our code to
   maintain; Workers has no `DOMParser`, so it includes a small hand-written XML tokenizer
   (entity and numeric character references, `_xHHHH_` escapes, rich-text runs `<r><t>` in shared
   strings, `xml:space`), which is the larger maintenance risk; files with features we do not handle (encrypted, ZIP64, strict OOXML) are refused as
   "file hỏng" rather than read; needs real files from Excel and Google Sheets as test fixtures.

## Decision
Option 4, with option 3 as the fallback if real files show the ZIP part is harder than
expected. The spec reads one sheet of plain values from a fixed template; a full spreadsheet
library would be most of the bundle and most of the CPU for nothing we use.

## Consequences
- Easier: no new package; the reader runs the same on Workers and in Vitest.
- Harder: correctness rests on our tests. Fixtures: files the tests generate themselves, plus at
  least one file saved by Excel (Windows or Mac) and one downloaded from Google Sheets, with fake
  data, committed under `test/fixtures/` (the PO or a volunteer provides them once).
- If a later spec needs richer files (exports with formatting, many sheets), revisit this ADR
  rather than growing the reader.
