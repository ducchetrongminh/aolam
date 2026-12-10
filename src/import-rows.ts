import { CAMPS, type CampCode, LEVELS, type LevelCode, levelOnCol, smallestLevel } from "./levels";
import {
  ageOf,
  ageWarning,
  fold,
  genderWarning,
  MIN_DATE,
  NAME_MAX,
  parseDate,
  parseInputDate,
  profileDateErrors,
  suggestLevel,
  type TuHoc,
  tuHocErrors,
  yearOf,
} from "./member-rules";
import type { Branch, Gender, SquadKind } from "./squads";
import type { Cell, Row } from "./xlsx";

// Layers 2 and 3 of spec 003's import (plan 003): cells → parsed rows → classified preview. Pure:
// no database, no Hono; the routes (T3, T4) pass in the unit's Đoàn, groups and Đoàn sinh and
// "today". Every rule here is a sentence of the spec; the tests quote them.

// ---- Template columns ----

export type ColumnKey =
  | "name"
  | "dharma"
  | "birth"
  | "gender"
  | "troop"
  | "squad"
  | "joined"
  | "vow"
  | "guardian"
  | "phone"
  | `lv:${LevelCode}`
  | `camp:${CampCode}`
  | `passed:${CampCode}`;

export type Column = { key: ColumnKey; header: string; required: boolean; help: string };

const DATE_HELP = "Ngày/tháng/năm (vd. 15/08/2012) hoặc chỉ năm (vd. 2012, lấy ngày 1/1).";

/** The template's columns, in order (spec 003, "File mẫu"); bậc and trại come from levels.ts. */
export const IMPORT_COLUMNS: readonly Column[] = [
  { key: "name", header: "Họ và tên", required: true, help: "Họ tên đầy đủ." },
  { key: "dharma", header: "Pháp danh", required: false, help: "Nếu có." },
  { key: "birth", header: "Ngày sinh", required: true, help: DATE_HELP },
  { key: "gender", header: "Giới tính", required: true, help: "Nam hoặc Nữ." },
  {
    key: "troop",
    header: "Đoàn",
    required: true,
    help: "Tên một Đoàn đã có của đơn vị (xem dưới).",
  },
  {
    key: "squad",
    header: "Đội / Chúng / Đàn",
    required: false,
    help: "Tên Đội, Chúng hoặc Đàn trong Đoàn đó; chưa có thì được tạo.",
  },
  { key: "joined", header: "Ngày gia nhập", required: false, help: DATE_HELP },
  { key: "vow", header: "Ngày phát nguyện", required: false, help: DATE_HELP },
  { key: "guardian", header: "Họ tên phụ huynh", required: false, help: "Nếu có." },
  {
    key: "phone",
    header: "Số điện thoại phụ huynh",
    required: false,
    help: "10 chữ số, bắt đầu bằng 0 (vd. 0912345678).",
  },
  ...LEVELS.map((l) => ({
    key: `lv:${l.code}` as ColumnKey,
    header: l.label,
    required: false,
    help: `Ngày lên bậc ${l.label}. ${DATE_HELP}`,
  })),
  ...CAMPS.map((k) => ({
    key: `camp:${k.code}` as ColumnKey,
    header: k.label,
    required: false,
    help: `Năm dự trại ${k.label} (vd. 2021).`,
  })),
  ...CAMPS.map((k) => ({
    key: `passed:${k.code}` as ColumnKey,
    header: `${k.label} trúng cách`,
    required: false,
    help: "Có hoặc Không (để trống là Không).",
  })),
];

const byKey = new Map(IMPORT_COLUMNS.map((c) => [c.key, c]));
const headerOf = (key: ColumnKey) => byKey.get(key)?.header ?? key;

// ---- Comparing text ----

/** Lower case, no accents, single spaces, dashes and slashes without spaces: headers, Nam/Nữ, Có. */
export const looseKey = (s: string) =>
  fold(s)
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([-–—/])\s*/g, (_m, d: string) => (d === "/" ? "/" : "-"));

const TONE = "̣̀́̃̉"; // huyền, sắc, ngã, hỏi, nặng (NFD)
const FINAL_PAIR = new RegExp(`(?<!q)(o[ae]|uy)([${TONE}])(?!\\p{L}|\\p{M})`, "gu");

/**
 * Names of people, Đoàn and groups (spec 003, "So tên"): case and extra spaces ignored, accents
 * kept ("Đức" ≠ "Duc", "Hoa" ≠ "Hòa"), the same letters typed as precomposed or combining Unicode
 * are equal, and the tone of a syllable-final oa, oe, uy (not after q: "quý") goes on its first
 * vowel, so "Hoà" (new style) = "Hòa" (old style). Only for comparing; names are stored as typed.
 */
export function nameKey(s: string): string {
  return s
    .normalize("NFD")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(FINAL_PAIR, (_m, pair: string, tone: string) => pair[0] + tone + pair[1])
    .normalize("NFC");
}

/** A name as stored: NFC, trimmed, single spaces. */
export const cleanText = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");

// ---- Header ----

export type Header = {
  /** Column index in the file → template key; undefined for ignored columns. */
  keys: (ColumnKey | undefined)[];
  /** Headers of the columns outside the template, as written (spec: listed, never stored). */
  ignored: string[];
  /** Reasons the file cannot go on: missing required columns, a column twice. */
  errors: string[];
};

const cellText = (c: Cell | undefined): string =>
  c === undefined ? "" : c.t === "number" ? String(c.v) : c.v;

/** Matches the first row's headers loosely to the template (AC F7, F8, F9). */
export function readHeader(row: Row | undefined): Header {
  if (!row) return { keys: [], ignored: [], errors: ["File không có dữ liệu."] };
  const known = new Map(IMPORT_COLUMNS.map((c) => [looseKey(c.header), c.key]));
  const keys: (ColumnKey | undefined)[] = [];
  const ignored: string[] = [];
  const seen = new Map<ColumnKey, number>();
  row.cells.forEach((cell, i) => {
    const h = cellText(cell).trim();
    if (h === "") return;
    const key = known.get(looseKey(h));
    if (!key) {
      ignored.push(h);
      return;
    }
    keys[i] = key;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  });
  const errors: string[] = [];
  const missing = IMPORT_COLUMNS.filter((c) => c.required && !seen.has(c.key)).map((c) => c.header);
  if (missing.length) errors.push(`File thiếu cột bắt buộc: ${missing.join(", ")}.`);
  for (const [key, n] of seen) if (n > 1) errors.push(`Cột “${headerOf(key)}” có ${n} lần.`);
  return { keys, ignored, errors };
}

// ---- Values ----

type DateRead = { date?: string; yearOnly?: boolean; bad?: boolean };

/**
 * A date cell (spec 003, "Đọc giá trị"): an Excel date (before 1910 is unreadable: `2012` typed in
 * a date cell becomes 1905), text `d/m/yyyy` with `/ - .` or `yyyy-mm-dd`, or a year 1900 … this
 * year (number or text, not a date cell) read as 1 January. Empty → {}.
 */
export function readDate(c: Cell | undefined, today: string): DateRead {
  if (c === undefined) return {};
  if (c.t === "date") return c.v >= "1910-01-01" && parseDate(c.v) ? { date: c.v } : { bad: true };
  const t = cellText(c).trim();
  if (t === "") return {};
  if (/^\d{4}$/.test(t)) {
    const y = Number(t);
    return y >= yearOf(MIN_DATE) && y <= yearOf(today)
      ? { date: `${t}-01-01`, yearOnly: true }
      : { bad: true };
  }
  if (c.t === "number") return { bad: true };
  const d = parseInputDate(t);
  return d ? { date: d } : { bad: true };
}

/** A camp year: a whole year 1900 … this year, as a number or text. */
function readYear(c: Cell | undefined, today: string): { year?: number; bad?: boolean } {
  if (c === undefined) return {};
  if (c.t === "date") return { bad: true };
  const t = cellText(c).trim();
  if (t === "") return {};
  if (!/^\d{4}$/.test(t)) return { bad: true };
  const y = Number(t);
  return y >= yearOf(MIN_DATE) && y <= yearOf(today) ? { year: y } : { bad: true };
}

/**
 * A parent's phone (spec 003): spaces, dots and dashes removed, `+84` → `0`, nine digits without
 * the leading 0 (Excel drops it) get it back; the result must be 10 digits starting with 0.
 */
export function parsePhone(c: Cell | undefined): { phone?: string; bad?: boolean } {
  if (c === undefined) return {};
  let t = cellText(c).trim();
  if (t === "") return {};
  t = t.replace(/[\s.\-()]/g, "");
  if (t.startsWith("+84")) t = `0${t.slice(3)}`;
  if (/^[1-9]\d{8}$/.test(t)) t = `0${t}`;
  return /^0\d{9}$/.test(t) ? { phone: t } : { bad: true };
}

const MONTH_DAY = (d: string) => `${Number(d.slice(8, 10))} tháng ${Number(d.slice(5, 7))}`;
/** `2012-08-15` → "15 tháng 8 năm 2012", so a month-first file shows itself in the preview. */
export const longDate = (d: string) => `${MONTH_DAY(d)} năm ${d.slice(0, 4)}`;

// ---- Parsed rows (layer 2) ----

export type Levels = Partial<Record<LevelCode, string>>;
export type Camps = Partial<Record<CampCode, { year: number; passed: boolean }>>;

export type ParsedRow = {
  /** Row number in the file. */
  n: number;
  name?: string;
  dharma?: string;
  birth?: string;
  /** The birth date cell was empty or unreadable (rule (1)). */
  birthMissing?: "empty" | "bad";
  gender?: Gender & ("nam" | "nu");
  troopText?: string;
  squadText?: string;
  joined?: string;
  vow?: string;
  guardian?: string;
  phone?: string;
  levels: Levels;
  camps: Camps;
  /** Problems with a required column: the row is not added. */
  errors: string[];
  warnings: string[];
};

/**
 * One row's template cells → values, warnings and errors (spec 003, "Đọc giá trị"). An optional
 * value that is unreadable or breaks a spec 001 rule is dropped with a warning naming its column;
 * a required one makes an error. Undefined when every template cell is empty (row skipped).
 */
export function parseRow(row: Row, keys: Header["keys"], today: string): ParsedRow | undefined {
  const cell = new Map<ColumnKey, Cell>();
  keys.forEach((k, i) => {
    const c = row.cells[i];
    if (k && c && cellText(c).trim() !== "") cell.set(k, c);
  });
  if (cell.size === 0) return undefined;
  const p: ParsedRow = { n: row.n, levels: {}, camps: {}, errors: [], warnings: [] };
  const warn = (key: ColumnKey, msg: string) => p.warnings.push(`${headerOf(key)}: ${msg}`);
  const text = (key: ColumnKey) => {
    const c = cell.get(key);
    return c === undefined ? undefined : cleanText(cellText(c)) || undefined;
  };
  const yearNote = (key: ColumnKey, r: DateRead) => {
    if (r.yearOnly) warn(key, "chỉ ghi năm, lấy ngày 1/1.");
  };

  // Họ và tên, Ngày sinh (rule (1): empty or unreadable → error).
  p.name = text("name");
  if (!p.name) p.errors.push("Thiếu họ và tên.");
  else if (p.name.length > NAME_MAX) p.errors.push(`Họ và tên dài quá ${NAME_MAX} ký tự.`);
  const birth = readDate(cell.get("birth"), today);
  if (birth.bad) {
    p.birthMissing = "bad";
    p.errors.push("Ngày sinh không đọc được. Hãy ghi ngày/tháng/năm (vd. 15/08/2012) hoặc năm.");
  } else if (!birth.date) {
    p.birthMissing = "empty";
    p.errors.push("Thiếu ngày sinh.");
  } else {
    p.birth = birth.date;
    yearNote("birth", birth);
    const e = profileDateErrors({ birthDate: birth.date }, today).birthDate;
    if (e) p.errors.push(e);
  }

  // Giới tính, Đoàn (checked against the unit in layer 3).
  const g = text("gender");
  const gk = g === undefined ? "" : looseKey(g);
  if (gk === "nam" || gk === "nu") p.gender = gk;
  else
    p.errors.push(
      g ? `Giới tính “${quote(g)}” không đọc được: hãy ghi Nam hoặc Nữ.` : "Thiếu giới tính.",
    );
  p.troopText = text("troop");
  if (!p.troopText) p.errors.push("Thiếu tên Đoàn.");
  const squad = text("squad");
  if (squad && squad.length > NAME_MAX)
    warn("squad", `dài quá ${NAME_MAX} ký tự, đã bỏ. Xếp vào “Chưa xếp”.`);
  else p.squadText = squad;

  // Optional text.
  for (const [key, field] of [
    ["dharma", "dharma"],
    ["guardian", "guardian"],
  ] as const) {
    const v = text(key);
    if (v && v.length > NAME_MAX) warn(key, `dài quá ${NAME_MAX} ký tự, đã bỏ.`);
    else if (v) p[field] = v;
  }
  const phone = parsePhone(cell.get("phone"));
  if (phone.bad) warn("phone", "không phải số điện thoại 10 chữ số, đã bỏ.");
  else p.phone = phone.phone;

  // Ngày gia nhập, ngày phát nguyện: dropped when unreadable, in the future or before the birth
  // date; a vow before the join date drops both (spec 003).
  const joined = readDate(cell.get("joined"), today);
  const vow = readDate(cell.get("vow"), today);
  if (joined.bad) warn("joined", "không đọc được, đã bỏ.");
  if (vow.bad) warn("vow", "không đọc được, đã bỏ.");
  // Each date on its own first (future, before 1900, before the birth date)…
  const own = profileDateErrors(
    { birthDate: p.birth, joinedOn: joined.date, vowOn: vow.date },
    today,
  );
  let joinedOn = joined.date;
  let vowOn = vow.date;
  if (joinedOn && own.joinedOn) {
    warn("joined", dropped(own.joinedOn, "Ngày gia nhập "));
    joinedOn = undefined;
  }
  const vowOwn = vowOn && profileDateErrors({ birthDate: p.birth, vowOn }, today).vowOn;
  if (vowOn && vowOwn) {
    warn("vow", dropped(vowOwn, "Ngày phát nguyện "));
    vowOn = undefined;
  }
  // …then a vow before the join date drops both (spec 003).
  if (joinedOn && vowOn && vowOn < joinedOn) {
    warn("vow", "trước ngày gia nhập, đã bỏ cả ngày gia nhập và ngày phát nguyện.");
    joinedOn = undefined;
    vowOn = undefined;
  }
  if (joinedOn) {
    p.joined = joinedOn;
    yearNote("joined", joined);
  }
  if (vowOn) {
    p.vow = vowOn;
    yearNote("vow", vow);
  }

  // Bậc and trại: read here, checked by spec 001's `tuHocErrors`; an entry it refuses is dropped.
  // A camp is a year and "trúng cách" Có / Không (empty = Không); a strange "trúng cách" value or
  // a "Có" without a year drops that camp (spec 003). Warnings come in column order.
  const lv = LEVELS.map((l) => ({ code: l.code, r: readDate(cell.get(`lv:${l.code}`), today) }));
  const camps = CAMPS.map((k) => {
    const passed = text(`passed:${k.code}`);
    return {
      code: k.code,
      y: readYear(cell.get(`camp:${k.code}`), today),
      passed,
      pk: passed === undefined ? "khong" : looseKey(passed),
    };
  });
  const t: TuHoc = { levels: {}, camps: {} };
  for (const { code, r } of lv) if (r.date) t.levels[code] = { on: r.date };
  for (const c of camps)
    if (c.y.year !== undefined && (c.pk === "co" || c.pk === "khong"))
      t.camps[c.code] = { year: c.y.year, passed: c.pk === "co" };
  // Without a birth date the row is an error anyway; MIN_DATE keeps the other checks running.
  const tuHoc = tuHocErrors(t, p.birth ?? MIN_DATE, today);
  for (const { code, r } of lv) {
    const key = `lv:${code}` as const;
    const e = tuHoc[`${code}_on`];
    if (r.bad) warn(key, "không đọc được, đã bỏ.");
    else if (!r.date) continue;
    else if (e) warn(key, dropped(e));
    else {
      p.levels[code] = r.date;
      yearNote(key, r);
    }
  }
  for (const { code, y, passed, pk } of camps) {
    const e = tuHoc[`${code}_year`];
    if (y.bad)
      warn(`camp:${code}`, `năm không đọc được hoặc ngoài 1900–${yearOf(today)}, đã bỏ trại này.`);
    else if (pk !== "co" && pk !== "khong")
      warn(`passed:${code}`, `“${quote(passed ?? "")}” không phải Có hoặc Không, đã bỏ trại này.`);
    else if (y.year === undefined) {
      if (pk === "co") warn(`passed:${code}`, "ghi Có nhưng không có năm dự trại, đã bỏ.");
    } else if (e) warn(`camp:${code}`, dropped(e, "", "đã bỏ trại này."));
    else p.camps[code] = { year: y.year, passed: pk === "co" };
  }
  return p;
}

/** A cell's text quoted in a message, cut to 40 characters. */
const quote = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);

/** A spec 001 error as an import warning: "Ngày lên bậc không thể ở tương lai." → "ngày lên bậc
 * không thể ở tương lai, đã bỏ." (`label`, when given, is cut first: the column already names it). */
function dropped(error: string, label = "", tail = "đã bỏ."): string {
  const e = error.startsWith(label) ? error.slice(label.length) : error;
  return `${e.charAt(0).toLowerCase()}${e.slice(1).replace(/\.$/, "")}, ${tail}`;
}

/** The header and every non-empty data row of a file (layer 2). */
export function parseRows(rows: Row[], today: string): { header: Header; rows: ParsedRow[] } {
  const header = readHeader(rows[0]);
  if (header.errors.length) return { header, rows: [] };
  const parsed: ParsedRow[] = [];
  for (const r of rows.slice(1)) {
    const p = parseRow(r, header.keys, today);
    if (p) parsed.push(p);
  }
  return { header, rows: parsed };
}

// ---- Classification (layer 3) ----

export type UnitTroop = { id: number; name: string; branch: Branch; gender: Gender };
export type UnitSquad = { id: number; troopId: number; name: string; kind: SquadKind };
export type UnitData = {
  troops: UnitTroop[];
  squads: UnitSquad[];
  /** Every Đoàn sinh of the unit, any status (spec 003, "Đã có"). */
  members: { fullName: string; birthDate: string }[];
};

export type NewSquad = { key: string; troopId: number; name: string; kind: SquadKind };
export type Placement = { squadId: number } | { newSquad: string } | undefined;

export type PreviewRow = ParsedRow & {
  status: "add" | "existing" | "error";
  troopId?: number;
  /** Where an "add" row goes: an existing group, a group to create, or "Chưa xếp" (undefined). */
  place?: Placement;
  /** Bậc đang học of an "add" row. */
  currentLevel?: LevelCode;
};

export type Preview = { rows: PreviewRow[]; newSquads: NewSquad[] };

/**
 * Sorts every parsed row into Sẽ thêm / Đã có / Lỗi in the spec's order and places the rows to
 * add (spec 003, "Xem trước, lỗi, trùng" and "Đội/Chúng/Đàn"):
 * (1) name or birth date empty or unreadable → error; (2) same name and birth date as a Đoàn sinh
 * of the unit → existing; (3) the same as another row not "existing" → error; (4) any other error
 * in a required column → error; (5) the rest → add.
 */
export function classify(parsed: ParsedRow[], unit: UnitData, today: string): Preview {
  const rows: PreviewRow[] = parsed.map((p) => ({
    ...p,
    errors: [...p.errors],
    warnings: [...p.warnings],
    status: "add",
  }));
  const dupKey = (r: { name?: string; birth?: string }) =>
    r.name && r.birth ? `${nameKey(r.name)}|${r.birth}` : undefined;
  const existing = new Set(unit.members.map((m) => `${nameKey(m.fullName)}|${m.birthDate}`));

  // (1) and (2).
  const open: PreviewRow[] = [];
  for (const r of rows) {
    if (!r.name || r.birthMissing) r.status = "error";
    else if (existing.has(dupKey(r) ?? "")) {
      r.status = "existing";
      r.errors = [];
      r.warnings = [];
    } else open.push(r);
  }
  // (3): every row equal to another open row is an error naming the others.
  const groups = new Map<string, PreviewRow[]>();
  for (const r of open) {
    const k = dupKey(r) as string;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  for (const same of groups.values())
    if (same.length > 1)
      for (const r of same) {
        const others = same.filter((o) => o !== r).map((o) => o.n);
        r.errors.unshift(`Trùng với dòng ${others.join(", ")}.`);
        r.status = "error";
      }

  // Đoàn (a required column).
  const troopsByKey = new Map<string, UnitTroop[]>();
  for (const t of unit.troops) {
    const k = nameKey(t.name);
    troopsByKey.set(k, [...(troopsByKey.get(k) ?? []), t]);
  }
  const troopNames = unit.troops.map((t) => t.name).join(", ");
  for (const r of rows) {
    if (r.status === "existing" || !r.troopText) continue;
    const found = troopsByKey.get(nameKey(r.troopText)) ?? [];
    if (found.length === 1) r.troopId = found[0]?.id;
    else if (found.length > 1)
      r.errors.push(
        `Có nhiều Đoàn tên “${quote(r.troopText ?? "")}”: hãy đổi tên một Đoàn trong ứng dụng.`,
      );
    else
      r.errors.push(
        `Không có Đoàn “${quote(r.troopText ?? "")}” trong đơn vị. Các Đoàn: ${troopNames}.`,
      );
  }
  // (4) and (5).
  for (const r of rows) if (r.status === "add" && r.errors.length) r.status = "error";

  const troopOf = new Map(unit.troops.map((t) => [t.id, t]));
  const adds = rows.filter((r) => r.status === "add");
  for (const r of adds) {
    const t = troopOf.get(r.troopId as number) as UnitTroop;
    const age = ageWarning(t.branch, ageOf(r.birth as string, today));
    if (age) r.warnings.push(age);
    const g = genderWarning(t.gender, r.gender as "nam" | "nu");
    if (g) r.warnings.push(g);
    const lv: Partial<Record<`lv_${LevelCode}_on`, string>> = {};
    for (const [code, on] of Object.entries(r.levels)) lv[levelOnCol(code as LevelCode)] = on;
    r.currentLevel = suggestLevel(lv, { kind: "on" }) ?? smallestLevel(t.branch);
  }

  const newSquads = placeInSquads(adds, unit, troopOf);
  return { rows, newSquads };
}

const fits = (kind: SquadKind, gender: "nam" | "nu") =>
  kind === "dan" || (kind === "doi" ? gender === "nam" : gender === "nu");

/** Places "add" rows in groups and decides which groups to create (spec 003, "Đội/Chúng/Đàn"). */
function placeInSquads(
  adds: PreviewRow[],
  unit: UnitData,
  troopOf: Map<number, UnitTroop>,
): NewSquad[] {
  const squadsByKey = new Map<string, UnitSquad[]>();
  for (const s of unit.squads) {
    const k = `${s.troopId}|${nameKey(s.name)}`;
    squadsByKey.set(k, [...(squadsByKey.get(k) ?? []), s]);
  }
  const unplaced = (r: PreviewRow, why: string) => {
    r.place = undefined;
    r.warnings.push(`${why} Xếp vào “Chưa xếp”.`);
  };
  // Rows naming a group that does not exist yet, by Đoàn and name, in file order.
  const pending = new Map<string, PreviewRow[]>();
  for (const r of adds) {
    if (!r.squadText) continue;
    const k = `${r.troopId}|${nameKey(r.squadText)}`;
    const found = squadsByKey.get(k) ?? [];
    const gender = r.gender as "nam" | "nu";
    if (found.length > 1) unplaced(r, `Có nhiều Đội/Chúng/Đàn tên “${r.squadText}” trong Đoàn.`);
    else if (found.length === 1) {
      const s = found[0] as UnitSquad;
      if (fits(s.kind, gender)) r.place = { squadId: s.id };
      else unplaced(r, `“${s.name}” chỉ dành cho ${s.kind === "doi" ? "nam" : "nữ"}.`);
    } else pending.set(k, [...(pending.get(k) ?? []), r]);
  }
  const created: NewSquad[] = [];
  for (const [key, rs] of pending) {
    const first = rs[0] as PreviewRow;
    const t = troopOf.get(first.troopId as number) as UnitTroop;
    const name = first.squadText as string;
    const males = rs.filter((r) => r.gender === "nam").length;
    let kind: SquadKind | undefined;
    if (t.branch === "dong") kind = "dan";
    else if (t.gender === "nam") kind = males > 0 ? "doi" : undefined;
    else if (t.gender === "nu") kind = males < rs.length ? "chung" : undefined;
    else kind = males === rs.length ? "doi" : males === 0 ? "chung" : undefined;
    if (!kind) {
      const why =
        t.gender === "chung"
          ? `“${name}” chưa có và có cả nam và nữ nên chưa tạo được.`
          : `“${name}” chưa có và không có ai hợp giới tính của Đoàn nên chưa tạo.`;
      for (const r of rs) unplaced(r, why);
      continue;
    }
    created.push({ key, troopId: t.id, name, kind });
    for (const r of rs)
      if (fits(kind, r.gender as "nam" | "nu")) r.place = { newSquad: key };
      else unplaced(r, `“${name}” chỉ dành cho ${kind === "doi" ? "nam" : "nữ"}.`);
  }
  return created;
}

/**
 * SHA-256 (hex) of the preview's JSON: what would be stored and every warning. The confirm step
 * compares it with the one shown, so any change of the unit's data is noticed (AC C4). No key
 * sorting is needed: `parseRow` and `classify` build every object in the same order for the same
 * cells, data and day, and the preview and the confirm run the same code (sorting cost ~1 ms).
 */
export async function fingerprint(p: Preview): Promise<string> {
  const json = JSON.stringify(p);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
