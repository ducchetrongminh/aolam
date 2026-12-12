import { describe, expect, it } from "vitest";
// @ts-expect-error plain browser ES module, no types
import { canCompressImage, LEVELS, pickSmaller, resizeTo } from "../public/image-compress.js";
// @ts-expect-error plain browser ES module, no types
import { looksLikeScan } from "../public/pdf-scan.js";

describe("resizeTo", () => {
  it("fits the long side into 2000 px, keeping the ratio (4000×3000 → 2000×1500)", () => {
    expect(resizeTo(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(resizeTo(3000, 4000, 2000)).toEqual({ width: 1500, height: 2000 });
  });
  it("never enlarges and never reaches 0", () => {
    expect(resizeTo(800, 600, 2000)).toEqual({ width: 800, height: 600 });
    expect(resizeTo(10000, 1, 2000)).toEqual({ width: 2000, height: 1 });
  });
});

describe("levels", () => {
  it("Vừa is 2000 px / 0.8, Nhỏ is 1280 px / 0.7, Gốc changes nothing", () => {
    expect(LEVELS.vua).toEqual({ side: 2000, quality: 0.8 });
    expect(LEVELS.nho).toEqual({ side: 1280, quality: 0.7 });
    expect(LEVELS.goc).toBeNull();
  });
  it("compresses photos only: video, GIF, PDF and the rest go unchanged", () => {
    for (const t of ["image/jpeg", "image/png", "image/webp"])
      expect(canCompressImage(t)).toBe(true);
    for (const t of ["video/mp4", "image/gif", "application/pdf", "application/zip", ""])
      expect(canCompressImage(t)).toBe(false);
  });
});

describe("pickSmaller", () => {
  it("uses the result only when smaller than the original", () => {
    const orig = { size: 100 };
    expect(pickSmaller(orig, { size: 60 })).toEqual({ size: 60 });
    expect(pickSmaller(orig, { size: 100 })).toBe(orig);
    expect(pickSmaller(orig, { size: 140 })).toBe(orig);
    expect(pickSmaller(orig, null)).toBe(orig);
  });
});

describe("looksLikeScan", () => {
  it("is a scan when the first pages hold almost no text", () => {
    expect(looksLikeScan([0, 3, 0])).toBe(true);
    expect(looksLikeScan([0, 900, 0])).toBe(false);
    expect(looksLikeScan([1200])).toBe(false);
    expect(looksLikeScan([])).toBe(false);
  });
});
