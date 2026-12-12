import { type Block, type Field, PAGE } from "./record-page";
import { writeZip } from "./xlsx";

// The Word file of a person's record (spec 009 T8, ADR 0020): the blocks of `record-page.ts`
// as WordprocessingML, through the same `writeZip` as the Excel files. A4 portrait, Times New
// Roman 11 pt, values bold over dotted leaders (tab stops with a dot leader), the photo box as a
// frame at the right of section A. An empty value is only the leader, to write by hand.

const twips = (mm: number) => Math.round(mm * 56.693);
const WIDTH = twips(PAGE.width - 2 * PAGE.marginX); // text width
const PHOTO = { w: twips(30), h: twips(40) };
const BESIDE_PHOTO = PHOTO.w + 220; // right indent of the lines beside the photo

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type RunOpts = { b?: boolean; i?: boolean; sz?: number };
const run = (text: string, o: RunOpts = {}) =>
  `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const tab = `<w:r><w:tab/></w:r>`;

type Stop = { pos: number; val?: "left" | "right" | "center"; dots?: boolean };
type ParaOpts = {
  jc?: "center" | "right";
  before?: number;
  after?: number;
  stops?: Stop[];
  indentRight?: number;
  keep?: boolean;
};
const para = (runs: string, o: ParaOpts = {}) =>
  `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}${
    o.stops?.length
      ? `<w:tabs>${o.stops.map((s) => `<w:tab w:val="${s.val ?? "left"}" ${s.dots ? 'w:leader="dot" ' : ""}w:pos="${s.pos}"/>`).join("")}</w:tabs>`
      : ""
  }<w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 40}"/>${
    o.indentRight ? `<w:ind w:right="${o.indentRight}"/>` : ""
  }${o.jc ? `<w:jc w:val="${o.jc}"/>` : ""}</w:pPr>${runs}</w:p>`;

/** "Label: value" (value bold) followed by a tab that draws the dotted leader up to a stop. */
const fieldRuns = (f: Field) =>
  run(`${f.label}: `) + (f.value ? run(f.value, { b: true }) : "") + tab;

function blockXml(b: Block, besidePhoto: boolean): string {
  const right = WIDTH - (besidePhoto ? BESIDE_PHOTO : 0);
  const ind = besidePhoto ? BESIDE_PHOTO : undefined;
  switch (b.t) {
    case "unit":
      return para(run(b.text.toUpperCase(), { b: true, sz: 26 }), { jc: "center", after: 40 });
    case "title":
      return para(run(b.text, { b: true, sz: 32 }), { jc: "center", after: 100 });
    case "numbers": {
      const mid = Math.round(WIDTH / 2);
      return para(
        fieldRuns({ label: "Số danh bộ Gia đình", value: b.family }) +
          tab +
          fieldRuns({ label: "Số danh bộ BHD", value: b.bhd }),
        {
          stops: [
            { pos: mid - 200, dots: !b.family },
            { pos: mid },
            { pos: WIDTH, val: "right", dots: !b.bhd },
          ],
          after: 80,
        },
      );
    }
    case "heading":
      return para(run(b.text, { b: true, sz: 24 }), { before: 120, after: 60, keep: true });
    case "subheading":
      return para(run(b.text, { b: true, i: true }), { before: 40, after: 20, keep: true });
    case "photo":
      return `<w:p><w:pPr><w:framePr w:w="${PHOTO.w}" w:h="${PHOTO.h}" w:hRule="exact" w:wrap="around" w:vAnchor="text" w:hAnchor="margin" w:xAlign="right" w:y="40"/><w:pBdr><w:top w:val="single" w:sz="6" w:space="1" w:color="000000"/><w:left w:val="single" w:sz="6" w:space="4" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/><w:right w:val="single" w:sz="6" w:space="4" w:color="000000"/></w:pBdr><w:spacing w:before="${Math.round(PHOTO.h / 2) - 200}" w:after="0"/><w:jc w:val="center"/></w:pPr>${run("Ảnh 3×4", { i: true })}</w:p>`;
    case "field":
      return para(fieldRuns(b.field), {
        stops: [{ pos: right, val: "right", dots: !b.field.value }],
        indentRight: ind,
      });
    case "pair": {
      const mid = Math.round(right / 2);
      return para(fieldRuns(b.left) + tab + fieldRuns(b.right), {
        stops: [
          { pos: mid - 200, dots: !b.left.value },
          { pos: mid },
          { pos: right, val: "right", dots: !b.right.value },
        ],
        indentRight: ind,
      });
    }
    case "entry": {
      const out: string[] = [];
      if (b.group)
        out.push(para(run(`${b.group}`, { i: true }), { before: 30, after: 10, keep: true }));
      out.push(
        para(
          run(b.label) +
            tab +
            run("ngày ") +
            (b.on ? run(b.on, { b: true }) : "") +
            tab +
            tab +
            run("Quyết định số ") +
            (b.decision ? run(b.decision, { b: true }) : "") +
            tab,
          {
            stops: [
              { pos: 3500 },
              { pos: 5800, dots: !b.on },
              { pos: 6000 },
              { pos: WIDTH, val: "right", dots: !b.decision },
            ],
            after: 20,
          },
        ),
      );
      return out.join("");
    }
    case "date":
      return para(run(b.text, { i: true }), { jc: "right", before: 160, after: 40 });
    case "signatures":
      return (
        para(tab + run(b.left, { b: true }) + tab + run(b.right, { b: true }), {
          stops: [
            { pos: Math.round(WIDTH * 0.25), val: "center" },
            { pos: Math.round(WIDTH * 0.75), val: "center" },
          ],
          after: 0,
        }) +
        para(
          tab +
            run("(Ký, ghi rõ họ tên)", { i: true, sz: 18 }) +
            tab +
            run("(Ký, ghi rõ họ tên)", { i: true, sz: 18 }),
          {
            stops: [
              { pos: Math.round(WIDTH * 0.25), val: "center" },
              { pos: Math.round(WIDTH * 0.75), val: "center" },
            ],
            after: 0,
          },
        )
      );
  }
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** The `.docx` bytes of one record. */
export function recordDocx(blocks: Block[]): Uint8Array {
  // Section A (from the photo to the next heading) is narrowed beside the photo box.
  let beside = false;
  const body = blocks
    .map((b) => {
      if (b.t === "photo") beside = true;
      else if (b.t === "heading" && beside && b.text.startsWith("B.")) beside = false;
      return blockXml(b, beside && b.t !== "photo");
    })
    .join("");
  const document = `${XML}<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="${twips(PAGE.width)}" w:h="${twips(PAGE.height)}"/><w:pgMar w:top="${twips(PAGE.marginY)}" w:right="${twips(PAGE.marginX)}" w:bottom="${twips(PAGE.marginY)}" w:left="${twips(PAGE.marginX)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const styles = `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`;
  return writeZip([
    {
      name: "[Content_Types].xml",
      data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    },
    {
      name: "word/_rels/document.xml.rels",
      data: `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "word/document.xml", data: document },
    { name: "word/styles.xml", data: styles },
  ]);
}
