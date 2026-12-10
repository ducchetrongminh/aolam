import { type Row, readXlsx, writeZip } from "../src/xlsx";

/** Entries of a stored (uncompressed) ZIP, as our writer makes, by name. */
export function unzipStored(b: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = new Map<string, Uint8Array>();
  let o = 0;
  while (v.getUint32(o, true) === 0x04034b50) {
    if (v.getUint16(o + 8, true) !== 0) throw new Error("not stored");
    const size = v.getUint32(o + 18, true);
    const nameLen = v.getUint16(o + 26, true);
    const extra = v.getUint16(o + 28, true);
    const name = new TextDecoder().decode(b.subarray(o + 30, o + 30 + nameLen));
    const start = o + 30 + nameLen + extra;
    out.set(name, b.subarray(start, start + size));
    o = start + size;
  }
  return out;
}

export const partText = (b: Uint8Array, name: string) => {
  const p = unzipStored(b).get(name);
  if (!p) throw new Error(`no part ${name}`);
  return new TextDecoder().decode(p);
};

/** Sheet names in workbook order. */
export const sheetNames = (b: Uint8Array) =>
  [...partText(b, "xl/workbook.xml").matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1]);

/**
 * Rows of the sheet at `index`, read by our real reader (which reads the first sheet): the
 * workbook is rewritten with that sheet listed first.
 */
export async function readSheet(b: Uint8Array, index: number): Promise<Row[]> {
  const parts = unzipStored(b);
  const wb = new TextDecoder().decode(parts.get("xl/workbook.xml"));
  const sheets = [...wb.matchAll(/<sheet [^>]*\/>/g)].map((m) => m[0]);
  const chosen = sheets[index];
  if (!chosen) throw new Error(`no sheet ${index}`);
  const reordered = wb.replace(
    /<sheets>.*<\/sheets>/,
    `<sheets>${[chosen, ...sheets.filter((_, i) => i !== index)].join("")}</sheets>`,
  );
  parts.set("xl/workbook.xml", new TextEncoder().encode(reordered));
  return readXlsx(writeZip([...parts].map(([name, data]) => ({ name, data }))));
}
