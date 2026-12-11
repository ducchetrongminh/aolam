import { describe, expect, it } from "vitest";
import { bare, bareStack, cleanDebug, DEBUG_MAX_BYTES } from "../src/feedback-debug";

const j = (o: unknown) => JSON.stringify(o);

describe("cleanDebug (spec 008: no field contents, no query strings, no unknown keys)", () => {
  it("keeps the known keys and drops everything else", () => {
    const out = cleanDebug(
      j({
        trang: "/don-vi/1/diem-danh?name=Nguyen#x",
        trinh_duyet: "UA",
        ho_ten: "Nguyễn Văn A",
        cookie: "session=abc",
        yeu_cau_gan_day: [{ duong_dan: "/a?q=ten", ma: 500, ms: 12, body: "secret" }],
      }),
    );
    expect(out).toEqual({
      trang: "/don-vi/1/diem-danh",
      trinh_duyet: "UA",
      yeu_cau_gan_day: [{ duong_dan: "/a", ma: 500, ms: 12 }],
    });
    expect(JSON.stringify(out)).not.toMatch(/Nguyễn|session=|secret|name=/);
  });

  it("keeps the last 5 requests, cuts messages at 300 and stacks at 1500", () => {
    const out = cleanDebug(
      j({
        loi_gan_nhat: {
          ten: "TypeError",
          thong_bao: "x".repeat(900),
          tep: "https://aolam.example/app.js?v=3",
          dong: 8,
          cot: 14,
          stack: `TypeError: boom\n    at f (https://aolam.example/app.js?v=3:8:14)\n${"y".repeat(4000)}`,
        },
        yeu_cau_gan_day: Array.from({ length: 9 }, (_, i) => ({
          duong_dan: `/p${i}`,
          ma: 200,
          ms: 1,
        })),
      }),
    ) as { loi_gan_nhat: Record<string, unknown>; yeu_cau_gan_day: { duong_dan: string }[] };
    expect((out.loi_gan_nhat.thong_bao as string).length).toBe(300);
    expect(out.loi_gan_nhat.tep).toBe("/app.js");
    expect(out.loi_gan_nhat).toMatchObject({ dong: 8, cot: 14, ten: "TypeError" });
    const stack = out.loi_gan_nhat.stack as string;
    expect(stack.length).toBeLessThanOrEqual(1500);
    expect(stack).toContain("at f (/app.js:8:14)");
    expect(out.yeu_cau_gan_day.map((r) => r.duong_dan)).toEqual([
      "/p4",
      "/p5",
      "/p6",
      "/p7",
      "/p8",
    ]);
  });

  it("returns null for junk, arrays, and anything over 8 KB", () => {
    expect(cleanDebug(undefined)).toBeNull();
    expect(cleanDebug("")).toBeNull();
    expect(cleanDebug("{not json")).toBeNull();
    expect(cleanDebug("[1]")).toBeNull();
    expect(cleanDebug(j({ trinh_duyet: "x".repeat(DEBUG_MAX_BYTES) }))).toBeNull();
  });

  it("ignores wrong types", () => {
    expect(cleanDebug(j({ trang: 5, loi_gan_nhat: { dong: "8" }, yeu_cau_gan_day: "x" }))).toEqual({
      yeu_cau_gan_day: [],
    });
  });
});

describe("bare / bareStack", () => {
  it("drops host, query and fragment", () => {
    expect(bare("https://h.example/a/b.js?x=1#y")).toBe("/a/b.js");
    expect(bare("/a?b")).toBe("/a");
    expect(bare("http://")).toBeUndefined();
    expect(bareStack("at f (https://h.example/a.js?v=1:2:3)")).toBe("at f (/a.js:2:3)");
  });
});
