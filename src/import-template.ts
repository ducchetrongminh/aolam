import { IMPORT_COLUMNS } from "./import-rows";
import { writeZip } from "./xlsx";

// The import template (spec 003, "File mẫu"): sheet "Đoàn sinh" with the column names in row 1,
// every column in Text format so `2012` stays `2012` and a phone keeps its leading 0 (AC Y3), and
// sheet "Hướng dẫn" with what each column takes and the unit's current Đoàn. Built per request by
// our own ZIP writer (ADR 0013); inline strings only, so no shared-strings part.

// Characters XML 1.0 does not allow (C0 controls other than tab, LF, CR) are dropped: a Đoàn name
// is typed by a user, and one stray control character makes Excel call the file corrupt.
const esc = (s: string) =>
  s
    // biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const colName = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";

/** Style indexes in styles.xml: 0 default, 1 Text (`@`), 2 Text and bold, 3 bold. */
const TEXT = 1;
const TEXT_BOLD = 2;
const BOLD = 3;

function sheetXml(
  rows: string[][],
  opts: { styleRow1: number; colStyle?: number; widths: number[]; freeze?: boolean },
) {
  const cols = opts.widths
    .map(
      (w, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${opts.colStyle ? ` style="${opts.colStyle}"` : ""}/>`,
    )
    .join("");
  const body = rows
    .map((cells, r) => {
      const style = r === 0 ? opts.styleRow1 : (opts.colStyle ?? 0);
      const cs = cells
        .map((v, c) =>
          v === ""
            ? ""
            : `<c r="${colName(c)}${r + 1}" t="inlineStr"${style ? ` s="${style}"` : ""}><is><t xml:space="preserve">${esc(v)}</t></is></c>`,
        )
        .join("");
      return `<row r="${r + 1}">${cs}</row>`;
    })
    .join("");
  const pane = opts.freeze
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${NS}" xmlns:r="${R}">${pane}<cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}

/** The template `.xlsx`, listing `troopNames` (the unit's Đoàn) on the instructions sheet. */
export function importTemplate(troopNames: string[]): Uint8Array {
  const headers = IMPORT_COLUMNS.map((c) => c.header);
  const data = sheetXml([headers], {
    styleRow1: TEXT_BOLD,
    colStyle: TEXT,
    widths: headers.map((h) => Math.max(12, Math.min(30, h.length + 4))),
    freeze: true,
  });
  const guide: string[][] = [
    ["Cột", "Bắt buộc", "Cách ghi"],
    ...IMPORT_COLUMNS.map((c) => [c.header, c.required ? "Có" : "Không", c.help]),
    [],
    ["Mỗi dòng ở trang “Đoàn sinh” là một Đoàn sinh; tối đa 100 dòng mỗi file."],
    ["Có thể thêm cột khác (vd. địa chỉ): ứng dụng bỏ qua, không lưu."],
    ["Người đã có trong ứng dụng (cùng họ tên và ngày sinh) sẽ được bỏ qua."],
    [
      "Dùng Google Sheets: mở file này bằng Google Sheets, điền, rồi chọn Tệp → Tải xuống → .xlsx hoặc .csv.",
    ],
    ...(troopNames.length ? [[], ["Các Đoàn của đơn vị:"], ...troopNames.map((n) => [n])] : []),
  ];
  const help = sheetXml(guide, { styleRow1: BOLD, widths: [30, 10, 70] });
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return writeZip([
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="Đoàn sinh" sheetId="1" r:id="rId1"/><sheet name="Hướng dẫn" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "xl/worksheets/sheet1.xml", data },
    { name: "xl/worksheets/sheet2.xml", data: help },
    { name: "xl/styles.xml", data: styles },
  ]);
}
