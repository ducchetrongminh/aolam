import { describe, expect, it } from "vitest";
// @ts-expect-error plain browser ES module, no types
import { buildPdf } from "../public/pdf-assemble.js";

const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9]); // not decodable; the writer does not care
const text = (b: Uint8Array) => Buffer.from(b).toString("latin1");

describe("buildPdf", () => {
  const pdf: Uint8Array = buildPdf([
    { jpeg: jpeg(1), width: 1500, height: 2000 },
    { jpeg: jpeg(2), width: 2000, height: 1500 },
    { jpeg: jpeg(3), width: 1000, height: 1000 },
  ]);
  const s = text(pdf);

  it("starts with the header and ends with startxref and %%EOF", () => {
    expect(s.startsWith("%PDF-1.4\n")).toBe(true);
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("lists the pages in the order given, with sizes from the images (150 dpi)", () => {
    const kids = /\/Kids \[([^\]]*)\]/.exec(s)?.[1]?.match(/\d+ 0 R/g);
    expect(kids).toEqual(["3 0 R", "6 0 R", "9 0 R"]);
    expect(s).toContain("/Count 3");
    expect(s).toContain("/MediaBox [0 0 720 960]");
    expect(s).toContain("/MediaBox [0 0 960 720]");
    expect(s).toContain("/Width 1500 /Height 2000");
  });

  it("has a cross-reference table whose offsets point at each object", () => {
    const start = Number(/startxref\n(\d+)\n/.exec(s)?.[1]);
    expect(s.slice(start, start + 4)).toBe("xref");
    const rows = s.slice(start).split("\n").slice(3); // after "xref", "0 N", free entry
    const size = Number(/\/Size (\d+)/.exec(s)?.[1]);
    expect(size).toBe(3 + 3 * 3);
    for (let n = 1; n < size; n++) {
      const off = Number((rows[n - 1] ?? "").slice(0, 10));
      expect(s.slice(off, off + `${n} 0 obj`.length)).toBe(`${n} 0 obj`);
    }
  });

  it("embeds each JPEG untouched with the right /Length", () => {
    for (const n of [1, 2, 3]) {
      const i = pdf.findIndex((b, k) => b === 0xff && pdf[k + 1] === 0xd8 && pdf[k + 2] === n);
      expect(i).toBeGreaterThan(0);
      expect(Array.from(pdf.slice(i, i + 5))).toEqual([0xff, 0xd8, n, 0xff, 0xd9]);
    }
    expect(s).toContain("/Filter /DCTDecode /Length 5");
  });

  it("refuses an empty list", () => {
    expect(() => buildPdf([])).toThrow();
  });
});
