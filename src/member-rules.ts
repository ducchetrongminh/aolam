import {
  type BranchCode,
  CAMPS,
  type CampCode,
  LEVELS,
  type LevelCode,
  levelOnCol,
  levelOrder,
  nextLevel,
} from "./levels";

// Rules of spec 001 that need no database and no Hono, so they are unit-tested on their own and
// spec 003 (import) reuses them. Dates are plain `YYYY-MM-DD` strings (no time zone, no
// year-only mode: PO, 08/12/2026); only the year of a camp is a year.

export const MIN_DATE = "1900-01-01";

/** Longest name, dharma name or parent name (spec 001 form and spec 003 import). */
export const NAME_MAX = 100;

/** Today in Vietnam as `YYYY-MM-DD`; `now` is injectable in tests. */
export function todayVN(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** A real calendar date written `YYYY-MM-DD`, or undefined (what `<input type="date">` sends). */
export function parseDate(s: unknown): string | undefined {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? undefined : s;
}

/**
 * What a person types: `15/08/2019` (also `5/8/2019`, `-` or `.` between the parts) or the
 * `YYYY-MM-DD` of an import. Returns `YYYY-MM-DD`, or undefined for anything else.
 */
export function parseInputDate(s: unknown): string | undefined {
  if (typeof s !== "string") return undefined;
  const t = s.trim();
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (!m) return parseDate(t);
  return parseDate(`${m[3]}-${(m[2] ?? "").padStart(2, "0")}-${(m[1] ?? "").padStart(2, "0")}`);
}

/** `2019-08-15` → `15/08/2019`, shown the same everywhere. */
export const formatDate = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

export const yearOf = (date: string) => Number(date.slice(0, 4));

export const compareDates = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** A date against a camp's year compares by year: the same year counts as the same day. */
export const compareToYear = (date: string, year: number) => Math.sign(yearOf(date) - year);

/** Age is this year minus the birth year (PO, 06/12/2026). */
export const ageOf = (birthDate: string, today: string) => yearOf(today) - yearOf(birthDate);

/** Age bands of the ngành (NQ III.15.4.e). */
export const AGE_BANDS: Record<BranchCode, readonly [number, number]> = {
  dong: [6, 12],
  thieu: [13, 18],
  thanh: [19, 50],
};

export function ageWarning(branch: BranchCode, age: number): string | undefined {
  const [min, max] = AGE_BANDS[branch];
  return age < min || age > max
    ? `${age} tuổi, ngoài độ tuổi của ngành (${min}–${max} tuổi).`
    : undefined;
}

/** A Nam or Nữ Đoàn expects the same gender; a Chung Đoàn never warns (AC E8). */
export function genderWarning(
  troopGender: "nam" | "nu" | "chung",
  gender: "nam" | "nu",
): string | undefined {
  if (troopGender === "chung" || troopGender === gender) return undefined;
  return troopGender === "nam" ? "Là nữ nhưng ở Đoàn Nam." : "Là nam nhưng ở Đoàn Nữ.";
}

/** The date `months` months after `date`, clamped to the end of a shorter month. */
export function addMonths(date: string, months: number): string {
  const y = yearOf(date);
  const m = Number(date.slice(5, 7)) - 1 + months;
  const first = new Date(Date.UTC(y + Math.floor(m / 12), ((m % 12) + 12) % 12, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(Number(date.slice(8, 10)), last));
  return first.toISOString().slice(0, 10);
}

/** "Đủ 3 tháng, chưa phát nguyện" (NQ IV.20.3): active members only (PO, 08/12/2026). */
export const needsVowReminder = (
  m: { status: string; joinedOn: string | null; vowOn: string | null },
  today: string,
) => m.status === "active" && !!m.joinedOn && !m.vowOn && addMonths(m.joinedOn, 3) <= today;

export type ProfileDates = { birthDate?: string; joinedOn?: string; vowOn?: string };

/** Date errors of a profile, by field (AC E2, E3, E4); a field with no error is absent. */
export function profileDateErrors(d: ProfileDates, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  const check = (field: keyof ProfileDates, label: string) => {
    const v = d[field];
    if (v === undefined) return;
    if (v < MIN_DATE) e[field] = `${label} không thể trước ${formatDate(MIN_DATE)}.`;
    else if (v > today) e[field] = `${label} không thể ở tương lai.`;
  };
  check("birthDate", "Ngày sinh");
  check("joinedOn", "Ngày gia nhập");
  check("vowOn", "Ngày phát nguyện");
  if (d.birthDate) {
    if (!e.joinedOn && d.joinedOn && d.joinedOn < d.birthDate)
      e.joinedOn = "Ngày gia nhập không thể trước ngày sinh.";
    if (!e.vowOn && d.vowOn && d.vowOn < d.birthDate)
      e.vowOn = "Ngày phát nguyện không thể trước ngày sinh.";
  }
  if (!e.vowOn && d.joinedOn && d.vowOn && d.vowOn < d.joinedOn)
    e.vowOn = "Ngày phát nguyện không thể trước ngày gia nhập.";
  return e;
}

/** What to propose as the bậc đang học after a tu học change (spec 001, "Bậc đang học"). */
export type LevelChange = { kind: "on"; level?: undefined } | { kind: "exam"; level: LevelCode };

/**
 * `on`: the bậc with the latest ngày lên bậc, ties → the later in the NQ V.24 order (undefined when
 * no date is recorded). `exam`: the bậc after `level`, none after the last of a ngành.
 */
export function suggestLevel(
  row: Partial<Record<`lv_${LevelCode}_on`, string | null>>,
  change: LevelChange,
): LevelCode | undefined {
  if (change.kind === "exam") return nextLevel(change.level);
  let best: { code: LevelCode; on: string } | undefined;
  for (const l of LEVELS) {
    const on = row[levelOnCol(l.code)];
    if (!on) continue;
    if (!best || on > best.on || (on === best.on && levelOrder(l.code) > levelOrder(best.code)))
      best = { code: l.code, on };
  }
  return best?.code;
}

/** Lower case, no accents, `đ` → `d`: "duc" finds "Đức" (AC V2). */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();

export const matchesQuery = (q: string, ...fields: (string | null)[]) => {
  const needle = fold(q.trim());
  return needle === "" || fields.some((f) => f !== null && fold(f).includes(needle));
};

const collator = new Intl.Collator("vi");
const words = (name: string) => name.trim().split(/\s+/);

/** Tình trạng as the screens and the export say it. */
export const STATUS_LABEL = {
  active: "Đang sinh hoạt",
  inactive: "Đã nghỉ",
  transferred: "Đã chuyển đi",
} as const;

/** Sort by given name (last word), then family name (first word), then the whole name (AC V1). */
export function compareNames(a: string, b: string): number {
  const [wa, wb] = [words(a), words(b)];
  return (
    collator.compare(wa.at(-1) ?? "", wb.at(-1) ?? "") ||
    collator.compare(wa[0] ?? "", wb[0] ?? "") ||
    collator.compare(a, b)
  );
}

// ---- Quá trình tu học (T6) ----

/** One Đoàn sinh's tu học as the page edits it: a date pair per bậc, a year and result per camp. */
export type TuHoc = {
  levels: Partial<Record<LevelCode, { on?: string; exam?: string }>>;
  camps: Partial<Record<CampCode, { year?: number; passed: boolean }>>;
};

/**
 * Errors of a tu học page, keyed by field (`<code>_on`, `<code>_exam`, `<camp>_year`): no date in
 * the future or before 1900 or before the birth date, a ngày trúng cách needs its ngày lên bậc and
 * is not before it, a camp year is 1900 … this year and not before the birth year (AC E2, E3).
 */
export function tuHocErrors(t: TuHoc, birthDate: string, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  const date = (key: string, v: string | undefined, label: string) => {
    if (v === undefined) return;
    if (v < MIN_DATE) e[key] = `${label} không thể trước ${formatDate(MIN_DATE)}.`;
    else if (v > today) e[key] = `${label} không thể ở tương lai.`;
    else if (v < birthDate) e[key] = `${label} không thể trước ngày sinh.`;
  };
  for (const l of LEVELS) {
    const r = t.levels[l.code];
    if (!r) continue;
    date(`${l.code}_on`, r.on, "Ngày lên bậc");
    date(`${l.code}_exam`, r.exam, "Ngày trúng cách");
    if (r.exam && !r.on && !e[`${l.code}_exam`])
      e[`${l.code}_on`] = "Hãy nhập ngày lên bậc trước khi nhập ngày trúng cách.";
    else if (r.exam && r.on && r.exam < r.on && !e[`${l.code}_exam`])
      e[`${l.code}_exam`] = "Ngày trúng cách không thể trước ngày lên bậc.";
  }
  for (const k of CAMPS) {
    const r = t.camps[k.code];
    if (!r) continue;
    const key = `${k.code}_year`;
    if (r.year === undefined) {
      if (r.passed) e[key] = "Hãy nhập năm dự trại.";
    } else if (r.year < yearOf(MIN_DATE) || r.year > yearOf(today))
      e[key] = `Năm phải từ ${yearOf(MIN_DATE)} đến ${yearOf(today)}.`;
    else if (compareToYear(birthDate, r.year) > 0) e[key] = "Năm dự trại không thể trước năm sinh.";
  }
  return e;
}

/**
 * The bậc đang học to propose after a tu học save, or undefined (spec 001, "Bậc đang học"): a
 * changed or removed ngày lên bậc proposes the bậc with the latest date (`suggestLevel`), a new
 * ngày trúng cách of X proposes the bậc after X. When both apply, the later bậc in the NQ V.24
 * order wins. Nothing is proposed when the result is the current bậc.
 */
export function proposeLevel(
  before: TuHoc,
  after: TuHoc,
  current: LevelCode | null,
): LevelCode | undefined {
  const candidates: LevelCode[] = [];
  if (LEVELS.some((l) => (before.levels[l.code]?.on ?? "") !== (after.levels[l.code]?.on ?? ""))) {
    const row: Partial<Record<`lv_${LevelCode}_on`, string>> = {};
    for (const l of LEVELS) {
      const on = after.levels[l.code]?.on;
      if (on) row[levelOnCol(l.code)] = on;
    }
    const s = suggestLevel(row, { kind: "on" });
    if (s) candidates.push(s);
  }
  for (const l of LEVELS)
    if (!before.levels[l.code]?.exam && after.levels[l.code]?.exam) {
      const s = suggestLevel({}, { kind: "exam", level: l.code });
      if (s) candidates.push(s);
    }
  const best = candidates.sort((a, b) => levelOrder(b) - levelOrder(a))[0];
  return best && best !== current ? best : undefined;
}
