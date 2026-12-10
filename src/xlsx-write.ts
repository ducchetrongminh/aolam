import { type Cell, writeZip } from "./xlsx";

// Our `.xlsx` writer (ADR 0016): typed cells (text, number, date), any number of sheets, bold
// header row, optional frozen header and Text-formatted columns. Inline strings only, so no
// shared-strings part; stored ZIP. Used by the import template (spec 003) and the unit export
// (spec 006).

export type Sheet = {
  /** Sheet tab name: 1 to 31 characters, none of `[]:*?/\`. */
  name: string;
  /** Row 1 is the header (bold). An undefined cell, or empty text, writes nothing. */
  rows: (Cell | undefined)[][];
  /** Column widths in characters; default from the header text. */
  widths?: number[];
  /** Freeze row 1 (default true). */
  freeze?: boolean;
  /** Format every column as Text (`@`), so what a user types stays as typed. */
  text?: boolean;
};

// Characters XML 1.0 does not allow (C0 controls other than tab, LF, CR) are dropped: a name is
// typed by a user, and one stray control character makes Excel call the file corrupt.
// biome-ignore lint/suspicious/noControlCharactersInRegex: finding them is the point
const NEEDS_ESC = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff&<>"]/;
const esc = (s: string) =>
  !NEEDS_ESC.test(s) // most cells: one scan, not five
    ? s
    : s
        // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

export const colName = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/**
 * `YYYY-MM-DD` as an Excel serial (1900 system, with Lotus' 1900-02-29: serial 60 is skipped by
 * real dates, so days before 1900-03-01 are one lower). Undefined for a malformed date or one
 * Excel cannot show (before 1900-01-01 or after 9999-12-31).
 */
export function dateToSerial(iso: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d)
    return undefined; // 2023-02-30 and the like
  const serial = t / 86_400_000 + 25569;
  if (serial < 2 || serial > 2958465) return undefined;
  return serial < 61 ? serial - 1 : serial;
}

const ddmmyyyy = (iso: string) => iso.split("-").reverse().join("/");

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";

/** Style indexes in styles.xml: 0 default, 1 Text, 2 Text and bold, 3 bold, 4 date (if used). */
const TEXT = 1;
const TEXT_BOLD = 2;
const BOLD = 3;
const DATE = 4;
const DATE_FMT = 164;

const BAD_SHEET_NAME = /[[\]:*?/\\]/;

function cellXml(cell: Cell | undefined, ref: string, s: string): string {
  if (!cell) return "";
  if (cell.t === "number") {
    if (!Number.isFinite(cell.v)) throw new RangeError(`not a finite number at ${ref}`);
    return `<c r="${ref}"${s}><v>${cell.v}</v></c>`;
  }
  if (cell.t === "date") {
    const serial = dateToSerial(cell.v);
    // A date Excel cannot hold is kept as the text the screens show, not dropped.
    if (serial === undefined) return cellXml({ t: "text", v: ddmmyyyy(cell.v) }, ref, s);
    return `<c r="${ref}" s="${DATE}"><v>${serial}</v></c>`;
  }
  if (cell.v === "") return "";
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${esc(cell.v)}</t></is></c>`;
}

function sheetXml(sheet: Sheet): string {
  const header = sheet.rows[0] ?? [];
  const widths =
    sheet.widths ??
    header.map((c) => Math.max(10, Math.min(40, (c?.t === "text" ? c.v.length : 8) + 4)));
  const colStyle = sheet.text ? TEXT : 0;
  let cols = "";
  for (let i = 0; i < widths.length; i++)
    cols += `<col min="${i + 1}" max="${i + 1}" width="${widths[i]}" customWidth="1"${colStyle ? ` style="${colStyle}"` : ""}/>`;
  const width = Math.max(widths.length, ...sheet.rows.map((r) => r.length));
  const letters = Array.from({ length: width }, (_, i) => colName(i));
  const attr = (n: number) => (n ? ` s="${n}"` : "");
  const headStyle = attr(sheet.text ? TEXT_BOLD : BOLD);
  const bodyStyle = attr(colStyle);
  let body = "";
  for (let r = 0; r < sheet.rows.length; r++) {
    const cells = sheet.rows[r] ?? [];
    const style = r === 0 ? headStyle : bodyStyle;
    const n = r + 1;
    body += `<row r="${n}">`;
    for (let c = 0; c < cells.length; c++) body += cellXml(cells[c], `${letters[c]}${n}`, style);
    body += "</row>";
  }
  const pane =
    sheet.freeze === false
      ? ""
      : `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${NS}" xmlns:r="${R}">${pane}<cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}

function stylesXml(withDate: boolean): string {
  const numFmts = withDate
    ? `<numFmts count="1"><numFmt numFmtId="${DATE_FMT}" formatCode="dd/mm/yyyy"/></numFmts>`
    : "";
  const dateXf = withDate
    ? `<xf numFmtId="${DATE_FMT}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${NS}">${numFmts}<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${withDate ? 5 : 4}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>${dateXf}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

/** An `.xlsx` workbook of the given sheets, in order. */
export function writeWorkbook(sheets: Sheet[]): Uint8Array {
  if (!sheets.length) throw new RangeError("a workbook needs a sheet");
  const names = new Set<string>();
  for (const s of sheets) {
    const key = s.name.toLowerCase();
    if (!s.name || s.name.length > 31 || BAD_SHEET_NAME.test(s.name) || names.has(key))
      throw new RangeError(`bad sheet name: ${s.name}`);
    names.add(key);
  }
  const withDate = sheets.some((s) => s.rows.some((r) => r.some((c) => c?.t === "date")));
  const n = sheets.length;
  const overrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");
  const sheetList = sheets
    .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("");
  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");
  return writeZip([
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${sheetList}</sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG}">${sheetRels}<Relationship Id="rId${n + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })),
    { name: "xl/styles.xml", data: stylesXml(withDate) },
  ]);
}

/** Text cells of a row of strings; "" is an empty cell. */
export const textRow = (values: string[]): (Cell | undefined)[] =>
  values.map((v) => (v === "" ? undefined : { t: "text", v }));
