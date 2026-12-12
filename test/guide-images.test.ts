import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GUIDE } from "../src/guide-content";

const DIR = "public/img/huong-dan";

/** Width and height from the JPEG's start-of-frame marker. */
function jpegSize(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error("not a JPEG");
    const marker = buf[i + 1] as number;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error("no size");
}

describe("guide images (spec 010 A12)", () => {
  const files = readdirSync(DIR).filter((f) => !f.startsWith("."));

  it("every file is a JPEG of at most 150 KB and 1000 px on the long side", () => {
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) {
      expect(f, f).toMatch(/\.jpg$/);
      expect(statSync(`${DIR}/${f}`).size, f).toBeLessThanOrEqual(150 * 1024);
      const { width, height } = jpegSize(readFileSync(`${DIR}/${f}`));
      expect(Math.max(width, height), f).toBeLessThanOrEqual(1000);
    }
  });

  it("every image used by an article exists, and its width and height are the file's", () => {
    for (const a of GUIDE)
      for (const img of a.images ?? []) {
        expect(files, img.file).toContain(img.file);
        const real = jpegSize(readFileSync(`${DIR}/${img.file}`));
        expect({ width: img.width, height: img.height }, img.file).toEqual(real);
      }
  });
});
