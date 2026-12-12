// "Nén" for a PDF (spec 013, ADR 0025): each page is drawn to a canvas, compressed to JPEG and put
// back into a new PDF. pdf.js (vendored, lazy) only draws; the writer is ours. ES module; the
// pure parts run in Node tests.
import { LEVELS, pickSmaller, resizeTo } from "./image-compress.js";
import { buildPdf } from "./pdf-assemble.js";

const SCAN_PAGES = 3; // pages looked at
const SCAN_CHARS = 20; // fewer text characters than this on every one = a scan

/** charCounts: text characters of the first pages. A PDF with almost no text is a scan or a photo. */
export function looksLikeScan(charCounts) {
  const looked = charCounts.slice(0, SCAN_PAGES);
  return looked.length > 0 && looked.every((n) => n < SCAN_CHARS);
}

let lib;
async function pdfjs() {
  const url = "/vendor/pdfjs/pdf.min.mjs"; // a variable: Node tests import this file without pdf.js
  lib ??= import(/* @vite-ignore */ url).then((m) => {
    m.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
    return m;
  });
  return lib;
}

async function open(file) {
  const m = await pdfjs();
  const task = m.getDocument({ data: await file.arrayBuffer() });
  const doc = await task.promise;
  doc.release = () => task.destroy(); // frees the worker and the pages
  return doc;
}

/** True when the first pages carry almost no text. */
export async function isScanPdf(file) {
  const doc = await open(file);
  try {
    const counts = [];
    for (let i = 1; i <= Math.min(SCAN_PAGES, doc.numPages); i++) {
      const page = await doc.getPage(i);
      const t = await page.getTextContent();
      counts.push(t.items.reduce((n, it) => n + (it.str ? it.str.length : 0), 0));
      page.cleanup();
    }
    return looksLikeScan(counts);
  } finally {
    doc.release();
  }
}

const toBlob = (c, q) => new Promise((res) => c.toBlob(res, "image/jpeg", q));

/**
 * Returns the File to upload: the compressed PDF only when smaller, else `file`. Pages one at a
 * time (canvas freed between pages); `onProgress(done, total)` for the screen. Level Gốc = `file`.
 */
export async function compressPdf(file, level, onProgress = () => {}) {
  const spec = LEVELS[level];
  if (!spec) return file;
  const doc = await open(file);
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      onProgress(i - 1, doc.numPages);
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const { width, height } = resizeTo(base.width, base.height, spec.side);
      const viewport = page.getViewport({ scale: width / base.width });
      const c = document.createElement("canvas");
      c.width = Math.round(viewport.width);
      c.height = Math.round(viewport.height);
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport }).promise;
      const blob = await toBlob(c, spec.quality);
      pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: c.width, height: c.height });
      c.width = c.height = 0; // free the bitmap before the next page
      page.cleanup();
    }
    onProgress(doc.numPages, doc.numPages);
    const out = new File([buildPdf(pages)], file.name, { type: "application/pdf" });
    return pickSmaller(file, out);
  } finally {
    doc.release();
  }
}
