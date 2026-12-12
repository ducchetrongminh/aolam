import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { importTemplate } from "../src/import-template";
import { readXlsx, serialToDate } from "../src/xlsx";
import { dateToSerial, type Sheet, textRow, writeWorkbook } from "../src/xlsx-write";
import { partText, readSheet, sheetNames } from "./xlsx-helpers";

// Spec 006 T2: the writer (ADR 0016). Fake data only.

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

const SHEETS: Sheet[] = [
  {
    name: "Đơn vị",
    rows: [
      textRow(["Mã", "Tên đơn vị", "Ngày tạo"]),
      [
        { t: "number", v: 7 },
        { t: "text", v: "GĐPT Test & <Co>" },
        { t: "date", v: "2026-12-10" },
      ],
    ],
  },
  {
    name: "Đoàn sinh",
    rows: [
      textRow(["Mã", "Họ tên", "Ngày sinh", "Số điện thoại phụ huynh"]),
      [
        { t: "number", v: 12 },
        { t: "text", v: "Nguyễn Văn Test" },
        { t: "date", v: "2014-02-28" },
        { t: "text", v: "0901234567" },
      ],
      [{ t: "number", v: 13 }, { t: "text", v: "Trần Thị Mẫu" }, undefined, undefined],
    ],
  },
  { name: "Huynh trưởng", rows: [textRow(["Mã", "Họ tên"])] },
];

describe("writeWorkbook: valid .xlsx, N sheets", () => {
  it("writes the sheets in order, each read back with typed cells", async () => {
    const file = writeWorkbook(SHEETS);
    expect(sheetNames(file)).toEqual(["Đơn vị", "Đoàn sinh", "Huynh trưởng"]);
    const unit = await readSheet(file, 0);
    expect(unit.map((r) => r.cells)).toEqual([
      [
        { t: "text", v: "Mã" },
        { t: "text", v: "Tên đơn vị" },
        { t: "text", v: "Ngày tạo" },
      ],
      [
        { t: "number", v: 7 },
        { t: "text", v: "GĐPT Test & <Co>" },
        { t: "date", v: "2026-12-10" },
      ],
    ]);
    const members = await readSheet(file, 1);
    expect(members[1]?.cells).toEqual([
      { t: "number", v: 12 },
      { t: "text", v: "Nguyễn Văn Test" },
      { t: "date", v: "2014-02-28" },
      { t: "text", v: "0901234567" }, // leading 0 kept
    ]);
    expect(members[2]?.cells.filter(Boolean)).toHaveLength(2);
    expect((await readSheet(file, 2)).map((r) => r.cells.length)).toEqual([2]);
    expect((await readXlsx(file))[0]?.cells[1]).toEqual({ t: "text", v: "Tên đơn vị" });
  });

  it("has every part Excel needs: content types, relationships, styles", () => {
    const file = writeWorkbook(SHEETS);
    const types = partText(file, "[Content_Types].xml");
    for (const i of [1, 2, 3]) expect(types).toContain(`/xl/worksheets/sheet${i}.xml`);
    expect(types).toContain("/xl/styles.xml");
    const rels = partText(file, "xl/_rels/workbook.xml.rels");
    expect(rels).toContain(
      'Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"',
    );
    expect(rels).toContain(
      'Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"',
    );
    expect(partText(file, "_rels/.rels")).toContain('Target="xl/workbook.xml"');
  });

  it("header row is bold and frozen; freeze can be turned off", () => {
    const file = writeWorkbook(SHEETS);
    const s1 = partText(file, "xl/worksheets/sheet1.xml");
    expect(s1).toContain(
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>',
    );
    expect(s1).toMatch(/<c r="A1" t="inlineStr" s="3">/);
    expect(s1).toMatch(/<c r="A2"><v>7<\/v><\/c>/);
    const styles = partText(file, "xl/styles.xml");
    expect(styles).toMatch(/<cellXfs count="5">(?:<xf [^>]*\/>){3}<xf numFmtId="0" fontId="1"/);
    const off = writeWorkbook([{ ...SHEETS[0], freeze: false } as Sheet]);
    expect(partText(off, "xl/worksheets/sheet1.xml")).not.toContain("<pane");
  });

  it("columns get widths: given, or from the header text", () => {
    const file = writeWorkbook([
      { name: "A", rows: [textRow(["Mã", "Ngày thi Hướng Thiện"])] },
      { name: "B", rows: [textRow(["x"])], widths: [33] },
    ]);
    expect(partText(file, "xl/worksheets/sheet1.xml")).toContain(
      '<col min="1" max="1" width="10" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/>',
    );
    expect(partText(file, "xl/worksheets/sheet2.xml")).toContain('width="33"');
  });

  it("refuses names Excel refuses, duplicate names, no sheets and non-finite numbers", () => {
    const one = (name: string) => () => writeWorkbook([{ name, rows: [] }]);
    for (const bad of ["", "a".repeat(32), "a/b", "a[1]", "a:b", "a*", "a?", "a\\b"])
      expect(one(bad)).toThrow(RangeError);
    expect(one("a".repeat(31))).not.toThrow();
    expect(() =>
      writeWorkbook([
        { name: "A", rows: [] },
        { name: "a", rows: [] },
      ]),
    ).toThrow();
    expect(() => writeWorkbook([])).toThrow();
    expect(() => writeWorkbook([{ name: "A", rows: [[{ t: "number", v: Number.NaN }]] }])).toThrow(
      RangeError,
    );
  });

  it("drops control characters and escapes markup in text and sheet names", () => {
    const file = writeWorkbook([{ name: "A & B", rows: [[{ t: "text", v: 'x\u0001y￾<z>&"' }]] }]);
    expect(partText(file, "xl/workbook.xml")).toContain('<sheet name="A &amp; B"');
    expect(partText(file, "xl/worksheets/sheet1.xml")).toContain(">xy&lt;z&gt;&amp;&quot;</t>");
  });
});

describe("dates: Excel date cells shown dd/mm/yyyy", () => {
  it("serials match Excel's, including the 1900 leap-year bug", () => {
    expect(dateToSerial("1900-01-01")).toBe(1);
    expect(dateToSerial("1900-02-28")).toBe(59);
    expect(dateToSerial("1900-03-01")).toBe(61);
    expect(dateToSerial("1970-01-01")).toBe(25569);
    expect(dateToSerial("2014-02-28")).toBe(41698);
    expect(dateToSerial("2026-12-10")).toBe(46366);
    expect(dateToSerial("9999-12-31")).toBe(2958465);
  });

  it("round-trips through the reader's serialToDate", () => {
    for (const d of ["1900-01-01", "1900-02-28", "1900-03-01", "2000-02-29", "2014-08-15"])
      expect(serialToDate(dateToSerial(d) ?? -1, false)).toBe(d);
  });

  it("malformed or out-of-range dates have no serial", () => {
    for (const d of ["1899-12-31", "2023-02-30", "2023-13-01", "0050-01-01", "10000-01-01", "x"])
      expect(dateToSerial(d)).toBeUndefined();
  });

  it("date cells use a dd/mm/yyyy style; one Excel cannot hold is written as that text", async () => {
    const file = writeWorkbook([
      {
        name: "A",
        rows: [
          [
            { t: "date", v: "2014-08-15" },
            { t: "date", v: "1899-12-31" },
          ],
        ],
      },
    ]);
    expect(partText(file, "xl/styles.xml")).toContain(
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>',
    );
    expect(partText(file, "xl/worksheets/sheet1.xml")).toContain(
      '<c r="A1" s="4"><v>41866</v></c>',
    );
    const [row] = await readXlsx(file);
    expect(row?.cells).toEqual([
      { t: "date", v: "2014-08-15" },
      { t: "text", v: "31/12/1899" },
    ]);
  });

  it("a workbook without dates has no date style", () => {
    const file = writeWorkbook([{ name: "A", rows: [textRow(["a"])] }]);
    expect(partText(file, "xl/styles.xml")).not.toContain("numFmts");
  });
});

describe("import template on the writer: output unchanged", () => {
  it("same bytes as before the move (spec 003 template)", () => {
    expect(sha(importTemplate(["Oanh Vũ Nam", "Thiếu Nữ & <B>"]))).toBe(
      "bb3c8a8ba3c7bf2b2f3a2551d534764e31c678acebd0d4d466deb65591bd4dd0",
    );
    expect(sha(importTemplate([]))).toBe(
      "a128c903b60b24567cb4472362f47898277ef54a5d091615c4935ae0d329a988",
    );
    expect(sha(importTemplate(["Oanh\u0001 Vũ￾ Nam"]))).toBe(
      "bb5cba4cc0dcb2be99408e4d374ae0b27e293e7dbd3367d1a44522f582d2bb70",
    );
  });
});

describe("CPU: well under the 10 ms Workers limit", () => {
  it("100 Đoàn sinh × 45 columns and 50 Huynh trưởng", () => {
    const member = (i: number) => [
      { t: "number" as const, v: i },
      ...Array.from({ length: 20 }, () => ({ t: "text" as const, v: "Nguyễn Thị Phương Thảo" })),
      ...Array.from({ length: 24 }, () => ({ t: "date" as const, v: "2014-08-15" })),
    ];
    const sheets: Sheet[] = [
      {
        name: "Đoàn sinh",
        rows: [
          textRow(Array(45).fill("Ngày lên Hướng Thiện")),
          ...Array.from({ length: 100 }, (_, i) => member(i)),
        ],
      },
      { name: "Huynh trưởng", rows: Array.from({ length: 51 }, (_, i) => member(i).slice(0, 9)) },
    ];
    writeWorkbook(sheets); // warm up
    const times: number[] = [];
    for (let i = 0; i < 7; i++) {
      const t = performance.now();
      writeWorkbook(sheets);
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    // Median; CI machines are slower than Workers' CPUs, so the bound is the limit itself.
    expect(times[3]).toBeLessThan(10);
  });
});
