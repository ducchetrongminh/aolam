import { RECORD_FONTS } from "./record-fonts";
import { type Block, type Field, LINE, PAGE } from "./record-page";

// The PDF of a person's record (spec 009 T9, ADR 0020): the blocks of `record-page.ts` drawn on
// one A4 page by our own small PDF 1.4 writer. Text is Liberation Serif (Tinos's design, OFL),
// embedded as a subset TrueType font (CIDFontType2, Identity-H) built ahead of time by
// `scripts/build-record-fonts.py`, so a request parses no font and compresses nothing. An empty
// value is a dotted leader, to write by hand; a filled one has none (same as the Word file).

type FontKey = keyof typeof RECORD_FONTS;
const FONT_KEYS = Object.keys(RECORD_FONTS) as FontKey[];
const PT = 72 / 25.4; // points per mm
const SIZE = 11; // pt
const MM = (pt: number) => pt / PT;

const gidOf = (font: FontKey, ch: string) => {
  const cmap = RECORD_FONTS[font].cmap;
  return cmap[String(ch.codePointAt(0))] ?? cmap["32"] ?? 0;
};

class Canvas {
  ops: string[] = [];
  used = new Map<FontKey, Map<number, number>>(); // font -> gid -> code point

  width(font: FontKey, size: number, s: string): number {
    const f = RECORD_FONTS[font];
    let w = 0;
    for (const ch of s) w += f.widths[gidOf(font, ch)] ?? 0;
    return MM((w * size) / f.upm);
  }

  /** Text with its left end at `x` mm and its baseline `y` mm from the top of the page. */
  text(font: FontKey, size: number, x: number, y: number, s: string) {
    if (!s) return;
    const map = this.used.get(font) ?? new Map<number, number>();
    this.used.set(font, map);
    let hex = "";
    for (const ch of s) {
      const g = gidOf(font, ch);
      map.set(g, ch.codePointAt(0) ?? 32);
      hex += g.toString(16).padStart(4, "0");
    }
    const idx = FONT_KEYS.indexOf(font);
    this.ops.push(
      `BT /F${idx} ${size} Tf ${(x * PT).toFixed(2)} ${((PAGE.height - y) * PT).toFixed(2)} Td <${hex}> Tj ET`,
    );
  }

  /** A dotted line from `x0` to `x1` mm, just below the baseline `y`. */
  leader(x0: number, x1: number, y: number) {
    if (x1 - x0 < 2) return;
    const yy = ((PAGE.height - y - 0.6) * PT).toFixed(2);
    this.ops.push(
      `q 0.5 w 1 J [0 2.2] 0 d ${(x0 * PT).toFixed(2)} ${yy} m ${(x1 * PT).toFixed(2)} ${yy} l S Q`,
    );
  }

  rect(x: number, y: number, w: number, h: number) {
    this.ops.push(
      `q 0.6 w ${(x * PT).toFixed(2)} ${((PAGE.height - y - h) * PT).toFixed(2)} ${(w * PT).toFixed(2)} ${(h * PT).toFixed(2)} re S Q`,
    );
  }
}

const X0 = PAGE.marginX;
const X1 = PAGE.width - PAGE.marginX;
const PHOTO = { w: 30, h: 40 };
const BESIDE_X1 = X1 - PHOTO.w - 4;
const LABEL_FONT: FontKey = "regular";

/** Wrap `s` to lines: the first `first` mm wide, the others `rest`; a word too long is cut. */
function wrap(c: Canvas, font: FontKey, s: string, first: number, rest: number): string[] {
  const lines: string[] = [];
  let cur = "";
  let max = first;
  const push = () => {
    lines.push(cur);
    cur = "";
    max = rest;
  };
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (c.width(font, SIZE, next) <= max) {
      cur = next;
      continue;
    }
    if (cur) push();
    cur = word;
    while (c.width(font, SIZE, cur) > max && cur.length > 1) {
      let k = cur.length - 1;
      while (k > 1 && c.width(font, SIZE, cur.slice(0, k)) > max) k--;
      lines.push(cur.slice(0, k));
      cur = cur.slice(k);
      max = rest;
    }
  }
  if (cur || lines.length === 0) lines.push(cur);
  return lines;
}

/** One "Label: value" in the column [x0, x1] from `top`; returns the lines used. */
function drawField(c: Canvas, f: Field, x0: number, x1: number, top: number): number {
  const base = top + LINE.field * 0.72;
  const label = `${f.label}: `;
  const lw = c.width(LABEL_FONT, SIZE, label);
  c.text(LABEL_FONT, SIZE, x0, base, label);
  if (!f.value) {
    c.leader(x0 + lw, x1, base);
    return 1;
  }
  const lines = wrap(c, "bold", f.value, x1 - x0 - lw, x1 - x0);
  lines.forEach((l, i) => {
    c.text("bold", SIZE, i === 0 ? x0 + lw : x0, base + i * LINE.field, l);
  });
  return lines.length;
}

const ENTRY_DATE_X = X0 + 62;
const ENTRY_DECISION_X = X0 + 106;

function drawEntry(c: Canvas, b: Extract<Block, { t: "entry" }>, top: number) {
  const base = top + LINE.entry * 0.72;
  c.text(LABEL_FONT, SIZE, X0, base, b.label);
  c.text(LABEL_FONT, SIZE, ENTRY_DATE_X, base, "ngày ");
  const dx = ENTRY_DATE_X + c.width(LABEL_FONT, SIZE, "ngày ");
  if (b.on) c.text("bold", SIZE, dx, base, b.on);
  else c.leader(dx, ENTRY_DECISION_X - 3, base);
  const label = "Quyết định số ";
  c.text(LABEL_FONT, SIZE, ENTRY_DECISION_X, base, label);
  const vx = ENTRY_DECISION_X + c.width(LABEL_FONT, SIZE, label);
  if (b.decision) c.text("bold", SIZE, vx, base, b.decision);
  else c.leader(vx, X1, base);
}

/** Draw all blocks on the canvas; returns the y (mm from the top) where the content ends. */
function layout(c: Canvas, blocks: Block[]): number {
  let y: number = PAGE.marginY;
  let photoBottom = 0;
  let right = X1;
  const centre = (font: FontKey, size: number, s: string, h: number) =>
    c.text(font, size, (PAGE.width - c.width(font, size, s)) / 2, y + h * 0.72, s);
  for (const b of blocks) {
    switch (b.t) {
      case "unit": {
        const lines = wrap(c, "bold", b.text.toUpperCase(), X1 - X0 - 10, X1 - X0 - 10);
        for (const l of lines) {
          centre("bold", 13, l, LINE.unit);
          y += LINE.unit;
        }
        break;
      }
      case "title":
        centre("bold", 16, b.text, LINE.title);
        y += LINE.title;
        break;
      case "numbers": {
        const mid = (X0 + X1) / 2;
        const n = Math.max(
          drawField(c, { label: "Số danh bộ Gia đình", value: b.family }, X0, mid - 4, y),
          drawField(c, { label: "Số danh bộ BHD", value: b.bhd }, mid, X1, y),
        );
        y += LINE.field * n;
        break;
      }
      case "heading":
        if (b.text.startsWith("B.")) {
          right = X1;
          y = Math.max(y, photoBottom + 2);
        }
        c.text("bold", 12, X0, y + LINE.heading * 0.8, b.text);
        y += LINE.heading;
        break;
      case "subheading":
        c.text("bolditalic", SIZE, X0, y + LINE.subheading * 0.72, b.text);
        y += LINE.subheading;
        break;
      case "photo": {
        c.rect(X1 - PHOTO.w, y + 1, PHOTO.w, PHOTO.h);
        const t = "Ảnh 3×4";
        c.text(
          "italic",
          SIZE,
          X1 - PHOTO.w / 2 - c.width("italic", SIZE, t) / 2,
          y + 1 + PHOTO.h / 2,
          t,
        );
        photoBottom = y + 1 + PHOTO.h;
        right = BESIDE_X1;
        break;
      }
      case "field":
        y += LINE.field * drawField(c, b.field, X0, right, y);
        break;
      case "pair": {
        const mid = (X0 + right) / 2;
        const n = Math.max(
          drawField(c, b.left, X0, mid - 4, y),
          drawField(c, b.right, mid, right, y),
        );
        y += LINE.field * n;
        break;
      }
      case "entry":
        if (b.group) {
          c.text("italic", SIZE, X0, y + LINE.group * 0.75, b.group);
          y += LINE.group;
        }
        drawEntry(c, b, y);
        y += LINE.entry;
        break;
      case "date":
        y += 5;
        c.text("italic", SIZE, X1 - c.width("italic", SIZE, b.text), y + LINE.field * 0.72, b.text);
        y += LINE.field;
        break;
      case "signatures": {
        const at = (frac: number, font: FontKey, size: number, s: string, dy: number) =>
          c.text(font, size, X0 + (X1 - X0) * frac - c.width(font, size, s) / 2, y + dy, s);
        at(0.25, "bold", SIZE, b.left, 4);
        at(0.75, "bold", SIZE, b.right, 4);
        at(0.25, "italic", 9, "(Ký, ghi rõ họ tên)", 9);
        at(0.75, "italic", 9, "(Ký, ghi rõ họ tên)", 9);
        y += 24;
        break;
      }
    }
  }
  return y;
}

// ---- PDF file ----

const enc = new TextEncoder();
const b64 = (s: string) => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");

function stream(dict: string, data: Uint8Array): Uint8Array {
  const head = enc.encode(`<< ${dict} /Length ${data.length} >>\nstream\n`);
  const tail = enc.encode("\nendstream");
  const out = new Uint8Array(head.length + data.length + tail.length);
  out.set(head);
  out.set(data, head.length);
  out.set(tail, head.length + data.length);
  return out;
}

/** The `.pdf` bytes of one record. */
export function recordPdf(blocks: Block[]): Uint8Array {
  const c = new Canvas();
  layout(c, blocks);

  // Objects, numbered from 1: Catalog, Pages, Page, content; then five per font used.
  const fontRefs: string[] = [];
  const fontObjects: (string | Uint8Array)[] = [];
  let next = 5;
  for (const [idx, key] of FONT_KEYS.entries()) {
    const used = c.used.get(key);
    if (!used) continue;
    const f = RECORD_FONTS[key];
    const [type0, cid, desc, file, uni] = [next, next + 1, next + 2, next + 3, next + 4];
    next += 5;
    fontRefs.push(`/F${idx} ${type0} 0 R`);
    const name = `AOLAMSerif-${key}`;
    const gids = [...used.keys()].sort((a, b) => a - b);
    const scale = 1000 / f.upm;
    const w = gids.map((g) => `${g} [${Math.round((f.widths[g] ?? 0) * scale)}]`).join(" ");
    const bf = gids.map((g) => `<${hex4(g)}> <${hex4(used.get(g) ?? 32)}>`).join("\n");
    fontObjects.push(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`,
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /DW 1000 /W [${w}] >>`,
      `<< /Type /FontDescriptor /FontName /${name} /Flags 6 /FontBBox [-200 -300 1200 1000] /ItalicAngle ${key.includes("italic") ? -12 : 0} /Ascent ${Math.round(f.ascent * scale)} /Descent ${Math.round(f.descent * scale)} /CapHeight 662 /StemV 80 /FontFile2 ${file} 0 R >>`,
      stream(`/Filter /FlateDecode /Length1 ${f.len}`, b64(f.z)),
      stream(
        "",
        enc.encode(
          `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange ${gids.length} beginbfchar\n${bf}\nendbfchar endcmap CMapName currentdict /CMap defineresource pop end end`,
        ),
      ),
    );
  }
  const objects: (string | Uint8Array)[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(PAGE.width * PT).toFixed(2)} ${(PAGE.height * PT).toFixed(2)}] /Contents 4 0 R /Resources << /Font << ${fontRefs.join(" ")} >> >> >>`,
    stream("", enc.encode(c.ops.join("\n"))),
    ...fontObjects,
  ];

  const parts: Uint8Array[] = [enc.encode("%PDF-1.4\n")];
  const offsets: number[] = [];
  let pos = parts[0]?.length ?? 0;
  for (const [i, o] of objects.entries()) {
    offsets.push(pos);
    const body = typeof o === "string" ? enc.encode(o) : o;
    for (const p of [enc.encode(`${i + 1} 0 obj\n`), body, enc.encode("\nendobj\n")]) {
      parts.push(p);
      pos += p.length;
    }
  }
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  parts.push(enc.encode(xref));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
