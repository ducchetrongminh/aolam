# 0020. Generating PDF and Word files for a person's record

- Status: Accepted
- Date: 2026-12-11
- Decider: product owner (accepted 2026-12-12, PR #84)

## Context
Spec 009 sends one A4 page per person as `.pdf` and `.docx`, same content and layout, Vietnamese
text with diacritics, dotted lines, a photo box, bold headings. The app runs on Cloudflare
Workers free plan (ADR 0009): 10 ms CPU per request, 3 MB compressed bundle, no file system, no
headless browser. Constitution VIII: fewest dependencies. ADR 0016 already has a ZIP writer
(`writeZip`, `src/xlsx.ts`) and a small XML-file writer for `.xlsx`; `.docx` is the same kind of
file (a ZIP of XML). The hard part is the PDF: a PDF must **embed the font** for Vietnamese,
since readers do not substitute for the standard 14 fonts' missing diacritics.

## Options
1. **Own small writers, one shared page model.** A pure function turns a record into a list of
   blocks (heading, field line, row of two columns, photo box, signature line). `.docx`: our
   WordprocessingML (document, styles, content types) through `writeZip`; font "Times New
   Roman" (installed with Word; Google Docs substitutes). PDF: our PDF 1.4 writer: one page,
   text with an embedded subset of **Tinos** (OFL licence, metric-compatible with Times New
   Roman, has Vietnamese; font file served as a static asset and cached, not in the bundle),
   a TrueType font program in a `CIDFontType2` with `Identity-H` and `CIDToGIDMap`, glyph widths
   from the font's `hmtx`, `cmap` read at startup of the request; flate through
   `CompressionStream`. Pros: no dependency; both formats from one model, so "same content" is
   testable; about 400 lines. Cons: our code to get right (font tables, PDF cross-reference);
   CPU per file must be measured against 10 ms; layout is simple fixed text only.
2. **`pdf-lib` + `@pdf-lib/fontkit` for the PDF, own `.docx`.** Pros: tested PDF code. Cons:
   about 600 KB more in the bundle, fontkit parsing a full font is likely over 10 ms CPU, two
   dependencies for one page.
3. **HTML page with a print style; the person uses "Print → Save as PDF".** Pros: nothing to
   build. Cons: not a download; poor on phones; layout depends on the browser; no `.docx`.
4. **Cloudflare Browser Rendering or an external PDF service.** Cons: paid or sends children's
   data to a third party (constitution VI); rejected.

## Decision
Option 1, built in two tasks (Word first, then PDF) behind the same page model. The PDF task
begins by measuring CPU for one file on a Worker; if it cannot stay in the free plan's limit
the task stops and comes back to the PO with option 2 or a paid plan (ADR 0009).

## Consequences
- Easier: one place defines the đoàn phả layout; a content test compares the text of the
  `.docx` and `.pdf` with the model.
- Harder: we maintain PDF and font code; fixed layout only (one page, no flowing documents);
  fonts' licence text must ship with the app (OFL).
- Word and PDF use different but metric-compatible fonts; line breaks can differ by a few
  characters on very long values.
- As built (T9): the font subsets (Liberation Serif, Tinos's design, which is installable offline)
  are cut ahead of time by `scripts/build-record-fonts.py` and compiled into the bundle
  (`src/record-fonts.ts`, about 115 KB) rather than served as a static asset, so a request parses
  no font and compresses nothing. Measured in Node: 5 ms CPU cold, 1.6 ms warm for one file, under
  the 10 ms limit. Licence: `docs/operations/fonts-licence.md`.
