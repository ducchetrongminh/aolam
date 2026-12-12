# Third-party code shipped to the browser (spec 013 T5, ADR 0025)

Files copied unchanged into `public/vendor/`, served as they are. Update by replacing the files and
the version below.

## pdf.js 6.5.438 (`public/vendor/pdfjs/`)

- Files: `pdf.min.mjs`, `pdf.worker.min.mjs` from the npm package `pdfjs-dist`; licence text in
  `public/vendor/pdfjs/LICENSE`.
- Licence: Apache-2.0 (Mozilla and contributors). Used only on the upload screen, loaded when a PDF
  is chosen, to draw pages of a scanned PDF to a canvas.
- Not shipped: cmaps, standard fonts, wasm decoders (JPEG 2000, JBIG2 scans may not draw; "Nén"
  then keeps the original).
