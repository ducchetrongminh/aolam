import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { member } from "../src/db/schema";
import { RECORD_FONTS } from "../src/record-fonts";
import { doanSinhRecord, LEADER, leaderRecord, recordText } from "../src/record-page";
import { recordPdf } from "../src/record-pdf";

// Spec 009 T9: the PDF says what the page model says, on exactly one page (X1, X2, X10).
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
const ctx = { unitName: "Gia đình Phật tử Chánh Niệm", exportedOn: "2026-12-12", province: "Huế" };

const latin1 = (b: Uint8Array) => new TextDecoder("latin1").decode(b);

/** Text drawn in the page content, decoded through each font's code-point map. */
function pdfText(bytes: Uint8Array): string {
  const src = latin1(bytes);
  const content = /4 0 obj\n<<\s+\/Length \d+ >>\nstream\n([\s\S]*?)\nendstream/.exec(src)?.[1];
  const keys = Object.keys(RECORD_FONTS) as (keyof typeof RECORD_FONTS)[];
  const back = keys.map((k) => {
    const m = new Map<number, string>();
    for (const [cp, gid] of Object.entries(RECORD_FONTS[k].cmap))
      m.set(gid, String.fromCodePoint(Number(cp)));
    return m;
  });
  let out = "";
  for (const op of (content ?? "").matchAll(/\/F(\d) [\d.]+ Tf [\d.]+ [\d.]+ Td <([0-9a-f]*)>/g)) {
    const map = back[Number(op[1])] as Map<number, string>;
    for (let i = 0; i < (op[2] as string).length; i += 4)
      out += map.get(Number.parseInt((op[2] as string).slice(i, i + 4), 16)) ?? "?";
    out += "\n";
  }
  return out;
}
const squash = (s: string) =>
  s
    .replaceAll("(Ký, ghi rõ họ tên)", "")
    .toUpperCase()
    .replace(/[\s:]+/g, "")
    .replaceAll(LEADER, "");

describe("recordPdf", () => {
  const m = person({
    familyRegisterNo: "ĐS-001",
    birthDate: "2014-08-15",
    dharmaName: "Tâm Thiện",
    address: "1 Lê Lợi, Huế",
    lv_mo_mat_on: "2020-09-01",
    lv_mo_mat_decision_no: "12/QĐ",
  });
  const blocks = doanSinhRecord(m, ctx);
  const pdf = recordPdf(blocks);

  it("X1: a PDF file with one page and embedded fonts", () => {
    const s = latin1(pdf);
    expect(s.startsWith("%PDF-1.4")).toBe(true);
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(s.match(/\/Type \/Page /g)).toHaveLength(1);
    expect(s).toContain("/FontFile2");
    expect(s).not.toContain("/Courier");
    expect(pdf.length).toBeLessThan(150_000);
  });

  it("X1, X2: its text is the model's text", () => {
    expect(squash(pdfText(pdf))).toBe(squash(recordText(blocks)));
    expect(pdfText(pdf)).toContain("Nguyễn Văn An");
    expect(pdfText(pdf)).toContain("A. PHẦN LÝ LỊCH");
    expect(pdfText(pdf)).not.toContain("Chưa có");
  });

  it("the Huynh trưởng mẫu too", () => {
    const l = person({ kind: "huynh_truong", fullName: "Trần Thị Ánh Tuyết" });
    const b = leaderRecord(l, { ...ctx, positions: ["Thư ký"], inCharge: ["Oanh Vũ Nam"] });
    expect(squash(pdfText(recordPdf(b)))).toBe(squash(recordText(b)));
  });

  it("a very long value wraps and nothing is lost", () => {
    const long = "Số 123 đường Nguyễn Thị Minh Khai khu phố Tân Hưng phường Bến Nghé ".repeat(2);
    const b = doanSinhRecord(person({ address: long }), ctx);
    expect(squash(pdfText(recordPdf(b)))).toBe(squash(recordText(b)));
  });
});
