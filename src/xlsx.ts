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
/** Total uncompressed bytes read from one `.xlsx` (ZIP bomb guard; 100 rows need far less). */
export const MAX_UNZIPPED_BYTES = 10 * 1024 * 1024;
/** Rows with a value, header included (spec: at most 100 Đoàn sinh rows per file, PO 08/12/2026). */
export const MAX_ROWS = 101;
/** Compressed bytes handed to the decompressor at a time. */
const INFLATE_PIECE = 8192;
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
    let out = "";
    for await (const chunk of this.chunks(name)) out += chunk;
    return out;
  }

  /**
   * The entry as UTF-8 text, in pieces as it is unzipped, so a reader can stop early (the sheet
   * stops at row 102) without unzipping the rest. Stopping cancels the decompression.
   */
  async *chunks(name: string): AsyncGenerator<string> {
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
    const utf8 = new TextDecoder("utf-8", { fatal: true });
    const decode = (bytes: Uint8Array, stream: boolean) => {
      try {
        return utf8.decode(bytes, { stream });
      } catch {
        throw broken();
      }
    };
    if (e.method === 0) {
      this.take(data.length);
      yield decode(data, false);
      return;
    }
    if (e.method !== 8) throw broken();
    // Fed in small pieces, pulled only when needed: deflate expands at most ~1,032×, so one piece
    // never yields more than ~8 MB before the size check below runs (a whole-file chunk could
    // inflate a ZIP bomb in one go).
    let at = 0;
    const source = new ReadableStream<BufferSource>(
      {
        pull(ctl) {
          if (at >= data.length) return ctl.close();
          ctl.enqueue(data.slice(at, at + INFLATE_PIECE));
          at += INFLATE_PIECE;
        },
      },
      { highWaterMark: 0 },
    );
    const reader = source.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    try {
      for (;;) {
        let r: ReadableStreamReadResult<Uint8Array>;
        try {
          r = await reader.read();
        } catch {
          throw broken();
        }
        if (r.done) break;
        this.take(r.value.length); // stops a ZIP bomb as soon as it passes the limit
        yield decode(r.value, true);
      }
      yield decode(new Uint8Array(0), false);
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  private take(n: number) {
    this.used += n;
    // A file of at most 5 MB that unzips past this is no member list: a ZIP bomb.
    if (this.used > MAX_UNZIPPED_BYTES) throw broken();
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
  if (ref.charCodeAt(0) !== 35) return Object.hasOwn(ENTITIES, ref) ? (ENTITIES[ref] as string) : m; // not "#"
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
  const out: Record<string, string> = Object.create(null);
  // Starts only after a space: a long word without "=" is not retried at each of its letters.
  for (const m of s.matchAll(/(?:^|\s)([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    const key = (m[1] ?? "").replace(/^\w+:/, ""); // drop the namespace prefix
    out[key] = decodeXml(m[3] ?? m[4] ?? "");
  }
  return out;
}

type El = { tag: string; body: string | undefined; start: number; end: number };
const START_RE: Record<string, RegExp> = {};

/** The element `<name …>` (any namespace prefix) starting at or after `from`, or undefined. */
function elementAt(xml: string, name: string, from: number): El | undefined {
  START_RE[name] ??= new RegExp(`<(?:[\\w.-]+:)?${name}(?=[\\s/>])`, "g");
  // One regex per name, shared: `lastIndex` is set before each use, so callers cannot clash.
  const re = START_RE[name];
  re.lastIndex = from;
  const m = re.exec(xml);
  if (!m) return undefined;
  const gt = xml.indexOf(">", m.index);
  if (gt < 0) throw broken();
  if (xml.charCodeAt(gt - 1) === 47)
    // "/": self-closing
    return {
      tag: xml.slice(m.index + m[0].length, gt - 1),
      body: undefined,
      start: m.index,
      end: gt + 1,
    };
  const close = `</${m[0].slice(1)}>`;
  const end = xml.indexOf(close, gt + 1);
  if (end < 0) throw broken();
  return {
    tag: xml.slice(m.index + m[0].length, gt),
    body: xml.slice(gt + 1, end),
    start: m.index,
    end: end + close.length,
  };
}

/**
 * Each `<name …>…</name>` or `<name …/>` element of `xml`, with any namespace prefix, in order.
 * `tag` is the text between the name and `>`, `body` the content (undefined when self-closing).
 * Only `indexOf` scans: linear, no regex backtracking on crafted files. An element that is not
 * closed makes the file broken.
 */
function* elements(xml: string, name: string): Generator<El> {
  let from = 0;
  for (;;) {
    const el = elementAt(xml, name, from);
    if (!el) return;
    from = el.end;
    yield el;
  }
}

const first = (xml: string, name: string) => elementAt(xml, name, 0);

/** The text of a `<si>` or `<is>`: every `<t>`, rich-text runs joined, phonetic runs left out. */
function richText(xml: string): string {
  // Drop the phonetic runs first (one pass), then join the text of every <t> that is left.
  let body = "";
  let from = 0;
  for (const r of elements(xml, "rPh")) {
    body += xml.slice(from, r.start);
    from = r.end;
  }
  body += xml.slice(from);
  let out = "";
  for (const t of elements(body, "t")) out += decodeXml(t.body ?? "");
  return out;
}

// ---- Dates ----

const BUILTIN_DATE_FORMATS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51,
  52, 53, 54, 55, 56, 57, 58,
]);

/** Whether a custom number format shows a date: a d or y outside quotes, brackets and escapes. */
export function isDateFormat(code: string): boolean {
  if (code.length > 255) return false; // Excel's own limit; also bounds the scans below
  const bare = code
    .replace(/"[^"]*"/g, "")
    .replace(/\\./g, "")
    .replace(/\[[^\]]*(?:\]|$)/g, "")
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
  return [...elements(await zip.text(file), "Relationship")].map((r) => attrs(r.tag));
}

/** Highest shared-string index a cell may use (bounds memory: an index makes us build the list). */
const MAX_SHARED = 100_000;
/** Rows of a sheet are cut into pieces of at most this size; a larger single row is broken. */
const MAX_PENDING = 2 * 1024 * 1024;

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
  const wbPr = first(wb, "workbookPr");
  const date1904 = /^(1|true)$/i.test(wbPr ? (attrs(wbPr.tag).date1904 ?? "") : "");
  const sheets = first(wb, "sheets");
  const firstSheet = sheets?.body !== undefined ? first(sheets.body, "sheet") : undefined;
  if (!firstSheet) throw broken();
  const rid = attrs(firstSheet.tag).id;
  const rels = await relationships(zip, wbPath);
  const target = (type: string, fallback: string) => {
    const r = rels.find((x) => x.Type?.endsWith(type));
    return r?.Target ? resolve(wbPath, r.Target) : fallback;
  };
  const sheetRel = rels.find((r) => r.Id === rid);
  if (!sheetRel?.Target) throw broken();
  const sheetPath = resolve(wbPath, sheetRel.Target);
  if (!zip.has(sheetPath)) throw broken();

  // Shared strings are read lazily: a big file stops at row 102 long before using most of them.
  const ssPath = target("/sharedStrings", "xl/sharedStrings.xml");
  const ssText = zip.has(ssPath) ? await zip.text(ssPath) : "";
  const ssIter = elements(ssText, "si");
  const shared: string[] = [];
  const sharedAt = (i: number): string | undefined => {
    if (i >= MAX_SHARED) throw broken(); // 100 rows never need this many strings
    while (shared.length <= i) {
      const next = ssIter.next();
      if (next.done) return undefined;
      shared.push(next.value.body === undefined ? "" : richText(next.value.body));
    }
    return shared[i];
  };

  // Which cell styles (`s` attribute → index into cellXfs) are dates.
  const dateStyles = new Set<number>();
  const stPath = target("/styles", "xl/styles.xml");
  if (zip.has(stPath)) {
    const st = await zip.text(stPath);
    const custom = new Map<number, string>();
    for (const f of elements(st, "numFmt")) {
      const a = attrs(f.tag);
      custom.set(Number(a.numFmtId), a.formatCode ?? "");
    }
    let i = 0;
    for (const x of elements(first(st, "cellXfs")?.body ?? "", "xf")) {
      const id = Number(attrs(x.tag).numFmtId ?? 0);
      const code = custom.get(id);
      if (code !== undefined ? isDateFormat(code) : BUILTIN_DATE_FORMATS.has(id)) dateStyles.add(i);
      i++;
    }
  }

  const rows: Row[] = [];
  let rowNo = 0;
  const readRows = (xml: string) => {
    for (const r of elements(xml, "row")) {
      const n = Number(attr(r.tag, "r"));
      rowNo = Number.isInteger(n) && n > 0 ? n : rowNo + 1;
      if (r.body === undefined) continue;
      const row: Row = { n: rowNo, cells: [] };
      let col = -1;
      for (const c of elements(r.body, "c")) {
        const ref = attr(c.tag, "r");
        col = ref ? colIndex(ref) : col + 1;
        if (col < 0 || col >= MAX_COLS) continue;
        const cell = toCell(
          attr(c.tag, "t"),
          attr(c.tag, "s"),
          c.body ?? "",
          sharedAt,
          dateStyles,
          date1904,
        );
        if (cell) row.cells[col] = cell;
      }
      if (row.cells.some((c) => c && !(c.t === "text" && c.v.trim() === ""))) {
        rows.push(row);
        if (rows.length > MAX_ROWS) throw new FileError("too_many_rows");
      }
    }
  };
  // The sheet is read as it unzips, cut after the last complete row of what has arrived. Each
  // chunk is searched once, with a short tail of the previous text for a tag cut in two; the
  // pieces are joined only at a cut (joining or regex-searching the growing text on every chunk
  // would be quadratic: V8 flattens it each time).
  let parts: string[] = [];
  let size = 0;
  let tail = "";
  for await (const chunk of zip.chunks(sheetPath)) {
    const win = tail + chunk;
    const end = lastRowEnd(win);
    if (end > 0) {
      const all = parts.join("") + chunk;
      const cut = size - tail.length + end;
      readRows(all.slice(0, cut));
      const rest = all.slice(cut);
      parts = [rest];
      size = rest.length;
      tail = rest.slice(-ROW_END_OVERLAP);
    } else {
      parts.push(chunk);
      size += chunk.length;
      tail = win.slice(-ROW_END_OVERLAP);
    }
    if (size > MAX_PENDING) throw broken();
  }
  readRows(parts.join(""));
  return rows;
}

/** A `</row>` end tag, with a namespace prefix of at most 64 characters. */
const ROW_END = /<\/(?:[\w.-]{1,64}:)?row>/g;
/** Longest `</prefix:row>`: a tag cut by a chunk boundary is found again on the next scan. */
const ROW_END_OVERLAP = 72;

/** The index just after the last `</row>` in `xml`, or 0. Forward, linear. */
function lastRowEnd(xml: string): number {
  ROW_END.lastIndex = 0;
  let end = 0;
  for (let m = ROW_END.exec(xml); m; m = ROW_END.exec(xml)) end = m.index + m[0].length;
  return end;
}

function toCell(
  type: string | undefined,
  style: string | undefined,
  body: string,
  sharedAt: (i: number) => string | undefined,
  dateStyles: Set<number>,
  date1904: boolean,
): Cell | undefined {
  const v = first(body, "v")?.body;
  switch (type) {
    case "s": {
      const i = Number(v);
      const s = Number.isInteger(i) && i >= 0 ? sharedAt(i) : undefined;
      return s === undefined ? undefined : { t: "text", v: s };
    }
    case "inlineStr": {
      const is = first(body, "is")?.body;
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

// ---- ZIP writer (`xlsx-write.ts`, test fixtures) ----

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
  // Indexed loop: `for…of` over bytes was most of the export's CPU (spec 006, ADR 0016).
  const t = CRC_TABLE;
  let c = 0xffffffff;
  for (let i = 0, n = b.length; i < n; i++)
    c = (t[(c ^ (b[i] as number)) & 0xff] as number) ^ (c >>> 8);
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
