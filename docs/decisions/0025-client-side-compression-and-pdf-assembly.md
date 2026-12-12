# 0025. Compress and assemble files in the browser; pdf.js only, own small PDF writer

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #99)

## Context
Spec 013: images are shrunk before upload (levels Gốc / Vừa / Nhỏ, on by default); a scanned PDF can
be compressed (each page drawn, compressed, put back); several photos of paper become one PDF on
the phone. ADR 0018 already compresses feedback images with canvas in `public/feedback.js`. Workers
cannot do this (10 ms CPU, no image library, ADR 0018, 0020). The app has no browser bundler:
client code is plain files in `public/` (constitution VIII: fewest dependencies).

## Options
1. **pdf.js (render pages) + our own PDF writer for JPEG pages.** A PDF whose pages are JPEG
   images needs only a few objects (`/DCTDecode` image per page, page, catalog, cross-reference),
   about 80 lines, unit-testable in Node. pdf.js (Apache-2.0) is used only to draw a scanned PDF
   page to a canvas and to tell scan from text; vendored under `public/vendor/pdfjs/`, loaded only
   on the upload screen and only when a PDF is chosen. Pros: one new dependency, loaded lazily; no
   PDF library to learn for assembling. Cons: pdf.js is large (about 0.4 MB + 1 MB worker) on first
   use; we maintain the writer.
2. **pdf.js + pdf-lib.** Pros: tested assembling, can also copy text pages. Cons: a second library
   (about 0.5 MB) for something 80 lines do; we do not edit existing PDFs.
3. **Ghostscript or qpdf in WebAssembly.** Pros: real PDF optimisation. Cons: several MB, slow and
   memory-hungry on cheap phones (PO: no).
4. **Compress on the Worker.** Cons: no CPU for it; also sends the original over the network first.

## Decision
Option 1.
- Images (`public/image-compress.js`, shared with `feedback.js`, which is refactored to use it):
  Gốc = file unchanged; Vừa = longest side 2000 px, JPEG quality 0.8; Nhỏ = 1280 px, 0.7. EXIF
  orientation applied (`createImageBitmap`), PNG with transparency kept as PNG if the result is not
  smaller. WebP is not used: older iOS cannot decode it, JPEG works everywhere.
- A result is used only if it is smaller than the original; otherwise the original is uploaded.
- PDF: shown as scan if the first pages have almost no text (`getTextContent`); a "Nén" button
  appears for every PDF, on by default only for scans. Pages are drawn one at a time (canvas freed
  between pages) at the level's size; the loss of selectable text is said in the screen text.
- Several photos → one PDF in the order taken, page size from the image, no pdf.js needed.
- Video and any other type: uploaded unchanged.
- The libraries' licences go in `docs/operations/fonts-licence.md`'s sibling file
  `docs/operations/third-party-licences.md`.

## Consequences
- Easier: phones send 300–600 KB instead of 5 MB; one small dependency; writer testable in Node.
- Harder: first use of a PDF downloads pdf.js; very large scans (hundreds of pages) can run out of
  memory on a cheap phone: the screen compresses page by page and shows progress, and the person can
  choose "Gốc" to skip.
- A compressed scan cannot be searched or copied; the choice stays with the person.
