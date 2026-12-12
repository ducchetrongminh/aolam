// Pure rules of the unit home (spec 015, plan 015): the intro line, the 13-week window and the
// numbers built from weekly headcount rows. No database, no clock: callers pass the data in.

import { addDays, type Weekday, weekStart } from "./week";

/** Shown while a unit never set its own line (ADR 0027). */
export const DEFAULT_INTRO = "Cùng nhau tu học, sinh hoạt và lớn lên dưới mái nhà áo lam.";
export const INTRO_MAX = 120;
export const WINDOW_WEEKS = 13;

/** Trim and collapse every run of whitespace (newlines too) into one space. */
export const cleanIntro = (raw: unknown): string =>
  typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";

/** Length in characters, not UTF-16 units (a Vietnamese letter may be two code points). */
export const introLength = (s: string): number => [...s.normalize("NFC")].length;

/** `null` = never set → the default; `''` = deliberately empty → nothing (ADR 0027). */
export const introOf = (stored: string | null): string =>
  stored === null ? DEFAULT_INTRO : stored;

/** The 13 week starts (Mondays), oldest first, the last being the week of `today`. */
export function windowWeeks(today: string, _weekday?: Weekday): string[] {
  const last = weekStart(today);
  return Array.from({ length: WINDOW_WEEKS }, (_, i) =>
    addDays(last, (i - (WINDOW_WEEKS - 1)) * 7),
  );
}

/** One headcount row, reduced to what the home needs. `troopId` null = Ban Thường vụ. */
export type HeadcountRow = {
  weekStart: string;
  meetingOn: string;
  troopId: number | null;
  enrolled: number;
  returningPresent: number | null;
  newPresent: number | null;
  huynhTruongPresent: number;
};

export type WeekPoint = {
  week: string;
  recorded: boolean;
  enrolled: number | null;
  present: number | null;
  /** present / enrolled; null when the week is not recorded or has no enrolled people. */
  rate: number | null;
  newPresent: number;
  /** The recorded meeting date of the week ("Hiện diện 7/12"); null when not recorded. */
  meetingOn: string | null;
};

/**
 * One point per week of the window. Enrolled = Σ Đoàn enrolled + the active Huynh trưởng count now
 * (the same for every week, spec 015 "Cách tính"); present = Σ Đoàn sinh (cũ + mới) + Huynh trưởng
 * of every row, Ban Thường vụ included (spec 007 "hiện diện toàn gia đình").
 */
export function buildSeries(rows: HeadcountRow[], weeks: string[], leaders: number): WeekPoint[] {
  return weeks.map((week) => {
    const mine = rows.filter((r) => r.weekStart === week);
    if (mine.length === 0)
      return {
        week,
        recorded: false,
        enrolled: null,
        present: null,
        rate: null,
        newPresent: 0,
        meetingOn: null,
      };
    const enrolled =
      mine.filter((r) => r.troopId !== null).reduce((s, r) => s + r.enrolled, 0) + leaders;
    const present = mine.reduce(
      (s, r) => s + (r.returningPresent ?? 0) + (r.newPresent ?? 0) + r.huynhTruongPresent,
      0,
    );
    const newPresent = mine.reduce((s, r) => s + (r.newPresent ?? 0), 0);
    return {
      week,
      recorded: true,
      enrolled,
      present,
      rate: enrolled > 0 ? present / enrolled : null,
      newPresent,
      meetingOn: mine[0]?.meetingOn ?? null,
    };
  });
}

/** The newest recorded week, or undefined. */
export const latestWeek = (series: WeekPoint[]): WeekPoint | undefined =>
  [...series].reverse().find((p) => p.recorded);

/** Mean of the weekly rates as a whole percent; null when no week has a rate. */
export function averageRate(series: WeekPoint[]): number | null {
  const rates = series.flatMap((p) => (p.rate === null ? [] : [p.rate]));
  if (rates.length === 0) return null;
  return Math.round((rates.reduce((s, r) => s + r, 0) / rates.length) * 100);
}

/** Đoàn sinh mới recorded over the window (spec 015 tile 1). */
export const newInWindow = (series: WeekPoint[]): number =>
  series.reduce((s, p) => s + p.newPresent, 0);

/** "2026-12-07" → "7/12". */
export function dayMonth(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d}/${m}`;
}
