import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readCsv } from "../src/csv";
import { FILE_ERROR_TEXT, readTable } from "../src/import-file";
import {
  type Cell,
  crc32,
  decodeXml,
  FileError,
  isDateFormat,
  type Row,
  readXlsx,
  serialToDate,
  writeZip,
} from "../src/xlsx";

// Spec 003 T1 (plan 003, layer 1): files → rows of typed cells. Fake data only. The real-writer
// files in test/fixtures/ are built by make-fixtures.py (openpyxl, LibreOffice).

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));
const text = (v: string): Cell => ({ t: "text", v });
const num = (v: number): Cell => ({ t: "number", v });
const date = (v: string): Cell => ({ t: "date", v });
const enc = (s: string) => new TextEncoder().encode(s);

async function code(p: Promise<unknown> | (() => unknown)): Promise<string> {
  try {
    await (typeof p === "function" ? p() : p);
  } catch (e) {
    if (e instanceof FileError) return e.code;
    throw e;
  }
  return "ok";
}

// ---- hand-made workbooks ----

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const RNS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function workbook(opts: {
  sheet: string;
  shared?: string[];
  styles?: string;
  date1904?: boolean;
}): { name: string; data: string }[] {
  const files = [
    {
      name: "[Content_Types].xml",
      data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    },
    {
      name: "_rels/.rels",
      data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data: `<workbook ${NS} ${RNS}>${opts.date1904 ? '<workbookPr date1904="1"/>' : ""}<sheets><sheet name="Đoàn sinh" sheetId="1" r:id="rId1"/><sheet name="Khác" sheetId="2" r:id="rId9"/></sheets></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="${REL}/worksheet" Target="worksheets/other.xml"/><Relationship Id="rId1" Type="${REL}/worksheet" Target="/xl/worksheets/first.xml"/><Relationship Id="rId2" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: "xl/worksheets/first.xml",
      data: `<worksheet ${NS}><sheetData>${opts.sheet}</sheetData></worksheet>`,
    },
    {
      name: "xl/worksheets/other.xml",
      data: `<worksheet ${NS}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>sai trang</t></is></c></row></sheetData></worksheet>`,
    },
  ];
  if (opts.shared)
    files.push({
      name: "xl/sharedStrings.xml",
      data: `<sst ${NS}>${opts.shared.map((s) => `<si>${s}</si>`).join("")}</sst>`,
    });
  files.push({
    name: "xl/styles.xml",
    data:
      opts.styles ??
      `<styleSheet ${NS}><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;Năm&quot; 0"/></numFmts><cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="49"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
  });
  return files;
}

const xlsx = (opts: Parameters<typeof workbook>[0]) => writeZip(workbook(opts));

/** A ZIP whose entries are deflated, optionally with zeros in the local headers (data descriptor). */
async function deflatedZip(files: { name: string; data: Uint8Array }[], descriptor = false) {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const comp = new Uint8Array(
      await new Response(
        new Blob([f.data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw")),
      ).arrayBuffer(),
    );
    const name = enc(f.name);
    const crc = crc32(f.data);
    const head = new Uint8Array(30 + name.length);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(6, descriptor ? 0x0808 : 0x0800, true);
    h.setUint16(8, 8, true);
    if (!descriptor) {
      h.setUint32(14, crc, true);
      h.setUint32(18, comp.length, true);
      h.setUint32(22, f.data.length, true);
    }
    h.setUint16(26, name.length, true);
    head.set(name, 30);
    const cd = new Uint8Array(46 + name.length);
    const d = new DataView(cd.buffer);
    d.setUint32(0, 0x02014b50, true);
    d.setUint16(8, descriptor ? 0x0808 : 0x0800, true);
    d.setUint16(10, 8, true);
    d.setUint32(16, crc, true);
    d.setUint32(20, comp.length, true);
    d.setUint32(24, f.data.length, true);
    d.setUint16(28, name.length, true);
    d.setUint32(42, offset, true);
    cd.set(name, 46);
    parts.push(head, comp);
    central.push(cd);
    offset += head.length + comp.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...parts, ...central, end] as BlobPart[]).arrayBuffer());
}

const rowsOf = (rows: Row[]) => rows.map((r) => [r.n, ...Array.from(r.cells, (c) => c ?? null)]);

// ---- tests ----

describe("real files (openpyxl, LibreOffice): F3, Y2, R7", () => {
  // Same workbook from two writers: the reader must give the same rows.
  const expected = [
    [
      1,
      ...[
        "Họ và tên",
        "Pháp danh",
        "Ngày sinh",
        "Giới tính",
        "Đoàn",
        "Đội / Chúng / Đàn",
        "Ngày gia nhập",
        "Số điện thoại phụ huynh",
        "Địa chỉ",
      ].map(text),
    ],
    [
      2,
      text("Nguyễn Văn An"),
      text("Minh Tâm"),
      date("2012-08-15"),
      text("Nam"),
      text("Oanh Vũ Nam"),
      text("Đàn Hoa"),
      num(2019),
      num(912345678),
      text("12 Đường Giả"),
    ],
    [
      3,
      text("Trần Thị Hoà"),
      null,
      text("2011"),
      text("nữ"),
      text("Oanh Vũ Nữ"),
      null,
      text("15/08/2020"),
      text("0912 345 678"),
    ],
    [
      5,
      text("Lê Minh Đức"),
      null,
      date("2013-01-02"),
      text("NAM"),
      text("oanh vũ nam"),
      null,
      date("1905-07-04"),
      text("+84912345678"),
    ],
    [6, text('Phạm "Bé" Na; & <Lan>'), null, date("2014-02-03"), text("Nữ"), text("Oanh Vũ Nữ")],
  ];

  for (const file of ["openpyxl.xlsx", "libreoffice.xlsx"])
    it(`reads the first sheet of ${file}`, async () => {
      const rows = rowsOf(await readTable(file, fixture(file)));
      // Writers differ in trailing empty cells; compare without them.
      const trim = (r: unknown[]) => {
        const out = [...r];
        while (out.length && out[out.length - 1] === null) out.pop();
        return out;
      };
      expect(rows.map(trim)).toEqual(expected.map(trim));
    });
});

describe("xlsx details: Y2", () => {
  it("shared and inline strings, rich text, escapes, numbers, date styles", async () => {
    const rows = await readXlsx(
      xlsx({
        shared: [
          "<t>Hòa</t>",
          '<r><rPr><b/></rPr><t xml:space="preserve">Lê </t></r><r><t>Na</t></r><rPh><t>x</t></rPh>',
          "<t>A_x000D_B &amp;amp; &#7889;</t>",
        ],
        sheet:
          '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="inlineStr"><is><t>Đức</t></is></c></row>' +
          '<row r="2"><c r="A2"><v>2012</v></c><c r="B2" s="1"><v>41136</v></c><c r="C2" s="2"><v>41136.75</v></c><c r="D2" s="3"><v>2012</v></c><c r="E2" s="4"><v>2012</v></c></row>' +
          '<row r="3"><c r="A3" t="b"><v>1</v></c><c r="B3" t="str"><f>A1</f><v>Hòa</v></c><c r="C3" t="e"><v>#N/A</v></c><c r="D3" t="d"><v>2012-08-15T00:00:00</v></c><c r="Z3" s="1"><v>1907</v></c></row>',
      }),
    );
    expect(rowsOf(rows)).toEqual([
      [1, text("Hòa"), text("Lê Na"), text("A\rB &amp; ố"), text("Đức")],
      // 2012 in a General, Text or "Năm" 0 cell is a number; in a date cell it is a date.
      [2, num(2012), date("2012-08-15"), date("2012-08-15"), num(2012), num(2012)],
      [
        3,
        text("TRUE"),
        text("Hòa"),
        text("#N/A"),
        date("2012-08-15"),
        ...Array(21).fill(null),
        date("1905-03-21"),
      ],
    ]);
  });

  it("empty <si/> and self-closing <t/> keep every shared string in place", async () => {
    const withShared = await readXlsx(
      xlsx({
        sheet:
          '<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"><v>2</v></c><c r="C1" t="s"><v>3</v></c><c r="D1" t="s"><v>0</v></c></row>',
        shared: [
          "</si><si/><si><t>A</t>",
          '<r><t xml:space="preserve"/></r><r><t>X</t></r>',
          "<t/>B<t>C</t>",
        ].map((s) => s),
      }),
    );
    // shared[] = "" (<si></si>), "" (<si/>), "A", "X", "C"
    expect(rowsOf(withShared)).toEqual([[1, text(""), text("A"), text("X"), text("")]]);
  });

  it("cells without references follow each other; rows without numbers count up", async () => {
    const rows = await readXlsx(
      xlsx({
        sheet:
          '<row><c t="inlineStr"><is><t>a</t></is></c><c><v>1</v></c></row><row/><row><c r="C3"><v>2</v></c></row>',
      }),
    );
    expect(rowsOf(rows)).toEqual([
      [1, text("a"), num(1)],
      [3, null, null, num(2)],
    ]);
  });

  it("the 1904 date system", async () => {
    const rows = await readXlsx(
      xlsx({ date1904: true, sheet: '<row r="1"><c r="A1" s="1"><v>39674</v></c></row>' }),
    );
    expect(rows[0]?.cells[0]).toEqual(date("2012-08-15"));
  });

  it("rows that hold only blanks are skipped (R7)", async () => {
    const rows = await readXlsx(
      xlsx({
        sheet:
          '<row r="1"><c r="A1" t="inlineStr"><is><t>   </t></is></c><c r="B1"/></row><row r="2"><c r="A2"><v>1</v></c></row>',
      }),
    );
    expect(rows.map((r) => r.n)).toEqual([2]);
  });

  it("deflated entries, also with a data descriptor (zero sizes in the local header)", async () => {
    const files = workbook({
      sheet: '<row r="1"><c r="A1" t="inlineStr"><is><t>Đàn</t></is></c></row>',
    }).map((f) => ({
      name: f.name,
      data: enc(f.data),
    }));
    for (const descriptor of [false, true]) {
      const rows = await readXlsx(await deflatedZip(files, descriptor));
      expect(rows[0]?.cells[0]).toEqual(text("Đàn"));
    }
  });
});

describe("row limits: F5, F6", () => {
  const sheet = (filled: number, empty = 0) => {
    let s = "";
    for (let i = 1; i <= empty; i++) s += `<row r="${i}"/>`;
    for (let i = 1; i <= filled; i++)
      s += `<row r="${empty + i}"><c r="A${empty + i}"><v>${i}</v></c></row>`;
    return s;
  };

  it("1,000 empty rows and 50 rows with data are read (F6)", async () => {
    expect(await readXlsx(xlsx({ sheet: sheet(51, 1000) }))).toHaveLength(51);
  });

  it("header plus 100 rows is the most (F5; PO, 08/12/2026)", async () => {
    expect(await readXlsx(xlsx({ sheet: sheet(101) }))).toHaveLength(101);
    expect(await readXlsx(xlsx({ sheet: sheet(101, 1000) }))).toHaveLength(101);
    expect(await code(readXlsx(xlsx({ sheet: sheet(102) })))).toBe("too_many_rows");
    const csv = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`).join("\n\n");
    expect(readCsv(enc(csv(101)))).toHaveLength(101);
    expect(await code(() => readCsv(enc(csv(102))))).toBe("too_many_rows");
    expect(FILE_ERROR_TEXT.too_many_rows).toContain("100");
  });
});

describe("bad files: F5", () => {
  it("by type: .xls, .pdf, no extension", async () => {
    expect(await code(readTable("danh-ba.xls", fixture("openpyxl.xlsx")))).toBe("xls");
    expect(await code(readTable("danh-ba.XLS", enc("x")))).toBe("xls");
    expect(await code(readTable("danh-ba.pdf", enc("%PDF-1.4")))).toBe("unsupported");
    expect(await code(readTable("danh-ba.ods", fixture("openpyxl.xlsx")))).toBe("unsupported");
    expect(await code(readTable("danh-ba", enc("a,b")))).toBe("unsupported");
    expect(await readTable("Danh Ba.XLSX", fixture("openpyxl.xlsx"))).toHaveLength(5);
  });

  it("broken: not a ZIP, truncated, password-protected, no workbook, unknown compression", async () => {
    const good = fixture("libreoffice.xlsx");
    expect(await code(readTable("a.xlsx", enc("not a zip")))).toBe("broken");
    expect(await code(readTable("a.xlsx", good.subarray(0, good.length - 40)))).toBe("broken");
    expect(await code(readTable("a.xlsx", good.subarray(0, 2000)))).toBe("broken");
    const ole = new Uint8Array(600);
    ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(await code(readTable("a.xlsx", ole))).toBe("broken");
    expect(await code(readTable("a.xlsx", writeZip([{ name: "hello.txt", data: "x" }])))).toBe(
      "broken",
    );
    const odd = writeZip(workbook({ sheet: "" }));
    // Mark every entry as encrypted in the central directory.
    const dv = new DataView(odd.buffer);
    for (let i = 0; i < odd.length - 4; i++)
      if (dv.getUint32(i, true) === 0x02014b50) dv.setUint16(i + 8, 1, true);
    expect(await code(readTable("a.xlsx", odd))).toBe("broken");
    const corrupt = await deflatedZip([{ name: "_rels/.rels", data: enc("x".repeat(500)) }]);
    corrupt.fill(0xff, 50, 70); // garbage inside the deflate stream
    expect(await code(readXlsx(corrupt))).toBe("broken");
  });

  it("over 5 MB is refused before reading", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    expect(await code(readTable("a.xlsx", big))).toBe("too_big");
    expect(await code(readTable("a.csv", big))).toBe("too_big");
  });

  it("a ZIP bomb is broken: in the sheet (2 MB without a row end) and elsewhere (30 MB unzipped)", async () => {
    for (const target of ["xl/worksheets/first.xml", "xl/sharedStrings.xml"]) {
      const files = workbook({
        sheet: '<row r="1"><c r="A1" t="s"><v>0</v></c></row>',
        shared: ["<t>a</t>"],
      }).map((f) => ({ name: f.name, data: enc(f.data) }));
      const f = files.find((x) => x.name === target);
      if (f) f.data = new Uint8Array(40 * 1024 * 1024).fill(0x20); // 40 MB of spaces
      const bomb = await deflatedZip(files);
      expect(bomb.length).toBeLessThan(5 * 1024 * 1024);
      expect(await code(readTable("bom.xlsx", bomb))).toBe("broken");
    }
  });

  it("a big real-sized file stops at row 102 without reading the rest (F5)", async () => {
    let sheet = "";
    for (let i = 1; i <= 20000; i++)
      sheet += `<row r="${i}"><c r="A${i}" t="inlineStr"><is><t>Nguyễn Văn Giả ${i}</t></is></c><c r="B${i}" s="1"><v>41136</v></c></row>`;
    const file = await deflatedZip(
      workbook({ sheet }).map((f) => ({ name: f.name, data: enc(f.data) })),
    );
    const t0 = performance.now();
    expect(await code(readTable("lon.xlsx", file))).toBe("too_many_rows");
    expect(performance.now() - t0).toBeLessThan(200); // reads ~100 rows, not 20,000
  });

  it("unclosed elements are broken, not read wrongly", async () => {
    expect(await code(readXlsx(xlsx({ sheet: '<row r="1"><c r="A1"><v>1</v>' })))).toBe("broken");
    expect(
      await code(
        readXlsx(
          xlsx({ sheet: '<row r="1"><c r="A1" t="s"><v>0</v></c></row>', shared: ["<t>a"] }),
        ),
      ),
    ).toBe("broken");
  });

  it("every code has a Vietnamese message; .xls says to save as .xlsx", () => {
    for (const c of [
      "unsupported",
      "xls",
      "broken",
      "too_big",
      "too_many_rows",
      "not_utf8",
    ] as const)
      expect(FILE_ERROR_TEXT[c].length).toBeGreaterThan(10);
    expect(FILE_ERROR_TEXT.xls).toContain(".xlsx");
    expect(FILE_ERROR_TEXT.not_utf8).toContain("CSV UTF-8");
  });
});

describe("csv: F3, F4", () => {
  const rows = (s: string | Uint8Array) => rowsOf(readCsv(typeof s === "string" ? enc(s) : s));

  it("commas, with and without BOM, accents kept", () => {
    const body = "Họ và tên,Ngày sinh\r\nNguyễn Thị Hòa,15/08/2012\r\n";
    const want = [
      [1, text("Họ và tên"), text("Ngày sinh")],
      [2, text("Nguyễn Thị Hòa"), text("15/08/2012")],
    ];
    expect(rows(body)).toEqual(want);
    expect(rows(new Uint8Array([0xef, 0xbb, 0xbf, ...enc(body)]))).toEqual(want);
  });

  it("semicolons (Excel in Vietnamese or European locales)", () => {
    expect(rows("Họ và tên;Đoàn\nAn, Bình;Oanh Vũ Nam")).toEqual([
      [1, text("Họ và tên"), text("Đoàn")],
      [2, text("An, Bình"), text("Oanh Vũ Nam")],
    ]);
  });

  it("quotes, doubled quotes, line breaks inside quotes, empty lines, CR only", () => {
    expect(rows('a,"b ""c"", d"\n"x\ny",z\n\n,\r1,2')).toEqual([
      [1, text("a"), text('b "c", d')],
      [2, text("x\ny"), text("z")],
      [5, text("1"), text("2")],
    ]);
    // A separator inside quotes in the first line does not decide the separator.
    expect(rows('"a;b;c",d\n1,2')[0]).toEqual([1, text("a;b;c"), text("d")]);
  });

  it("an opening quote that is never closed makes the file broken (rows would vanish)", async () => {
    expect(await code(() => readCsv(enc('a,b\n"x,y\n1,2\n3,4')))).toBe("broken");
  });

  it("many empty lines and 50 data rows (F6)", () => {
    const body = `Họ và tên\n${",\n".repeat(1000)}${Array.from({ length: 50 }, (_, i) => `Giả ${i}`).join("\n")}`;
    expect(readCsv(enc(body))).toHaveLength(51);
  });

  it("not UTF-8 → not_utf8 (F4)", async () => {
    expect(await code(() => readCsv(fixture("windows-1258.csv")))).toBe("not_utf8");
    expect(await code(readTable("a.csv", fixture("windows-1258.csv")))).toBe("not_utf8");
    expect(await code(() => readCsv(new Uint8Array([0xff, 0xfe, 0x41, 0x00])))).toBe("not_utf8");
  });
});

describe("helpers", () => {
  it("isDateFormat", () => {
    for (const f of ["dd/mm/yyyy", "d-mmm-yy", "[$-42A]dd/mm/yyyy", "yyyy-mm-dd;@", "[h]:mm dd"])
      expect(isDateFormat(f)).toBe(true);
    for (const f of ["General", "0", "0.00", '"Năm" 0', "@", "[Red]0", "\\d0"])
      expect(isDateFormat(f)).toBe(false);
  });

  it("serialToDate", () => {
    expect(serialToDate(41136, false)).toBe("2012-08-15");
    expect(serialToDate(1, false)).toBe("1900-01-01");
    expect(serialToDate(59, false)).toBe("1900-02-28");
    expect(serialToDate(60, false)).toBeUndefined();
    expect(serialToDate(61, false)).toBe("1900-03-01");
    expect(serialToDate(0, true)).toBe("1904-01-01");
    expect(serialToDate(-1, false)).toBeUndefined();
  });

  it("decodeXml", () => {
    expect(decodeXml("&lt;a&gt; &amp;amp; &#7889;&#x1EC7; _x0041_ &bogus;")).toBe(
      "<a> &amp; ốệ A &bogus;",
    );
  });
});

describe("edge-case files (rules asserted in T2)", () => {
  // test/fixtures/edge-cases.{xlsx,csv}: the same cases, one per row, labelled in "Trường hợp".
  const caseCol = 28;
  const byCase = (rows: Row[]) =>
    new Map(rows.slice(1).map((r) => [(r.cells[caseCol] as { v: string } | undefined)?.v, r]));

  it("xlsx and csv hold the same cases; layer 1 keeps a row whose only value is outside the template", async () => {
    const x = await readTable("edge-cases.xlsx", fixture("edge-cases.xlsx"));
    const c = await readTable("edge-cases.csv", fixture("edge-cases.csv"));
    expect(x[0]?.cells.map((v) => v?.v)).toEqual(c[0]?.cells.map((v) => v?.v));
    expect(x[0]?.cells).toHaveLength(29);
    expect([...byCase(x).keys()]).toEqual([...byCase(c).keys()]);
    expect(byCase(x).size).toBe(48);
    // The empty row after the third case is skipped, so xlsx row numbers jump by one there.
    expect(x.slice(0, 6).map((r) => r.n)).toEqual([1, 2, 3, 4, 6, 7]);
    expect(c.slice(0, 6).map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(byCase(x).get("chỉ có cột ngoài file mẫu")?.cells.filter(Boolean)).toHaveLength(1);
  });

  it("keeps each cell's type and exact text", async () => {
    const x = byCase(await readTable("edge-cases.xlsx", fixture("edge-cases.xlsx")));
    const c = byCase(await readTable("edge-cases.csv", fixture("edge-cases.csv")));
    const ok = x.get("hợp lệ, đủ cột, nhóm mới Đàn Sen")?.cells;
    expect(ok?.[2]).toEqual(date("2014-08-15"));
    expect(ok?.[6]).toEqual(num(2019));
    expect(ok?.[9]).toEqual(num(912345678));
    expect(ok?.[11]).toEqual(text("2020"));
    expect(c.get("hợp lệ, đủ cột, nhóm mới Đàn Sen")?.cells[2]).toEqual(text("15/08/2014"));
    expect(x.get("ô ngày Excel trước 1910 (gõ 2012 vào ô ngày)")?.cells[2]).toEqual(
      date("1905-07-04"),
    );
    expect(x.get("chỉ ghi năm (số)")?.cells[2]).toEqual(num(2013));
    expect(x.get("trùng Đoàn sinh đã có (hoa thường, khoảng trắng)")?.cells[0]).toEqual(
      text("  nguyễn  văn đức "),
    );
    // Decomposed Unicode is passed on as written; T2's nameKey normalises it.
    const nfd = x.get("Unicode tổ hợp, khoảng trắng giữa")?.cells[0];
    expect(nfd).toEqual(text("Phạm   Thị Hòa".normalize("NFD")));
    expect(nfd?.v).not.toBe("Phạm   Thị Hòa");
  });
});

describe("crafted files stay fast and bounded (security review of T1)", () => {
  const fast = async (p: Promise<unknown>, ms = 300) => {
    const t0 = performance.now();
    const c = await code(p);
    expect(performance.now() - t0).toBeLessThan(ms);
    return c;
  };
  const withFile = (
    name: string,
    data: string,
    base = workbook({ sheet: '<row r="1"><c r="A1"><v>1</v></c></row>' }),
  ) => writeZip(base.map((f) => (f.name === name ? { name, data } : f)));

  it("a long attribute-less word in a tag", async () => {
    const rels = `<Relationships><Relationship ${"a".repeat(200_000)}/></Relationships>`;
    // No usable relationship: the reader falls back to xl/workbook.xml and reads the file.
    expect(await fast(readXlsx(withFile("_rels/.rels", rels)))).toBe("ok");
  });

  it("many fake row ends in the sheet", async () => {
    const sheet = `<worksheet ${NS}><sheetData><${"row>".repeat(100_000)}</sheetData></worksheet>`;
    expect(["broken", "ok"]).toContain(
      await fast(readXlsx(withFile("xl/worksheets/first.xml", sheet))),
    );
  });

  it("one huge cell that never ends its row (was quadratic: the growing text was re-flattened)", async () => {
    const sheet = `<row r="1"><c r="A1" t="inlineStr"><is><t>${"ạ".repeat(6_000_000)}</t></is></c></row>`;
    const file = await deflatedZip(
      workbook({ sheet }).map((f) => ({ name: f.name, data: enc(f.data) })),
    );
    expect(await fast(readXlsx(file), 1000)).toBe("broken");
  });

  it("a shared string with many phonetic runs", async () => {
    const si = "<rPh/><t>a</t>".repeat(20_000);
    const file = xlsx({ sheet: '<row r="1"><c r="A1" t="s"><v>0</v></c></row>', shared: [si] });
    expect(await fast(readXlsx(file))).toBe("ok");
    expect((await readXlsx(file))[0]?.cells[0]).toEqual(text("a".repeat(20_000)));
  });

  it("a custom number format full of unclosed brackets", async () => {
    const t0 = performance.now();
    expect(isDateFormat("[".repeat(80_000))).toBe(false);
    expect(isDateFormat("[".repeat(200))).toBe(false);
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it("a shared-string index far past what 100 rows need", async () => {
    const file = xlsx({
      sheet: '<row r="1"><c r="A1" t="s"><v>6000000</v></c></row>',
      shared: ["<t>a</t>"],
    });
    expect(await fast(readXlsx(file))).toBe("broken");
  });

  it("entity names of Object.prototype are not decoded", () => {
    expect(decodeXml("&constructor;&toString;&__proto__;")).toBe(
      "&constructor;&toString;&__proto__;",
    );
  });
});
