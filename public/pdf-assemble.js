// Own small PDF writer (spec 013, ADR 0025): one JPEG per page, nothing else. ES module, no
// browser needed, tested in Node. Page size in points follows the image at 150 dpi.

const DPI = 150;
const enc = new TextEncoder();

/** pages: [{ jpeg: Uint8Array, width: px, height: px }] in reading order → PDF bytes. */
export function buildPdf(pages) {
  if (!pages.length) throw new Error("no pages");
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const b = typeof data === "string" ? enc.encode(data) : data;
    parts.push(b);
    length += b.length;
  };
  const obj = (n, ...body) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    for (const b of body) push(b);
    push("\nendobj\n");
  };
  // Objects: 1 catalog, 2 pages, then per page: 3+3i page, 4+3i image, 5+3i content.
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const kids = pages.map((_, i) => `${3 + 3 * i} 0 R`).join(" ");
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  pages.forEach((p, i) => {
    const w = Math.round(((p.width * 72) / DPI) * 100) / 100;
    const h = Math.round(((p.height * 72) / DPI) * 100) / 100;
    const page = 3 + 3 * i;
    obj(
      page,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`,
    );
    obj(
      page + 1,
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      p.jpeg,
      "\nendstream",
    );
    const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    obj(page + 2, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  const count = 3 + 3 * pages.length;
  const xref = length;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let n = 1; n < count; n++) table += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  push(`${table}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const b of parts) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

/** Browser: Blobs/Files of photos, in the order taken → one PDF File. Pages are drawn one at a time. */
export async function photosToPdf(photos, shrink, name = "Giay-to.pdf") {
  const pages = [];
  for (const f of photos) {
    // `shrink` returns a JPEG Blob (image-compress.js `shrinkToJpeg`) and the drawn size.
    const { blob, width, height } = await shrink(f);
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width, height });
  }
  return new File([buildPdf(pages)], name, { type: "application/pdf" });
}
