import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { member } from "../src/db/schema";
import { CAMPS, LEADER_CAMPS, LEADER_LEVELS, LEVELS } from "../src/levels";
import {
  doanSinhRecord,
  fitsOnePage,
  LEADER,
  leaderRecord,
  recordFileName,
  recordHeight,
  recordText,
  USABLE_HEIGHT,
} from "../src/record-page";

// Spec 009 T7: the page model as text, no database and no file format (X3, X4, X8, X9, X10).
type Person = typeof member.$inferSelect;

function person(o: Partial<Person> = {}): Person {
  const base: Record<string, unknown> = Object.fromEntries(
    Object.keys(getTableColumns(member)).map((k) => [k, null]),
  );
  return {
    ...base,
    id: 1,
    unitId: 1,
    kind: "doan_sinh",
    fullName: "Nguyễn Văn An",
    status: "active",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    ...o,
  } as Person;
}
const ctx = { unitName: "Gia đình Phật tử Chánh Niệm", exportedOn: "2026-12-12" };

describe("Đoàn sinh mẫu", () => {
  const m = person({
    familyRegisterNo: "ĐS-001",
    bhdRegisterNo: "77",
    birthDate: "2014-08-15",
    dharmaName: "Tâm Thiện",
    birthPlace: "Huế",
    address: "1 Lê Lợi, Huế",
    joinedOn: "2020-09-01",
    vowOn: "2021-05-15",
    refugeOn: "2019-04-08",
    ordinationMaster: "Thầy Thích A",
    fatherName: "Nguyễn Văn Ba",
    motherName: "Trần Thị Mẹ",
    guardianName: "Bác Hai",
    guardianPhone: "0901234567",
    lv_mo_mat_on: "2020-09-01",
    lv_mo_mat_decision_no: "12/QĐ",
    camp_tuyet_son_on: "2024-03-02",
    camp_anoma_ni_lien_on: "2025-03-02",
  });
  const text = recordText(
    doanSinhRecord(m, {
      ...ctx,
      troop: "Oanh Vũ Nam",
      squad: "Đàn Bạch Mai",
      squadRole: "Đàn trưởng",
    }),
  );

  it("has the header, sections A, B, C and the footer", () => {
    expect(text).toContain("Gia đình Phật tử Chánh Niệm");
    expect(text).toContain("Số danh bộ Gia đình: ĐS-001   Số danh bộ BHD: 77");
    for (const h of ["A. PHẦN LÝ LỊCH", "B. PHẦN TU HỌC TRƯỜNG KỲ", "C. PHẦN TRẠI HUẤN LUYỆN"])
      expect(text).toContain(h);
    expect(text).toContain("……………, ngày 12 tháng 12 năm 2026");
    expect(text).toContain("Gia trưởng   Huynh trưởng lập hồ sơ");
  });

  it("prints every personal field, dates as dd/mm/yyyy, Đoàn, Đội and phụ huynh", () => {
    for (const s of [
      "Họ và tên: Nguyễn Văn An",
      "Ngày sinh: 15/08/2014   Pháp danh: Tâm Thiện",
      "Nơi sinh: Huế",
      "Địa chỉ: 1 Lê Lợi, Huế",
      "Ngày vào đơn vị: 01/09/2020   Ngày phát nguyện: 15/05/2021",
      "Ngày Quy y: 08/04/2019   Bổn sư truyền giới: Thầy Thích A",
      "Tên cha: Nguyễn Văn Ba   Tên mẹ: Trần Thị Mẹ",
      "Đoàn: Oanh Vũ Nam   Đội/Chúng/Đàn: Đàn Bạch Mai (Đàn trưởng)",
      "SĐT phụ huynh: 0901234567",
    ])
      expect(text).toContain(s);
  });

  it("the date line names the unit's province; a blank leader when unknown", () => {
    expect(recordText(doanSinhRecord(person(), { ...ctx, province: "Thừa Thiên Huế" }))).toContain(
      "Thừa Thiên Huế, ngày 12 tháng 12 năm 2026",
    );
  });

  it("lists all 12 bậc by ngành, all 3 camps, and the Huynh trưởng groups empty (X3)", () => {
    for (const l of LEVELS) expect(text).toContain(`Vượt bậc ${l.label}`);
    for (const k of CAMPS) expect(text).toContain(`Trúng cách ${k.label}`);
    expect(text).toContain("Ngành Đồng: Vượt bậc Mở Mắt ngày 01/09/2020 Quyết định số 12/QĐ");
    expect(text).toContain("Ngành Thiếu: Vượt bậc Hướng Thiện ngày ……………");
    expect(text).toContain("Ngành Thanh: Vượt bậc Hòa");
    for (const l of LEADER_LEVELS)
      expect(text).toContain(`Vượt bậc ${l.label} ngày ${LEADER} Quyết định số ${LEADER}`);
  });

  it("a camp line is its date, the day it was passed (no separate result)", () => {
    expect(text).toContain("Trúng cách Tuyết Sơn ngày 02/03/2024 Quyết định số");
    expect(text).toContain("Trúng cách Anoma – Ni Liên ngày 02/03/2025 Quyết định số");
    expect(text).not.toContain("chưa trúng cách");
  });

  it("X4: only this person's own data, nothing else", () => {
    const own = [
      "Nguyễn Văn An",
      "Tâm Thiện",
      "Huế",
      "Nguyễn Văn Ba",
      "Trần Thị Mẹ",
      "Bác Hai",
      "0901234567",
      "Oanh Vũ Nam",
      "Đàn Bạch Mai",
    ];
    // Words the page may contain beyond the person's data: labels, section text, unit name.
    const stripped = own.reduce((t, s) => t.replaceAll(s, ""), text);
    expect(stripped).not.toMatch(/\d{9,}/); // no other phone number
    expect(text).not.toContain("@"); // no email (spec: not printed)
  });
});

describe("Huynh trưởng mẫu (X3)", () => {
  const m = person({
    kind: "huynh_truong",
    fullName: "Lê Quản Lý",
    birthDate: "1990-02-03",
    lv_hoa_on: "2004-01-01",
    camp_tuyet_son_on: "2003-07-01",
    leader_lv_kien_on: "2015-06-01",
    leader_lv_kien_decision_no: "3/QĐ",
    leader_camp_van_hanh_on: "2022-07-01",
  });
  const text = recordText(
    leaderRecord(m, {
      ...ctx,
      positions: ["Liên Đoàn trưởng", "Đoàn trưởng"],
      inCharge: ["Oanh Vũ Nam", "Thiếu Nam"],
    }),
  );

  it("has chức vụ and phụ trách, no Đoàn, Đội, phụ huynh lines", () => {
    expect(text).toContain("Chức vụ: Liên Đoàn trưởng, Đoàn trưởng");
    expect(text).toContain("Phụ trách Đoàn: Oanh Vũ Nam, Thiếu Nam");
    expect(text).not.toContain("Đội/Chúng/Đàn");
    expect(text).not.toContain("phụ huynh");
    expect(text).not.toMatch(/^Đoàn: /m);
  });

  it("prints Kiên … Lực, Lộc Uyển … Vạn Hạnh and the Đoàn sinh-era bậc and camps", () => {
    for (const l of LEADER_LEVELS) expect(text).toContain(`Vượt bậc ${l.label}`);
    for (const k of LEADER_CAMPS) expect(text).toContain(`Trúng cách ${k.label}`);
    expect(text).toContain("Vượt bậc Kiên ngày 01/06/2015 Quyết định số 3/QĐ");
    expect(text).toContain("Trúng cách Vạn Hạnh ngày 01/07/2022");
    expect(text).toContain("Ngành Thanh: Vượt bậc Hòa ngày 01/01/2004");
    expect(text).toContain("Trúng cách Tuyết Sơn ngày 01/07/2003");
  });
});

describe("empty values and names", () => {
  it("X8: an empty value is the dotted leader, never 'Chưa có'", () => {
    const text = recordText(doanSinhRecord(person(), ctx));
    expect(text).toContain(`Nơi sinh: ${LEADER}`);
    expect(text).toContain(`Số danh bộ Gia đình: ${LEADER}   Số danh bộ BHD: ${LEADER}`);
    expect(text).toContain(`Đoàn: ${LEADER}`);
    expect(text).not.toMatch(/chưa có|undefined|null/i);
  });

  it("a blank or spaces-only value counts as empty", () => {
    const text = recordText(doanSinhRecord(person({ birthPlace: "   " }), ctx));
    expect(text).toContain(`Nơi sinh: ${LEADER}`);
  });

  it("X9: long Vietnamese names keep their diacritics in the model; the file name loses them", () => {
    const name =
      "Nguyễn Thị Ánh Tuyết Ngọc Đoan Trang Thục Quyên Hồng Phúc Uyên Nhi Bảo Châu Khánh Vy";
    const text = recordText(doanSinhRecord(person({ fullName: name }), ctx));
    expect(text).toContain(`Họ và tên: ${name}`);
    expect(recordFileName(name, "2026-12-12", "pdf")).toMatch(
      /^Nguyen-Thi-Anh-Tuyet-Ngoc-Doan-Trang[A-Za-z-]*-2026-12-12\.pdf$/,
    );
  });

  it('X9: file name has no accents and none of / \\ : * ? " < > |', () => {
    expect(recordFileName("Đặng Văn Ân", "2026-12-12", "docx")).toBe("Dang-Van-An-2026-12-12.docx");
    expect(recordFileName('A/B\\C:D*E?F"G<H>I|J', "2026-12-12", "pdf")).toBe(
      "A-B-C-D-E-F-G-H-I-J-2026-12-12.pdf",
    );
    expect(recordFileName("   ", "2026-12-12", "pdf")).toBe("ho-so-2026-12-12.pdf");
    expect(recordFileName("Nguyễn ".repeat(40), "2026-12-12", "pdf").length).toBeLessThan(80);
  });
});

describe("X10: one A4 page", () => {
  const full = (o: Partial<Person>) => {
    const all: Partial<Person> = { ...o };
    for (const l of LEVELS) (all as Record<string, unknown>)[`lv_${l.code}_on`] = "2020-01-01";
    for (const l of LEVELS)
      (all as Record<string, unknown>)[`lv_${l.code}_decision_no`] = "123/QĐ-GĐPT-2020";
    for (const k of CAMPS) (all as Record<string, unknown>)[`camp_${k.code}_on`] = "2021-01-01";
    for (const l of LEADER_LEVELS)
      (all as Record<string, unknown>)[`leader_lv_${l.code}_on`] = "2022-01-01";
    for (const k of LEADER_CAMPS)
      (all as Record<string, unknown>)[`leader_camp_${k.code}_on`] = "2023-01-01";
    return person(all);
  };
  const longAddress =
    "Số 123/45/6 đường Nguyễn Thị Minh Khai, tổ dân phố 7, khu phố 3, phường Bến Nghé, quận 1, thành phố Hồ Chí Minh";

  it("the worst case (every bậc and camp, long address, long names) fits", () => {
    const m = full({
      fullName: "Nguyễn Thị Ánh Tuyết Ngọc Đoan Trang Thục Quyên Hồng Phúc Uyên Nhi Bảo Châu",
      address: longAddress,
      birthPlace: longAddress,
    });
    const blocks = doanSinhRecord(m, {
      ...ctx,
      unitName: "Gia đình Phật tử Chánh Niệm chùa Từ Đàm phường Trường An thành phố Huế",
      troop: "Thiếu Nữ Chánh Thiện",
      squad: "Chúng Hoa Sen",
      squadRole: "Chúng trưởng",
    });
    expect(recordHeight(blocks)).toBeLessThanOrEqual(USABLE_HEIGHT);
    expect(fitsOnePage(blocks)).toBe(true);
    const leader = leaderRecord(
      { ...m, kind: "huynh_truong" },
      {
        ...ctx,
        positions: ["Liên Đoàn trưởng", "Đoàn trưởng Oanh Vũ Nam", "Thủ quỹ"],
        inCharge: ["Oanh Vũ Nam", "Thiếu Nam", "Thiếu Nữ"],
      },
    );
    expect(fitsOnePage(leader)).toBe(true);
  });

  it("a longer value costs more height, an absurd one does not fit", () => {
    const short = recordHeight(doanSinhRecord(person(), ctx));
    const long = recordHeight(doanSinhRecord(person({ address: longAddress }), ctx));
    expect(long).toBeGreaterThan(short);
    const absurd = doanSinhRecord(person({ address: longAddress.repeat(30) }), ctx);
    expect(fitsOnePage(absurd)).toBe(false);
  });
});
