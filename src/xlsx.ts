// Minimal `.xlsx` reader and ZIP writer on platform APIs, no dependency (ADR 0013). Reads the first
// sheet's plain values: shared and inline strings, numbers, and dates (a number whose cell style is
// a date format). Anything it does not understand (encrypted, ZIP64, strict OOXML, no sheet) is a
// `broken` file, never a wrong value. Errors are codes, never cell content, so nothing personal can
// reach a log through an error message (spec 003, "Giữ dữ liệu càng ít càng tốt").

export type Cell = { t: "text"; v: string } | { t: "number"; v: number } | { t: "date"; v: string };
/** A row that has at least one value; `n` is its row number in the file (1 = first row). */
export type Row = { n: number; cells: (Cell | undefined)[] };

export class FileError extends Error {
  constructor(
    readonly code: "unsupported" | "xls" | "broken" | "too_big" | "too_many_rows" | "not_utf8",
  ) {
    super(code);
    this.name = "FileError";
  }
}

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Total uncompressed bytes read from one `.xlsx` (ZIP bomb guard). */
export const MAX_UNZIPPED_BYTES = 30 * 1024 * 1024;
/** Rows with a value, header included (spec: at most 100 Đoàn sinh rows per file, PO 08/12/2026). */
export const MAX_ROWS = 101;
/** Columns read per row; the template has 28, cells further right are dropped. */
export const MAX_COLS = 256;

const broken = () => new FileError("broken");

// ---- ZIP ----

type Entry = { method: number; flags: number; compSize: number; size: number; offset: number };

function zipEntries(b: Uint8Array): Map<string, Entry> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // End of central directory: 22 bytes plus a comment of up to 65,535 bytes, at the very end.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw broken();
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw broken(); // ZIP64
  const out = new Map<string, Entry>();
  const names = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) throw broken();
    const nameLen = dv.getUint16(p + 28, true);
    const name = names.decode(b.subarray(p + 46, p + 46 + nameLen));
    out.set(name, {
      flags: dv.getUint16(p + 8, true),
      method: dv.getUint16(p + 10, true),
      compSize: dv.getUint32(p + 20, true),
      size: dv.getUint32(p + 24, true),
      offset: dv.getUint32(p + 42, true),
    });
    p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return out;
}

/** Unzips entries on demand, all of them together limited to `MAX_UNZIPPED_BYTES`. */
class Zip {
  private entries: Map<string, Entry>;
  private used = 0;
  constructor(private b: Uint8Array) {
    this.entries = zipEntries(b);
  }

  has(name: string) {
    return this.entries.has(name);
  }

  async text(name: string): Promise<string> {
    const e = this.entries.get(name);
    if (!e) throw broken();
    if (e.flags & 1) throw broken(); // encrypted entry
    const dv = new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength);
    if (e.offset + 30 > this.b.length || dv.getUint32(e.offset, true) !== 0x04034b50)
      throw broken();
    // Sizes come from the central directory: the local header may hold zeros (data descriptor).
    const start =
      e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
    const data = this.b.subarray(start, start + e.compSize);
    if (data.length !== e.compSize) throw broken();
    let bytes: Uint8Array;
    if (e.method === 0) {
      this.take(data.length);
      bytes = data;
    } else if (e.method === 8) {
      bytes = await this.inflate(data);
    } else throw broken();
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw broken();
    }
  }

  private take(n: number) {
    this.used += n;
    if (this.used > MAX_UNZIPPED_BYTES) throw new FileError("too_big");
  }

  private async inflate(data: Uint8Array): Promise<Uint8Array> {
    const reader = new Blob([data as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"))
      .getReader();
    const parts: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        this.take(value.length); // stops a ZIP bomb as soon as it passes the limit
        parts.push(value);
        total += value.length;
      }
    } catch (e) {
      await reader.cancel().catch(() => {});
      throw e instanceof FileError ? e : broken();
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const part of parts) {
      out.set(part, o);
      o += part.length;
    }
    return out;
  }
}

// ---- XML (only the few shapes SpreadsheetML uses; Workers has no DOMParser) ----

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Decodes XML character references and SpreadsheetML's `_xHHHH_` escapes. */
export function decodeXml(s: string): string {
  if (!s.includes("&") && !s.includes("_x")) return s;
  // One pass: XML references first in the string order, `_xHHHH_` escapes in the same scan.
  return s.replace(XML_ESCAPES, decodeOne);
}
const XML_ESCAPES = /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);|_x([0-9a-f]{4})_/gi;
function decodeOne(m: string, ref: string | undefined, hex: string | undefined): string {
  if (hex) return String.fromCharCode(parseInt(hex, 16));
  if (!ref) return m;
  if (ref.charCodeAt(0) !== 35) return ENTITIES[ref] ?? m; // not "#"
  const cp =
    ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
  return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
}

const ATTR_RE: Record<string, RegExp> = {};
/** One attribute of a tag (faster than `attrs` for the thousands of cells of a sheet). */
function attr(s: string, name: string): string | undefined {
  ATTR_RE[name] ??= new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
  const m = ATTR_RE[name].exec(s);
  return m ? decodeXml(m[1] ?? m[2] ?? "") : undefined;
}

function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    const key = (m[1] ?? "").replace(/^\w+:/, ""); // drop the namespace prefix
    out[key] = decodeXml(m[3] ?? m[4] ?? "");
  }
  return out;
}

/** The text of a `<si>` or `<is>`: every `<t>`, rich-text runs joined, phonetic runs left out. */
function richText(xml: string): string {
  const simple = /^<t(?:\s[^>]*)?>([^<]*)<\/t>$/.exec(xml);
  if (simple) return decodeXml(simple[1] ?? "");
  const body = xml.replace(/<(\w+:)?rPh\b[\s\S]*?<\/(\w+:)?rPh>/g, "");
  let out = "";
  for (const m of body.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g))
    out += decodeXml(m[1] ?? "");
  return out;
}

// ---- Dates ----

const BUILTIN_DATE_FORMATS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51,
  52, 53, 54, 55, 56, 57, 58,
]);

/** Whether a custom number format shows a date: a d or y outside quotes, brackets and escapes. */
export function isDateFormat(code: string): boolean {
  const bare = code
    .replace(/"[^"]*"/g, "")
    .replace(/\\./g, "")
    .replace(/\[[^\]]*\]/g, "")
    .split(";")[0];
  return /[dy]/i.test(bare ?? "");
}

/** An Excel date serial as `YYYY-MM-DD` (time of day dropped), in the 1900 or 1904 system. */
export function serialToDate(serial: number, date1904: boolean): string | undefined {
  if (!Number.isFinite(serial) || serial < 0) return undefined;
  const days = Math.floor(serial);
  // 1900 system: day 1 is 1900-01-01 and day 60 is Lotus' 1900-02-29, which never existed.
  // Days since 1970-01-01 of the serial's day.
  let z: number;
  if (date1904) z = days - 24107;
  else if (days >= 61) z = days - 25569;
  else if (days === 60) return undefined;
  else z = days - 25568;
  // Civil date from a day count (H. Hinnant's algorithm): no Date object per cell.
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  if (y > 9999) return undefined;
  return `${y}-${m < 10 ? "0" : ""}${m}-${d < 10 ? "0" : ""}${d}`;
}

// ---- Workbook ----

const colIndex = (ref: string) => {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

function resolve(base: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

const relsOf = (path: string) => {
  const i = path.lastIndexOf("/");
  return `${path.slice(0, i + 1)}_rels/${path.slice(i + 1)}.rels`;
};

async function relationships(zip: Zip, path: string) {
  const file = relsOf(path);
  if (!zip.has(file)) return [];
  return [...(await zip.text(file)).matchAll(/<(?:\w+:)?Relationship\b([^>]*)\/?>/g)].map((m) =>
    attrs(m[1] ?? ""),
  );
}

/** Reads the first sheet of an `.xlsx` file into rows that have at least one value. */
export async function readXlsx(bytes: Uint8Array): Promise<Row[]> {
  const zip = new Zip(bytes);
  // Transitional OOXML only; strict OOXML uses other relationship types and is refused.
  const doc = (await relationships(zip, "")).find((r) =>
    r.Type?.endsWith("/officeDocument/2006/relationships/officeDocument"),
  );
  const wbPath = doc?.Target ? resolve("", doc.Target) : "xl/workbook.xml";
  if (!zip.has(wbPath)) throw broken();
  const wb = await zip.text(wbPath);
  const date1904 = /<(?:\w+:)?workbookPr\b[^>]*\bdate1904\s*=\s*["'](1|true)["']/i.test(wb);
  const firstSheet = /<(?:\w+:)?sheet\b([^>]*)\/?>/.exec(wb);
  if (!firstSheet) throw broken();
  const rid = attrs(firstSheet[1] ?? "").id;
  const rels = await relationships(zip, wbPath);
  const sheetRel = rels.find((r) => r.Id === rid);
  if (!sheetRel?.Target) throw broken();
  const sheetPath = resolve(wbPath, sheetRel.Target);

  const shared: string[] = [];
  const ssRel = rels.find((r) => r.Type?.endsWith("/sharedStrings"));
  const ssPath = ssRel?.Target ? resolve(wbPath, ssRel.Target) : "xl/sharedStrings.xml";
  if (zip.has(ssPath))
    for (const m of (await zip.text(ssPath)).matchAll(
      /<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\s*\/>/g,
    ))
      shared.push(richText(m[1] ?? ""));

  // Which cell styles (`s` attribute → index into cellXfs) are dates.
  const dateStyles = new Set<number>();
  const stRel = rels.find((r) => r.Type?.endsWith("/styles"));
  const stPath = stRel?.Target ? resolve(wbPath, stRel.Target) : "xl/styles.xml";
  if (zip.has(stPath)) {
    const st = await zip.text(stPath);
    const custom = new Map<number, string>();
    for (const m of st.matchAll(/<(?:\w+:)?numFmt\b([^>]*)\/?>/g)) {
      const a = attrs(m[1] ?? "");
      custom.set(Number(a.numFmtId), a.formatCode ?? "");
    }
    const xfs = /<(?:\w+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(st)?.[1] ?? "";
    [...xfs.matchAll(/<(?:\w+:)?xf\b([^>]*?)\/?>/g)].forEach((m, i) => {
      const id = Number(attrs(m[1] ?? "").numFmtId ?? 0);
      const code = custom.get(id);
      if (code !== undefined ? isDateFormat(code) : BUILTIN_DATE_FORMATS.has(id)) dateStyles.add(i);
    });
  }

  if (!zip.has(sheetPath)) throw broken();
  const sheet = await zip.text(sheetPath);
  const rows: Row[] = [];
  let current: Row | undefined;
  let rowNo = 0;
  let col = -1;
  const flush = () => {
    if (current?.cells.some((c) => c && !(c.t === "text" && c.v.trim() === ""))) {
      rows.push(current);
      if (rows.length > MAX_ROWS) throw new FileError("too_many_rows");
    }
    current = undefined;
  };
  const tags =
    /<(?:\w+:)?row\b([^>]*?)(\/?)>|<\/(?:\w+:)?row>|<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  for (const m of sheet.matchAll(tags)) {
    if (m[0].startsWith("</")) {
      flush();
    } else if (m[1] !== undefined) {
      flush();
      const r = Number(attr(m[1], "r"));
      rowNo = Number.isInteger(r) && r > 0 ? r : rowNo + 1;
      col = -1;
      current = m[2] === "/" ? undefined : { n: rowNo, cells: [] };
    } else if (current) {
      const tag = m[3] ?? "";
      const ref = attr(tag, "r");
      col = ref ? colIndex(ref) : col + 1;
      if (col < 0 || col >= MAX_COLS) continue;
      const cell = toCell(attr(tag, "t"), attr(tag, "s"), m[4] ?? "", shared, dateStyles, date1904);
      if (cell) current.cells[col] = cell;
    }
  }
  flush();
  return rows;
}

function toCell(
  type: string | undefined,
  style: string | undefined,
  body: string,
  shared: string[],
  dateStyles: Set<number>,
  date1904: boolean,
): Cell | undefined {
  const v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body)?.[1];
  switch (type) {
    case "s": {
      const s = shared[Number(v)];
      return s === undefined ? undefined : { t: "text", v: s };
    }
    case "inlineStr": {
      const is = /<(?:\w+:)?is\b[^>]*>([\s\S]*?)<\/(?:\w+:)?is>/.exec(body)?.[1];
      return is === undefined ? undefined : { t: "text", v: richText(is) };
    }
    case "str":
    case "e":
      return v === undefined ? undefined : { t: "text", v: decodeXml(v) };
    case "b":
      return v === undefined ? undefined : { t: "text", v: v === "1" ? "TRUE" : "FALSE" };
    case "d": {
      const d = v && /^\d{4}-\d{2}-\d{2}/.exec(decodeXml(v))?.[0];
      return d ? { t: "date", v: d } : undefined;
    }
    default: {
      if (v === undefined || v.trim() === "") return undefined;
      const n = Number(v);
      if (!Number.isFinite(n)) return undefined;
      if (dateStyles.has(Number(style ?? 0))) {
        const d = serialToDate(n, date1904);
        return d ? { t: "date", v: d } : { t: "number", v: n };
      }
      return { t: "number", v: n };
    }
  }
}

// ---- ZIP writer (the import template, spec 003; test fixtures) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = (CRC_TABLE[(c ^ x) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A ZIP archive of the given files, stored without compression (small files, simple code). */
export function writeZip(files: { name: string; data: Uint8Array | string }[]): Uint8Array {
  const enc = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const head = new Uint8Array(30 + name.length);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x0800, true); // UTF-8 names
    h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true);
    head.set(name, 30);
    const cd = new Uint8Array(46 + name.length);
    const d = new DataView(cd.buffer);
    d.setUint32(0, 0x02014b50, true);
    d.setUint16(4, 20, true);
    d.setUint16(6, 20, true);
    d.setUint16(8, 0x0800, true);
    d.setUint32(16, crc, true);
    d.setUint32(20, data.length, true);
    d.setUint32(24, data.length, true);
    d.setUint16(28, name.length, true);
    d.setUint32(42, offset, true);
    cd.set(name, 46);
    local.push(head, data);
    central.push(cd);
    offset += head.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true);
  e.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let o = 0;
  for (const part of [...local, ...central, end]) {
    out.set(part, o);
    o += part.length;
  }
  return out;
}
