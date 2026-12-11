import { formatDate, parseDate } from "./member-rules";

// Weeks of spec 007: Monday to Sunday, one meeting per week on the unit's weekday
// (`unit.meeting_weekday`, ISO 1 = Thứ Hai … 7 = Chủ nhật). Dates are `YYYY-MM-DD` strings in
// Việt Nam time; "today" always comes from `todayVN()`.

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  1: "Thứ Hai",
  2: "Thứ Ba",
  3: "Thứ Tư",
  4: "Thứ Năm",
  5: "Thứ Sáu",
  6: "Thứ Bảy",
  7: "Chủ nhật",
};

const utc = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** ISO weekday of a date: 1 = Monday … 7 = Sunday. */
const isoDay = (d: string) => (utc(d).getUTCDay() || 7) as Weekday;

export function addDays(d: string, n: number): string {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
}

/** The Monday of the week of `d`. */
export const weekStart = (d: string) => addDays(d, 1 - isoDay(d));

/** The meeting date of a week (its Monday) for a unit meeting on `weekday`. */
export const meetingOn = (week: string, weekday: Weekday) => addDays(week, weekday - 1);

/** The week of the last meeting on or before today. */
export function defaultWeek(today: string, weekday: Weekday): string {
  const week = weekStart(today);
  return meetingOn(week, weekday) <= today ? week : addDays(week, -7);
}

const FIRST_WEEK = "1900-01-01"; // a Monday

/** The week asked for in `?tuan=` (any day of it), or the default week if bad or later. */
export function pickWeek(param: unknown, today: string, weekday: Weekday): string {
  const last = defaultWeek(today, weekday);
  const d = parseDate(param);
  if (!d || d < FIRST_WEEK) return last;
  const week = weekStart(d);
  // Strings compare as dates here (YYYY-MM-DD).
  if (week > last) return last;
  return week;
}

/** "Chủ nhật 06/12/2026". */
export const dayLabel = (d: string) => `${WEEKDAY_LABEL[isoDay(d)]} ${formatDate(d)}`;

export const isWeekday = (n: unknown): n is Weekday =>
  typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 7;
