import type { member } from "./db/schema";
import {
  BRANCH_CODES,
  CAMPS,
  campDecisionCol,
  campOnCol,
  LEADER_CAMPS,
  LEADER_LEVELS,
  LEVELS,
  leaderCampDecisionCol,
  leaderCampOnCol,
  leaderLevelDecisionCol,
  leaderLevelOnCol,
  levelDecisionCol,
  levelOnCol,
} from "./levels";
import { formatDate } from "./member-rules";

// The đoàn phả page of one person (spec 009, plan 009 "Record model"): a list of typed blocks, no
// database, no Hono, no file format. `record-docx.ts` and `record-pdf.ts` draw the same blocks, so
// the two files agree and the content of each mẫu is unit-tested as text. A value that is not
// recorded stays `undefined`: the renderers draw a dotted leader (to write by hand), never
// "Chưa có". Only this person's own data goes in: the caller passes the member row and a few
// names of the unit, never anyone else.

type Person = typeof member.$inferSelect;

export type Field = { label: string; value?: string };

export type Block =
  | { t: "unit"; text: string }
  | { t: "title"; text: string }
  | { t: "numbers"; family?: string; bhd?: string }
  | { t: "heading"; text: string }
  | { t: "subheading"; text: string }
  | { t: "photo" }
  | { t: "field"; field: Field }
  | { t: "pair"; left: Field; right: Field }
  /** A bậc or camp line: label, date, decision number; `group` (ngành) names the first line of its run. */
  | { t: "entry"; label: string; on?: string; decision?: string; note?: string; group?: string }
  | { t: "date"; text: string }
  | { t: "signatures"; left: string; right: string };

/** What the caller knows beyond the member row (names only; the row has ids). */
export type RecordContext = {
  unitName: string;
  /** `YYYY-MM-DD`, the day the file is made. */
  exportedOn: string;
  /** Province or city of the unit, written before the date at the foot ("Huế, ngày …"). */
  province?: string;
  /** Đoàn sinh: name of the Đoàn, of the Đội/Chúng/Đàn, and the role in it ("Đội trưởng"). */
  troop?: string;
  squad?: string;
  squadRole?: string;
  /** Huynh trưởng: chức vụ and the Đoàn in charge, as names. */
  positions?: string[];
  inCharge?: string[];
};

/** The dotted leader a renderer draws for an empty value, as text in tests and plain output. */
export const LEADER = "……………";

const value = (s: string | null | undefined): string | undefined => {
  const t = s?.trim();
  return t ? t : undefined;
};
const dateValue = (d: string | null | undefined) => (d ? formatDate(d) : undefined);
const field = (label: string, v: string | null | undefined): Block => ({
  t: "field",
  field: { label, value: value(v) },
});
const pair = (l: Field, r: Field): Block => ({ t: "pair", left: l, right: r });
const f = (label: string, v: string | null | undefined): Field => ({ label, value: value(v) });

const BRANCH_TITLE: Record<(typeof BRANCH_CODES)[number], string> = {
  dong: "Ngành Đồng",
  thieu: "Ngành Thiếu",
  thanh: "Ngành Thanh",
};

const common = (m: Person, c: RecordContext): Block[] => [
  { t: "unit", text: c.unitName },
  { t: "title", text: "HỒ SƠ ĐOÀN PHẢ" },
  { t: "numbers", family: value(m.familyRegisterNo), bhd: value(m.bhdRegisterNo) },
];

/** Section A lines shared by both mẫu, in the printed book's order. */
const personal = (m: Person): Block[] => [
  field("Họ và tên", m.fullName),
  pair(f("Ngày sinh", dateValue(m.birthDate)), f("Pháp danh", m.dharmaName)),
  field("Nơi sinh", m.birthPlace),
  field("Địa chỉ", m.address),
  pair(f("Ngày vào đơn vị", dateValue(m.joinedOn)), f("Ngày phát nguyện", dateValue(m.vowOn))),
  pair(f("Ngày Quy y", dateValue(m.refugeOn)), f("Bổn sư truyền giới", m.ordinationMaster)),
  pair(f("Tên cha", m.fatherName), f("Tên mẹ", m.motherName)),
];

/** B and C: the same for both mẫu; a Huynh trưởng's group 1 is their years as a Đoàn sinh. */
function training(m: Person): Block[] {
  const blocks: Block[] = [{ t: "heading", text: "B. PHẦN TU HỌC TRƯỜNG KỲ" }];
  blocks.push({ t: "subheading", text: "1. Đoàn sinh" });
  for (const b of BRANCH_CODES) {
    for (const [i, l] of LEVELS.filter((x) => x.branch === b).entries())
      blocks.push({
        t: "entry",
        label: `Vượt bậc ${l.label}`,
        on: dateValue(m[levelOnCol(l.code)]),
        decision: value(m[levelDecisionCol(l.code)]),
        group: i === 0 ? BRANCH_TITLE[b] : undefined,
      });
  }
  blocks.push({ t: "subheading", text: "2. Huynh trưởng" });
  for (const l of LEADER_LEVELS)
    blocks.push({
      t: "entry",
      label: `Vượt bậc ${l.label}`,
      on: dateValue(m[leaderLevelOnCol(l.code)]),
      decision: value(m[leaderLevelDecisionCol(l.code)]),
    });

  blocks.push({ t: "heading", text: "C. PHẦN TRẠI HUẤN LUYỆN" });
  blocks.push({ t: "subheading", text: "1. Đoàn sinh" });
  for (const k of CAMPS) {
    blocks.push({
      t: "entry",
      label: `Trúng cách ${k.label}`,
      on: dateValue(m[campOnCol(k.code)]),
      decision: value(m[campDecisionCol(k.code)]),
    });
  }
  blocks.push({ t: "subheading", text: "2. Huynh trưởng" });
  for (const k of LEADER_CAMPS)
    blocks.push({
      t: "entry",
      label: `Trúng cách ${k.label}`,
      on: dateValue(m[leaderCampOnCol(k.code)]),
      decision: value(m[leaderCampDecisionCol(k.code)]),
    });
  return blocks;
}

const footer = (c: RecordContext): Block[] => {
  const [y, mo, d] = [
    c.exportedOn.slice(0, 4),
    c.exportedOn.slice(5, 7),
    c.exportedOn.slice(8, 10),
  ];
  return [
    { t: "date", text: `${c.province ?? "……………"}, ngày ${Number(d)} tháng ${Number(mo)} năm ${y}` },
    { t: "signatures", left: "Gia trưởng", right: "Huynh trưởng lập hồ sơ" },
  ];
};

/** The mẫu of a Đoàn sinh (the caller checks `m.kind`). */
export function doanSinhRecord(m: Person, c: RecordContext): Block[] {
  const squad = [c.squad, c.squadRole && c.squad ? `(${c.squadRole})` : undefined]
    .filter(Boolean)
    .join(" ");
  return [
    ...common(m, c),
    { t: "heading", text: "A. PHẦN LÝ LỊCH" },
    { t: "photo" },
    ...personal(m),
    pair(f("Đoàn", c.troop), f("Đội/Chúng/Đàn", squad)),
    field("SĐT phụ huynh", m.guardianPhone),
    ...training(m),
    ...footer(c),
  ];
}

/** The mẫu of a Huynh trưởng: chức vụ and phụ trách instead of Đoàn, Đội and phụ huynh; no email. */
export function leaderRecord(m: Person, c: RecordContext): Block[] {
  return [
    ...common(m, c),
    { t: "heading", text: "A. PHẦN LÝ LỊCH" },
    { t: "photo" },
    ...personal(m),
    field("Chức vụ", c.positions?.join(", ")),
    field("Phụ trách Đoàn", c.inCharge?.join(", ")),
    ...training(m),
    ...footer(c),
  ];
}

// ---- Plain text (tests, and the check that both files say the same) ----

const fieldText = (x: Field) => `${x.label}: ${x.value ?? LEADER}`;

/** One block as text lines; a renderer's text must equal this. */
export function blockText(b: Block): string[] {
  switch (b.t) {
    case "unit":
    case "title":
    case "heading":
    case "subheading":
    case "date":
      return [b.text];
    case "numbers":
      return [`Số danh bộ Gia đình: ${b.family ?? LEADER}   Số danh bộ BHD: ${b.bhd ?? LEADER}`];
    case "photo":
      return ["Ảnh 3×4"];
    case "field":
      return [fieldText(b.field)];
    case "pair":
      return [`${fieldText(b.left)}   ${fieldText(b.right)}`];
    case "entry":
      return [
        [
          b.group ? `${b.group}:` : undefined,
          b.label,
          `ngày ${b.on ?? LEADER}`,
          b.note,
          `Quyết định số ${b.decision ?? LEADER}`,
        ]
          .filter(Boolean)
          .join(" "),
      ];
    case "signatures":
      return [`${b.left}   ${b.right}`];
  }
}

export const recordText = (blocks: Block[]) => blocks.flatMap(blockText).join("\n");

// ---- One page (X10) ----

/** A4 portrait, margins 20 mm left and right, 12 mm top and bottom (plan 009). */
export const PAGE = { width: 210, height: 297, marginX: 20, marginY: 12 } as const;
export const USABLE_HEIGHT = PAGE.height - 2 * PAGE.marginY;
const USABLE_WIDTH = PAGE.width - 2 * PAGE.marginX;

/** Block heights in mm at 11 pt: the renderers use the same numbers, so a page never overflows. */
export const LINE = {
  field: 5,
  entry: 4.3,
  group: 3.8,
  heading: 6.5,
  subheading: 4.8,
  unit: 7,
  title: 7.5,
} as const;
/** About how many characters of 11 pt Times fit in a field row (a full line, in a pair, beside the photo). */
const CHARS = { full: 64, pair: 36 } as const;
const SIGNATURES = 24;

const lines = (text: string, chars: number) => Math.max(1, Math.ceil(text.length / chars));

/** Estimated height in mm of the page; a long value wraps onto more lines. */
export function recordHeight(blocks: Block[]): number {
  let h = 0;
  for (const b of blocks) {
    switch (b.t) {
      case "unit":
        h += LINE.unit * lines(b.text, 60);
        break;
      case "title":
        h += LINE.title;
        break;
      case "numbers":
        h += LINE.field;
        break;
      case "heading":
        h += LINE.heading;
        break;
      case "subheading":
        h += LINE.subheading;
        break;
      case "photo":
        break; // sits beside section A's fields (30×40 mm), which are taller
      case "field":
        h += LINE.field * lines(fieldText(b.field), CHARS.full);
        break;
      case "pair":
        h +=
          LINE.field *
          Math.max(lines(fieldText(b.left), CHARS.pair), lines(fieldText(b.right), CHARS.pair));
        break;
      case "entry":
        h += LINE.entry + (b.group ? LINE.group : 0);
        break;
      case "date":
        h += LINE.field;
        break;
      case "signatures":
        h += SIGNATURES;
        break;
    }
  }
  return h;
}

export const fitsOnePage = (blocks: Block[]) => recordHeight(blocks) <= USABLE_HEIGHT;
export { USABLE_WIDTH };

// ---- File name (X9) ----

/** `Nguyen-Van-An-2026-12-12.pdf`: no accents, nothing but letters, digits and hyphens. */
export function recordFileName(fullName: string, exportedOn: string, ext: "pdf" | "docx"): string {
  const base = fullName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${base || "ho-so"}-${exportedOn}.${ext}`;
}
