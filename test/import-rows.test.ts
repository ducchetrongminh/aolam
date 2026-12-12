import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_CELL_CHARS, readTable } from "../src/import-file";
import {
  classify,
  fingerprint,
  IMPORT_COLUMNS,
  longDate,
  looseKey,
  nameKey,
  type ParsedRow,
  type PreviewRow,
  parsePhone,
  parseRow,
  parseRows,
  readDate,
  readHeader,
  type UnitData,
} from "../src/import-rows";
import { importTemplate } from "../src/import-template";
import { type Cell, type Row, readXlsx } from "../src/xlsx";

// Spec 003 T2: the import's rules, pure (plan 003, layers 2 and 3). Fake data only. "Today" is
// fixed so the tests do not age.

const TODAY = "2026-12-08";
const text = (v: string): Cell => ({ t: "text", v });
const num = (v: number): Cell => ({ t: "number", v });
const date = (v: string): Cell => ({ t: "date", v });
const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));

const HEADERS = IMPORT_COLUMNS.map((c) => c.header);
const col = (header: string) => HEADERS.indexOf(header);
const header: Row = { n: 1, cells: HEADERS.map(text) };
const { keys } = readHeader(header);

/** A data row from header → cell pairs. */
function row(n: number, values: Record<string, Cell | string>): Row {
  const cells: (Cell | undefined)[] = [];
  for (const [h, v] of Object.entries(values)) cells[col(h)] = typeof v === "string" ? text(v) : v;
  return { n, cells };
}
const base = {
  "Họ và tên": "Trần Văn An",
  "Ngày sinh": "15/08/2014",
  "Giới tính": "Nam",
  Đoàn: "Oanh Vũ Nam",
};
const parse = (values: Record<string, Cell | string>, n = 2) =>
  parseRow(row(n, { ...base, ...values }), keys, TODAY) as ParsedRow;

// The unit of test/fixtures/make-fixtures.py ("edge-cases").
const UNIT: UnitData = {
  troops: [
    { id: 1, name: "Oanh Vũ Nam", branch: "dong", gender: "nam" },
    { id: 2, name: "Oanh Vũ Nữ", branch: "dong", gender: "nu" },
    { id: 3, name: "Thiếu Nam", branch: "thieu", gender: "nam" },
    { id: 4, name: "Thiếu Nữ", branch: "thieu", gender: "nu" },
    { id: 5, name: "Thanh Chung", branch: "thanh", gender: "chung" },
  ],
  squads: [
    { id: 11, troopId: 2, name: "Đàn Hoa", kind: "dan" },
    { id: 12, troopId: 3, name: "Đội Bạch Hổ", kind: "doi" },
  ],
  members: [
    { fullName: "Nguyễn Văn Đức", birthDate: "2012-08-15" },
    { fullName: "Nguyễn Thị Hoà", birthDate: "2011-03-01" },
  ],
};
const run = (rows: ParsedRow[], unit = UNIT) => classify(rows, unit, TODAY);

describe("comparing text: F7, D2, R3", () => {
  it("looseKey ignores case, accents, extra spaces, dash and slash spacing", () => {
    expect(looseKey("  HỌ   VÀ TÊN ")).toBe("ho va ten");
    expect(looseKey("Ho va ten")).toBe("ho va ten");
    expect(looseKey("Anoma - Ni Lien")).toBe(looseKey("Anoma – Ni Liên"));
    expect(looseKey("Đội/Chúng/Đàn")).toBe(looseKey("Đội / Chúng / Đàn"));
    expect(looseKey("NỮ")).toBe("nu");
  });

  it("nameKey keeps accents, ignores case and spaces, joins Unicode forms and tone placement", () => {
    expect(nameKey("  nguyễn  văn đức ")).toBe(nameKey("Nguyễn Văn Đức"));
    expect(nameKey("Nguyen Van Duc")).not.toBe(nameKey("Nguyễn Văn Đức"));
    expect(nameKey("Hoa")).not.toBe(nameKey("Hòa"));
    expect(nameKey("Nguyễn Thị Hoà")).toBe(nameKey("Nguyễn Thị Hòa"));
    expect(nameKey("Nguyễn Thị Hòa".normalize("NFD"))).toBe(nameKey("Nguyễn Thị Hòa"));
    expect(nameKey("Thuỷ")).toBe(nameKey("Thủy"));
    expect(nameKey("khoẻ")).toBe(nameKey("khỏe"));
    expect(nameKey("Hoàng")).toBe(nameKey("Hoàng")); // not syllable-final: unchanged
    expect(nameKey("Hoàng")).not.toBe(nameKey("Hòang"));
    // Only oa, oe, uy move their tone, and not after q ("quý" is not "qúy"); "ua" is left alone.
    expect(nameKey("Quý")).not.toBe(nameKey("Qúy"));
    expect(nameKey("Lúa")).not.toBe(nameKey("Luá"));
  });
});

describe("header: F2, F7, F8, F9", () => {
  it("the template's own header has no error and ignores nothing", () => {
    expect(readHeader(header)).toMatchObject({ errors: [], ignored: [] });
    expect(HEADERS).toHaveLength(28);
  });

  it("other case, no accents, spaces, order; extra columns listed, not mapped", () => {
    const h = readHeader({
      n: 1,
      cells: [
        "ĐOÀN",
        "  ho  va ten",
        "Địa chỉ",
        "gioi tinh",
        "NGAY SINH",
        "CCCD",
        "anoma-ni lien trung cach",
      ].map(text),
    });
    expect(h.errors).toEqual([]);
    expect(h.keys).toEqual([
      "troop",
      "name",
      undefined,
      "gender",
      "birth",
      undefined,
      "passed:anoma_ni_lien",
    ]);
    expect(h.ignored).toEqual(["Địa chỉ", "CCCD"]);
  });

  it("missing required columns and a column twice stop the import, naming them", () => {
    expect(readHeader({ n: 1, cells: ["Họ và tên", "Pháp danh"].map(text) }).errors).toEqual([
      "File thiếu cột bắt buộc: Ngày sinh, Giới tính, Đoàn.",
    ]);
    expect(
      readHeader({
        n: 1,
        cells: ["Họ và tên", "Ngày sinh", "Giới tính", "Đoàn", "ho va ten"].map(text),
      }).errors,
    ).toEqual(["Cột “Họ và tên” có 2 lần."]);
    expect(readHeader(undefined).errors).toEqual(["File không có dữ liệu."]);
  });

  it("a header error means no row is read", () => {
    const r = parseRows([{ n: 1, cells: [text("Họ và tên")] }, row(2, base)], TODAY);
    expect(r.rows).toEqual([]);
    expect(r.header.errors).toHaveLength(1);
  });
});

describe("values: R1, R2, R4, R5, R6, R7, Y1, Y2", () => {
  it("dates: Excel date, d/m/yyyy with / - ., yyyy-mm-dd; 2-digit year and other text unreadable (R1)", () => {
    for (const c of [
      date("2012-08-15"),
      text("15/8/2012"),
      text("15-08-2012"),
      text("15.08.2012"),
      text("2012-08-15"),
      text(" 15/08/2012 "),
    ])
      expect(readDate(c, TODAY)).toEqual({ date: "2012-08-15" });
    for (const c of [
      text("15/8/12"),
      text("08/15/2012"),
      text("15 tháng 8 2012"),
      text("hôm qua"),
      num(41136),
    ])
      expect(readDate(c, TODAY)).toEqual({ bad: true });
    expect(longDate("2012-08-15")).toBe("15 tháng 8 năm 2012");
    expect(longDate("2014-08-05")).toBe("5 tháng 8 năm 2014");
    expect(readDate(undefined, TODAY)).toEqual({});
    expect(readDate(text("  "), TODAY)).toEqual({});
  });

  it("a year 1900 … this year, number or text, is 1 January with a note; outside is unreadable (Y1)", () => {
    expect(readDate(text("2012"), TODAY)).toEqual({ date: "2012-01-01", yearOnly: true });
    expect(readDate(num(1900), TODAY)).toEqual({ date: "1900-01-01", yearOnly: true });
    expect(readDate(num(2026), TODAY)).toEqual({ date: "2026-01-01", yearOnly: true });
    for (const c of [num(1899), text("2027"), num(2012.5)])
      expect(readDate(c, TODAY)).toEqual({ bad: true });
    const p = parse({ "Ngày sinh": "2012" });
    expect(p.birth).toBe("2012-01-01");
    expect(p.warnings).toContain("Ngày sinh: chỉ ghi năm, lấy ngày 1/1.");
  });

  it("an Excel date cell stays a full date; one before 1910 is unreadable (Y2)", () => {
    expect(readDate(date("1910-01-01"), TODAY)).toEqual({ date: "1910-01-01" });
    expect(readDate(date("1905-07-04"), TODAY)).toEqual({ bad: true });
    expect(parse({ "Ngày sinh": date("1905-07-04") }).errors[0]).toMatch(
      /^Ngày sinh không đọc được/,
    );
  });

  it("gender: nam, NỮ, nu read; anything else is an error (R2)", () => {
    expect(parse({ "Giới tính": "nam" }).gender).toBe("nam");
    expect(parse({ "Giới tính": "NỮ" }).gender).toBe("nu");
    expect(parse({ "Giới tính": " nu " }).gender).toBe("nu");
    expect(parse({ "Giới tính": "X" }).errors).toEqual([
      "Giới tính “X” không đọc được: hãy ghi Nam hoặc Nữ.",
    ]);
    expect(parse({ "Giới tính": "" }).errors).toEqual(["Thiếu giới tính."]);
  });

  it("phone: 912345678, '0912 345 678', +84912345678 → 0912345678; two numbers or not 10 digits → dropped (R4)", () => {
    for (const c of [
      num(912345678),
      text("0912 345 678"),
      text("+84912345678"),
      text("0912.345.678"),
      text("0912-345-678"),
    ])
      expect(parsePhone(c)).toEqual({ phone: "0912345678" });
    for (const c of [
      text("0912345678 / 0987654321"),
      text("12345"),
      text("09123456789"),
      num(12345),
    ])
      expect(parsePhone(c)).toEqual({ bad: true });
    const p = parse({ "Số điện thoại phụ huynh": "12345" });
    expect(p.phone).toBeUndefined();
    expect(p.errors).toEqual([]);
    expect(p.warnings).toEqual([
      "Số điện thoại phụ huynh: không phải số điện thoại 10 chữ số, đã bỏ.",
    ]);
  });

  it("required columns empty, unreadable or against spec 001 → errors (R5)", () => {
    expect(parse({ "Họ và tên": "" }).errors).toEqual(["Thiếu họ và tên."]);
    expect(parse({ "Ngày sinh": "" }).errors).toEqual(["Thiếu ngày sinh."]);
    expect(parse({ "Ngày sinh": "01/01/2099" }).errors).toEqual([
      "Ngày sinh không thể ở tương lai.",
    ]);
    expect(parse({ "Ngày sinh": "01/01/1899" }).errors).toEqual([
      "Ngày sinh không thể trước 01/01/1900.",
    ]);
    expect(parse({ Đoàn: "" }).errors).toEqual(["Thiếu tên Đoàn."]);
    expect(parse({ "Họ và tên": "A".repeat(101) }).errors).toEqual([
      "Họ và tên dài quá 100 ký tự.",
    ]);
  });

  it("join and vow dates: unreadable, future, before birth → dropped; vow before join → both (R6)", () => {
    const j = (joined: string, vow?: string) => {
      const p = parse({ "Ngày gia nhập": joined, ...(vow ? { "Ngày phát nguyện": vow } : {}) });
      return { joined: p.joined, vow: p.vow, warnings: p.warnings };
    };
    expect(j("xx")).toMatchObject({
      joined: undefined,
      warnings: ["Ngày gia nhập: không đọc được, đã bỏ."],
    });
    expect(j("01/01/2099")).toMatchObject({
      joined: undefined,
      warnings: ["Ngày gia nhập: không thể ở tương lai, đã bỏ."],
    });
    expect(j("01/01/2010")).toMatchObject({
      joined: undefined,
      warnings: ["Ngày gia nhập: không thể trước ngày sinh, đã bỏ."],
    });
    expect(j("01/09/2020", "01/09/2019")).toMatchObject({
      joined: undefined,
      vow: undefined,
      warnings: [
        "Ngày phát nguyện: trước ngày gia nhập, đã bỏ cả ngày gia nhập và ngày phát nguyện.",
      ],
    });
    // A dropped join date does not drop the vow date.
    expect(j("01/01/2099", "01/09/2019")).toMatchObject({ joined: undefined, vow: "2019-09-01" });
    expect(j("01/09/2019", "01/09/2020")).toMatchObject({
      joined: "2019-09-01",
      vow: "2020-09-01",
      warnings: [],
    });
    expect(parse({ "Ngày gia nhập": num(2019) })).toMatchObject({
      joined: "2019-01-01",
      warnings: ["Ngày gia nhập: chỉ ghi năm, lấy ngày 1/1."],
    });
  });

  it("a row with every template column empty is skipped (R7)", () => {
    const cells: (Cell | undefined)[] = [];
    cells[40] = text("ghi chú ngoài file mẫu");
    expect(parseRow({ n: 9, cells }, keys, TODAY)).toBeUndefined();
    expect(parseRow({ n: 9, cells: [text("  ")] }, keys, TODAY)).toBeUndefined();
  });

  it("optional names over 100 characters are dropped with a warning", () => {
    const p = parse({ "Pháp danh": "P".repeat(101), "Họ tên phụ huynh": "Trần Văn Bố" });
    expect(p.dharma).toBeUndefined();
    expect(p.guardian).toBe("Trần Văn Bố");
    expect(p.warnings).toEqual(["Pháp danh: dài quá 100 ký tự, đã bỏ."]);
  });

  it("names are stored NFC with single spaces", () => {
    expect(parse({ "Họ và tên": "  Phạm   Thị Hòa ".normalize("NFD") }).name).toBe("Phạm Thị Hòa");
  });
});

describe("quá trình tu học: L1, L2, L3", () => {
  it("bậc and camp dates are read; a bare year is 1 January; Có is passed, empty or Không is not (L1, L2)", () => {
    const p = parse({
      "Mở Mắt": date("2019-09-01"),
      "Cánh Mềm": "2020",
      "Tuyết Sơn": num(2021),
      "Tuyết Sơn trúng cách": "có",
      "Anoma – Ni Liên": "2022",
      "Anoma – Ni Liên trúng cách": "KHÔNG",
      "Tu Đạt Đa – Tỳ Xá Khư": "2023",
    });
    expect(p.levels).toEqual({ mo_mat: "2019-09-01", canh_mem: "2020-01-01" });
    expect(p.camps).toEqual({
      tuyet_son: { on: "2021-01-01", passed: true },
      anoma_ni_lien: { on: "2022-01-01", passed: false },
      tu_dat_da_ty_xa_khu: { on: "2023-01-01", passed: false },
    });
    expect(p.warnings).toEqual([
      "Cánh Mềm: chỉ ghi năm, lấy ngày 1/1.",
      "Tuyết Sơn: chỉ ghi năm, lấy ngày 1/1.",
      "Anoma – Ni Liên: chỉ ghi năm, lấy ngày 1/1.",
      "Tu Đạt Đa – Tỳ Xá Khư: chỉ ghi năm, lấy ngày 1/1.",
    ]);
    expect(parse({ "Tuyết Sơn": "10/07/2021" }).camps).toEqual({
      tuyet_son: { on: "2021-07-10", passed: false },
    });
  });

  it("unreadable or rule-breaking entries are dropped with a warning naming the cell (L3)", () => {
    const p = parse({
      "Mở Mắt": "01/01/2010", // before birth
      "Cánh Mềm": "01/01/2099",
      "Chân Cứng": "xx",
      "Tuyết Sơn": "2099",
      "Anoma – Ni Liên trúng cách": "Có",
      "Tu Đạt Đa – Tỳ Xá Khư": "2022",
      "Tu Đạt Đa – Tỳ Xá Khư trúng cách": "Có lẽ",
    });
    expect(p.levels).toEqual({});
    expect(p.camps).toEqual({});
    expect(p.errors).toEqual([]);
    expect(p.warnings).toEqual([
      "Mở Mắt: ngày lên bậc không thể trước ngày sinh, đã bỏ.",
      "Cánh Mềm: ngày lên bậc không thể ở tương lai, đã bỏ.",
      "Chân Cứng: không đọc được, đã bỏ.",
      "Tuyết Sơn: không đọc được, đã bỏ trại này.",
      "Anoma – Ni Liên trúng cách: ghi Có nhưng không có ngày dự trại, đã bỏ.",
      "Tu Đạt Đa – Tỳ Xá Khư trúng cách: “Có lẽ” không phải Có hoặc Không, đã bỏ trại này.",
    ]);
    expect(parse({ "Tuyết Sơn": "01/01/2012" }).warnings).toEqual([
      "Tuyết Sơn: ngày dự trại không thể trước ngày sinh, đã bỏ trại này.",
    ]);
  });

  it("bậc đang học: latest date, same date → the later bậc, none → the smallest of the Đoàn's ngành (L1)", () => {
    const [a, b, c] = run([
      parse({ "Mở Mắt": "01/09/2019", "Cánh Mềm": "01/09/2020" }, 2),
      parse({ "Họ và tên": "B", "Mở Mắt": "01/09/2020", "Cánh Mềm": "01/09/2020" }, 3),
      parse({ "Họ và tên": "C", Đoàn: "Thiếu Nam", "Ngày sinh": "01/01/2011" }, 4),
    ]).rows;
    expect(a?.currentLevel).toBe("canh_mem");
    expect(b?.currentLevel).toBe("canh_mem");
    expect(c?.currentLevel).toBe("huong_thien");
  });
});

describe("classification: D1, D3, D4, R3, R5", () => {
  it("Đoàn by name; no match or several → error listing the unit's Đoàn (R3)", () => {
    const rows = run([
      parse({ Đoàn: "oanh vũ nam" }, 2),
      parse({ "Họ và tên": "B", Đoàn: "Oanh Vu Nam" }, 3),
      parse({ "Họ và tên": "C", Đoàn: "Nam Oanh Vũ" }, 4),
    ]).rows;
    expect(rows[0]).toMatchObject({ status: "add", troopId: 1 });
    expect(rows[1]).toMatchObject({ status: "error" });
    expect(rows[1]?.errors).toEqual([
      "Không có Đoàn “Oanh Vu Nam” trong đơn vị. Các Đoàn: Oanh Vũ Nam, Oanh Vũ Nữ, Thiếu Nam, Thiếu Nữ, Thanh Chung.",
    ]);
    expect(rows[2]?.status).toBe("error");
    const twice = {
      ...UNIT,
      troops: [
        ...UNIT.troops,
        { id: 99, name: "Oanh Vũ Nam ", branch: "dong" as const, gender: "nam" as const },
      ],
    };
    expect(run([parse({})], twice).rows[0]?.errors[0]).toMatch(/^Có nhiều Đoàn tên/);
  });

  it("same name and birth date as a Đoàn sinh of any status → existing, errors cleared (D1)", () => {
    const rows = run([
      parse({ "Họ và tên": "  nguyễn  văn ĐỨC ", "Ngày sinh": "15/08/2012", "Giới tính": "X" }),
    ]).rows;
    expect(rows[0]).toMatchObject({ status: "existing", errors: [] });
  });

  it("an existing row shows no warnings: it is skipped (D1)", () => {
    const rows = run([
      parse({
        "Họ và tên": "Nguyễn Văn Đức",
        "Ngày sinh": "15/08/2012",
        "Số điện thoại phụ huynh": "1",
      }),
    ]).rows;
    expect(rows[0]).toMatchObject({ status: "existing", warnings: [] });
  });

  it("a row equal to an existing one and to another row: both existing (D3, transitive)", () => {
    const rows = run([
      parse({ "Họ và tên": "Nguyễn Văn Đức", "Ngày sinh": "15/08/2012" }, 2),
      parse({ "Họ và tên": "nguyễn văn đức", "Ngày sinh": date("2012-08-15") }, 3),
    ]).rows;
    expect(rows.map((r) => r.status)).toEqual(["existing", "existing"]);
  });

  it("rows equal to each other, none existing → all errors naming the others (D4)", () => {
    const rows = run([
      parse({ "Họ và tên": "Lê Thị Mai" }, 2),
      parse({ "Họ và tên": "lê thị mai" }, 5),
      parse({ "Họ và tên": "Lê Thị  Mai" }, 9),
    ]).rows;
    expect(rows.map((r) => [r.status, r.errors[0]])).toEqual([
      ["error", "Trùng với dòng 5, 9."],
      ["error", "Trùng với dòng 2, 9."],
      ["error", "Trùng với dòng 2, 5."],
    ]);
  });

  it("order (1)–(5): no birth date is an error even when the name exists; other errors come after duplicates", () => {
    const rows = run([
      parse({ "Họ và tên": "Nguyễn Văn Đức", "Ngày sinh": "" }, 2),
      parse({ "Họ và tên": "Nguyễn Văn Đức", "Ngày sinh": "15/08/2012", Đoàn: "Không có" }, 3),
      parse({ "Họ và tên": "Võ Văn Bình", "Ngày sinh": "01/01/2099" }, 4),
      parse({ "Họ và tên": "Võ Văn Bình", "Ngày sinh": "01/01/2099" }, 5),
    ]).rows;
    expect(rows.map((r) => r.status)).toEqual(["error", "existing", "error", "error"]);
    expect(rows[2]?.errors).toEqual(["Trùng với dòng 5.", "Ngày sinh không thể ở tương lai."]);
  });

  it("age outside the ngành and gender different from a Nam/Nữ Đoàn → warnings; Chung → none (R5, S5)", () => {
    const rows = run([
      parse({ "Ngày sinh": "01/01/2000" }, 2),
      parse(
        { "Họ và tên": "B", "Giới tính": "Nữ", Đoàn: "Thiếu Nam", "Ngày sinh": "01/01/2010" },
        3,
      ),
      parse(
        { "Họ và tên": "C", "Giới tính": "Nữ", Đoàn: "Thanh Chung", "Ngày sinh": "01/01/2000" },
        4,
      ),
    ]).rows;
    expect(rows[0]?.warnings).toEqual(["26 tuổi, ngoài độ tuổi của ngành (6–12 tuổi)."]);
    expect(rows[1]?.warnings).toEqual(["Là nữ nhưng ở Đoàn Nam."]);
    expect(rows[2]?.warnings).toEqual([]);
    expect(rows.map((r) => r.status)).toEqual(["add", "add", "add"]);
  });
});

describe("groups: S1–S6", () => {
  const g = (
    name: string,
    troop: string,
    gender: string,
    squad: string,
    n: number,
    birth = "01/01/2010",
  ) =>
    parse(
      {
        "Họ và tên": name,
        Đoàn: troop,
        "Giới tính": gender,
        "Đội / Chúng / Đàn": squad,
        "Ngày sinh": birth,
      },
      n,
    );

  it("an existing group by name and gender; none created (S1)", () => {
    const p = run([g("A", "Thiếu Nam", "Nam", "đội  bạch hổ", 2)]);
    expect(p.rows[0]?.place).toEqual({ squadId: 12 });
    expect(p.newSquads).toEqual([]);
  });

  it("“Đàn Hoa” and “Đàn Hòa” are two new Đàn; “Đàn Hoà” joins “Đàn Hòa” (S1, S2)", () => {
    const p = run([
      g("A", "Oanh Vũ Nam", "Nam", "Đàn Hoa", 2, "01/01/2016"),
      g("B", "Oanh Vũ Nam", "Nam", "Đàn Hòa", 3, "01/01/2016"),
      g("C", "Oanh Vũ Nam", "Nam", "đàn hoà", 4, "01/01/2016"),
    ]);
    expect(p.newSquads.map((s) => [s.name, s.kind, s.troopId])).toEqual([
      ["Đàn Hoa", "dan", 1],
      ["Đàn Hòa", "dan", 1],
    ]);
    expect(p.rows[2]?.place).toEqual(p.rows[1]?.place);
  });

  it("Nam/Nữ Đoàn: created when a row fits, others “Chưa xếp”; none created when nobody fits (S3)", () => {
    const p = run([
      g("A", "Thiếu Nữ", "Nam", "Chúng Mai", 2),
      g("B", "Thiếu Nữ", "Nữ", "Chúng Mai", 3),
      g("C", "Thiếu Nữ", "Nam", "Chúng Lan", 4),
    ]);
    expect(p.newSquads.map((s) => [s.name, s.kind])).toEqual([["Chúng Mai", "chung"]]);
    expect(p.rows[0]?.place).toBeUndefined();
    expect(p.rows[0]?.warnings).toContain("“Chúng Mai” chỉ dành cho nữ. Xếp vào “Chưa xếp”.");
    expect(p.rows[1]?.place).toEqual({ newSquad: p.newSquads[0]?.key });
    expect(p.rows[2]?.place).toBeUndefined();
    expect(p.rows[2]?.warnings).toContain(
      "“Chúng Lan” chưa có và không có ai hợp giới tính của Đoàn nên chưa tạo. Xếp vào “Chưa xếp”.",
    );
  });

  it("Chung Đoàn: Đội when all are male, Chúng when all female; mixed → none; error and existing rows not counted (S4)", () => {
    const p = run([
      g("A", "Thanh Chung", "Nam", "Đội Một", 2, "01/01/2000"),
      g("B", "Thanh Chung", "Nữ", "Đội Một", 3, "01/01/2099"), // error row: not counted
      g("Nguyễn Văn Đức", "Thanh Chung", "Nữ", "Đội Một", 4, "15/08/2012"), // existing: not counted
      g("C", "Thanh Chung", "Nữ", "Chúng Hai", 5, "01/01/2000"),
      g("D", "Thanh Chung", "Nam", "Trộn", 6, "01/01/2000"),
      g("E", "Thanh Chung", "Nữ", "Trộn", 7, "01/01/2000"),
    ]);
    expect(p.newSquads.map((s) => [s.name, s.kind])).toEqual([
      ["Đội Một", "doi"],
      ["Chúng Hai", "chung"],
    ]);
    expect(p.rows[4]?.place).toBeUndefined();
    expect(p.rows[4]?.warnings).toContain(
      "“Trộn” chưa có và có cả nam và nữ nên chưa tạo được. Xếp vào “Chưa xếp”.",
    );
    expect(p.rows[5]?.place).toBeUndefined();
  });

  it("an existing group of the other gender → “Chưa xếp” with a warning (S6)", () => {
    const p = run([g("A", "Thiếu Nam", "Nữ", "Đội Bạch Hổ", 2)]);
    expect(p.rows[0]?.place).toBeUndefined();
    expect(p.rows[0]?.warnings).toEqual([
      "Là nữ nhưng ở Đoàn Nam.",
      "“Đội Bạch Hổ” chỉ dành cho nam. Xếp vào “Chưa xếp”.",
    ]);
  });

  it("two groups of that name in the Đoàn → “Chưa xếp”; a name over 100 characters → “Chưa xếp”", () => {
    const two = {
      ...UNIT,
      squads: [...UNIT.squads, { id: 99, troopId: 3, name: "đội bạch  hổ", kind: "doi" as const }],
    };
    const p = run([g("A", "Thiếu Nam", "Nam", "Đội Bạch Hổ", 2)], two);
    expect(p.rows[0]?.place).toBeUndefined();
    expect(p.rows[0]?.warnings).toEqual([
      "Có nhiều Đội/Chúng/Đàn tên “Đội Bạch Hổ” trong Đoàn. Xếp vào “Chưa xếp”.",
    ]);
    const long = run([g("A", "Thiếu Nam", "Nam", "Đ".repeat(101), 2)]);
    expect(long.newSquads).toEqual([]);
    expect(long.rows[0]?.warnings).toEqual([
      "Đội / Chúng / Đàn: dài quá 100 ký tự, đã bỏ. Xếp vào “Chưa xếp”.",
    ]);
  });

  it("a male in a Nữ Đoàn gets the mirror warning (S5)", () => {
    expect(run([g("A", "Thiếu Nữ", "Nam", "", 2)]).rows[0]?.warnings).toEqual([
      "Là nam nhưng ở Đoàn Nữ.",
    ]);
  });

  it("a long value is quoted cut to 40 characters", () => {
    const rows = run([parse({ "Giới tính": "x".repeat(60), Đoàn: "y".repeat(60) })]).rows;
    expect(rows[0]?.errors[0]).toBe(
      `Giới tính “${"x".repeat(40)}…” không đọc được: hãy ghi Nam hoặc Nữ.`,
    );
  });

  it("a group named in another Đoàn is new in this one", () => {
    const p = run([g("A", "Oanh Vũ Nam", "Nam", "Đàn Hoa", 2, "01/01/2016")]);
    expect(p.newSquads).toHaveLength(1);
  });
});

describe("fingerprint", () => {
  it("is stable for the same preview and changes with the data", async () => {
    const rows = [parse({}), parse({ "Họ và tên": "B" }, 3)];
    const a = await fingerprint(run(rows));
    expect(await fingerprint(run(rows))).toBe(a);
    const changed = {
      ...UNIT,
      members: [...UNIT.members, { fullName: "Trần Văn An", birthDate: "2014-08-15" }],
    };
    expect(await fingerprint(run(rows, changed))).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("template: F2, Y3", () => {
  it("row 1 has exactly the template columns; read back it has no column error", async () => {
    const file = importTemplate(["Oanh Vũ Nam", "Thiếu Nữ & <B>"]);
    const rows = await readTable("mau.xlsx", file);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.cells.map((c) => c?.v)).toEqual(HEADERS);
    expect(readHeader(rows[0])).toMatchObject({ errors: [], ignored: [] });
  });

  it("control characters in a Đoàn name are dropped; no Đoàn list when the unit has none", () => {
    const body = new TextDecoder().decode(importTemplate(["Oanh\u0001 Vũ\uFFFE Nam"]));
    expect(body).toContain(">Oanh Vũ Nam<");
    expect(body).not.toMatch(/Oanh[^ ]|Vũ[^ ]/u); // nothing kept inside the words
    expect(new TextDecoder().decode(importTemplate([]))).not.toContain("Các Đoàn của đơn vị");
  });

  it("every column is Text (numFmt 49) and there is a “Hướng dẫn” sheet listing the unit's Đoàn", async () => {
    const file = importTemplate(["Oanh Vũ Nam", "Thiếu Nữ & <B>"]);
    const body = new TextDecoder().decode(file); // stored entries: the XML is readable as is
    expect(body).toContain('<xf numFmtId="49"');
    expect(body.match(/<col [^>]*style="1"/g)).toHaveLength(28);
    expect(body).toContain('<sheet name="Hướng dẫn"');
    expect(body).toContain("Thiếu Nữ &amp; &lt;B&gt;");
    expect(body).toContain("tối đa 100 dòng");
    // The second sheet is not what the import reads.
    expect((await readXlsx(file)).length).toBe(1);
  });
});

describe("long cells: work is bounded (security review)", () => {
  it("readTable cuts text cells to MAX_CELL_CHARS, so a file of one huge cell stays cheap", async () => {
    const huge = "ạ".repeat(50_000); // 28 cells of 150 KB: a 4.2 MB file, under the 5 MB limit
    const csv = new TextEncoder().encode(
      `${HEADERS.join(",")}\n${HEADERS.map(() => huge).join(",")}\n`,
    );
    const rows = await readTable("a.csv", csv);
    const longest = Math.max(...rows.flatMap((r) => r.cells.map((c) => String(c?.v ?? "").length)));
    expect(longest).toBe(MAX_CELL_CHARS);
    const t0 = performance.now();
    classify(parseRows(rows, TODAY).rows, UNIT, TODAY);
    expect(performance.now() - t0).toBeLessThan(100);
  });
});

// ---- The edge-case fixture, row by row (test/fixtures/make-fixtures.py) ----

describe("edge-cases.xlsx and .csv: every case", () => {
  async function load(name: string) {
    const file = await readTable(name, fixture(name));
    const caseOf = new Map(
      file.slice(1).map((r) => [r.n, (r.cells[28] as { v: string } | undefined)?.v ?? ""]),
    );
    const { header: h, rows } = parseRows(file, TODAY);
    const preview = classify(rows, UNIT, TODAY);
    const by = new Map<string, PreviewRow>(preview.rows.map((r) => [caseOf.get(r.n) ?? "", r]));
    return { h, preview, by, caseOf };
  }
  const get = (by: Map<string, PreviewRow>, c: string) => {
    const r = by.get(c);
    if (!r) throw new Error(`no row for case “${c}”`);
    return r;
  };

  for (const name of ["edge-cases.xlsx", "edge-cases.csv"]) {
    it(`${name}: header, skipped row, counts and new groups`, async () => {
      const { h, preview, caseOf } = await load(name);
      expect(h.errors).toEqual([]);
      expect(h.ignored).toEqual(["Trường hợp"]);
      expect(caseOf.size).toBe(48);
      expect(preview.rows).toHaveLength(47); // "chỉ có cột ngoài file mẫu" is skipped
      const count = (s: string) => preview.rows.filter((r) => r.status === s).length;
      // The 1905 Excel date cell is unreadable in .xlsx; in .csv it is the text 04/07/1905.
      const xlsx = name.endsWith(".xlsx");
      expect([count("add"), count("existing"), count("error")]).toEqual(
        xlsx ? [32, 2, 13] : [33, 2, 12],
      );
      expect(preview.newSquads.map((s) => `${s.troopId}:${s.name}:${s.kind}`).sort()).toEqual(
        ["1:Đàn Hoa:dan", "1:Đàn Hòa:dan", "1:Đàn Sen:dan", "4:Chúng Mai:chung"].sort(),
      );
    });

    it(`${name}: each case gets its expected result`, async () => {
      const { by, preview } = await load(name);
      const r = (c: string) => get(by, c);
      const status = (c: string) => r(c).status;
      const has = (c: string, text: string) =>
        expect([...r(c).errors, ...r(c).warnings].join(" | ")).toContain(text);

      const ok = r("hợp lệ, đủ cột, Đàn Sen mới");
      expect(ok).toMatchObject({
        status: "add",
        name: "Trần Văn An",
        dharma: "Minh An",
        birth: "2014-08-15",
        gender: "nam",
        troopId: 1,
        joined: "2019-01-01",
        vow: "2020-08-15",
        guardian: "Trần Văn Bố",
        phone: "0912345678",
        levels: { mo_mat: "2019-09-01", canh_mem: "2020-01-01" },
        camps: { tuyet_son: { on: "2021-01-01", passed: true } },
        currentLevel: "canh_mem",
      });
      expect(ok.place).toEqual({
        newSquad: preview.newSquads.find((s) => s.name === "Đàn Sen")?.key,
      });

      expect(status("trùng Đoàn sinh đã có (hoa thường, khoảng trắng)")).toBe("existing");
      expect(status("khác dấu, không trùng")).toBe("add");
      expect(status("trùng người đã nghỉ, bỏ dấu kiểu mới")).toBe("existing");
      expect(status("trùng dòng dưới trong file")).toBe("error");
      has("trùng dòng dưới trong file", "Trùng với dòng");
      has("trùng dòng trên trong file", "Trùng với dòng");
      has("thiếu họ tên", "Thiếu họ và tên.");
      has("thiếu ngày sinh", "Thiếu ngày sinh.");
      has("ngày sinh ở tương lai", "Ngày sinh không thể ở tương lai.");
      has("năm 2 chữ số", "Ngày sinh không đọc được");
      expect(r("chỉ ghi năm (chữ)")).toMatchObject({ status: "add", birth: "2012-01-01" });
      has("chỉ ghi năm (chữ)", "Ngày sinh: chỉ ghi năm, lấy ngày 1/1.");
      expect(r("chỉ ghi năm (số)")).toMatchObject({ birth: "2013-01-01" });
      has("năm ngoài khoảng", "Ngày sinh không đọc được");
      expect(r("giới tính không dấu")).toMatchObject({ status: "add", gender: "nu" });
      has("giới tính lạ", "Giới tính “X” không đọc được");
      has("tên Đoàn không dấu", "Không có Đoàn “Oanh Vu Nam”");
      has("tên Đoàn đảo chữ", "Không có Đoàn “Nam Oanh Vũ”");
      expect(r("tên Đoàn chữ thường")).toMatchObject({ status: "add", troopId: 3 });
      has("nữ ở Đoàn Nam", "Là nữ nhưng ở Đoàn Nam.");
      expect(r("Đội có sẵn khác giới tính").place).toBeUndefined();
      has("Đội có sẵn khác giới tính", "“Đội Bạch Hổ” chỉ dành cho nam.");
      expect(r("Chúng mới ở Đoàn Nữ, có nữ").place).toHaveProperty("newSquad");
      expect(r("Chúng mới ở Đoàn Nữ, chỉ có nam").place).toBeUndefined();
      has("Đội/Chúng mới ở Đoàn Chung, có nam", "có cả nam và nữ");
      has("Đội/Chúng mới ở Đoàn Chung, có nữ", "có cả nam và nữ");
      expect(r("Đàn Hoa mới").place).not.toEqual(r("Đàn Hòa mới (khác Đàn Hoa)").place);
      expect(r("hai số điện thoại").phone).toBeUndefined();
      has(
        "hai số điện thoại",
        "Số điện thoại phụ huynh: không phải số điện thoại 10 chữ số, đã bỏ.",
      );
      expect(r("số +84 có khoảng trắng").phone).toBe("0912345678");
      expect(r("số điện thoại quá ngắn").phone).toBeUndefined();
      has("ngày gia nhập trước ngày sinh", "Ngày gia nhập: không thể trước ngày sinh, đã bỏ.");
      expect([r("phát nguyện trước gia nhập").joined, r("phát nguyện trước gia nhập").vow]).toEqual(
        [undefined, undefined],
      );
      has("ngày gia nhập ở tương lai", "Ngày gia nhập: không thể ở tương lai, đã bỏ.");
      has("ngày lên bậc trước ngày sinh", "Mở Mắt: ngày lên bậc không thể trước ngày sinh, đã bỏ.");
      has("năm trại ở tương lai", "Tuyết Sơn: không đọc được");
      has("trúng cách Có mà không có năm", "ghi Có nhưng không có ngày dự trại");
      has("trúng cách lạ", "“Có lẽ” không phải Có hoặc Không");
      expect(r("trúng cách không dấu").camps).toEqual({
        tuyet_son: { on: "2022-01-01", passed: true },
      });
      has("tuổi ngoài ngành", "26 tuổi, ngoài độ tuổi của ngành (6–12 tuổi).");
      expect(r("hai bậc cùng ngày").currentLevel).toBe("canh_mem");
      expect(r("Unicode tổ hợp, khoảng trắng giữa")).toMatchObject({
        status: "add",
        name: "Phạm Thị Hòa",
      });
      has("họ tên quá dài", "Họ và tên dài quá 100 ký tự.");
      for (const c of ["ngày dạng năm-tháng-ngày", "ngày có dấu chấm", "ngày có gạch ngang"])
        expect(r(c)).toMatchObject({ status: "add", birth: "2014-08-15" });
      has("tháng trước ngày (sai)", "Ngày sinh không đọc được");
      expect(r("ngày tháng dễ nhầm").birth).toBe("2014-08-05");
      expect(longDate(r("ngày tháng dễ nhầm").birth as string)).toBe("5 tháng 8 năm 2014");
      expect(by.has("chỉ có cột ngoài file mẫu")).toBe(false);
    });
  }
});
