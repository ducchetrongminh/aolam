import { and, asc, count, eq, gte, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { activity, headcount, member } from "./db/schema";
import { todayVN } from "./member-rules";
import {
  averageRate,
  buildSeries,
  type HeadcountRow,
  latestWeek,
  newInWindow,
  type WeekPoint,
  windowWeeks,
} from "./unit-home-rules";

// What the unit home shows (spec 015, plan 015): counts and numbers only, never a name of a Đoàn
// sinh (constitution VI). Every read runs inside the open unit's transaction, so row-level
// security keeps one unit from seeing another (ADR 0006).

export type Upcoming = {
  id: number;
  name: string;
  kind: (typeof activity.$inferSelect)["kind"];
  startsOn: string;
  endsOn: string | null;
  place: string | null;
};

export type HomeData = {
  today: string;
  /** Active Đoàn sinh and active Huynh trưởng, from the member list. */
  doanSinh: number;
  huynhTruong: number;
  total: number;
  /** One point per week of the 13-week window, oldest first. */
  series: WeekPoint[];
  latest: WeekPoint | undefined;
  /** Mean weekly rate in whole percent, null when no week has one. */
  averageRate: number | null;
  /** Đoàn sinh mới recorded in the window. */
  newCount: number;
  year: number;
  activitiesThisYear: number;
  upcoming: Upcoming[];
};

export async function loadHome(tx: Tx, today: string = todayVN()): Promise<HomeData> {
  const kinds = await tx
    .select({ kind: member.kind, n: count() })
    .from(member)
    .where(eq(member.status, "active"))
    .groupBy(member.kind);
  const doanSinh = kinds.find((k) => k.kind === "doan_sinh")?.n ?? 0;
  const huynhTruong = kinds.find((k) => k.kind === "huynh_truong")?.n ?? 0;

  const weeks = windowWeeks(today);
  const first = weeks[0] as string;
  const rows: HeadcountRow[] = await tx
    .select({
      weekStart: headcount.weekStart,
      meetingOn: headcount.meetingOn,
      troopId: headcount.troopId,
      enrolled: headcount.enrolled,
      returningPresent: headcount.returningPresent,
      newPresent: headcount.newPresent,
      huynhTruongPresent: headcount.huynhTruongPresent,
    })
    .from(headcount)
    .where(gte(headcount.weekStart, first));
  const series = buildSeries(rows, weeks, huynhTruong);

  const year = Number(today.slice(0, 4));
  const inYear = (
    await tx
      .select({ n: count() })
      .from(activity)
      .where(sql`extract(year from ${activity.startsOn}) = ${year}`)
  )[0]?.n;
  // A camp still running today counts as coming up; one that ended does not.
  const upcoming = await tx
    .select({
      id: activity.id,
      name: activity.name,
      kind: activity.kind,
      startsOn: activity.startsOn,
      endsOn: activity.endsOn,
      place: activity.place,
    })
    .from(activity)
    .where(and(sql`coalesce(${activity.endsOn}, ${activity.startsOn}) >= ${today}`))
    .orderBy(asc(activity.startsOn), asc(activity.id))
    .limit(2);

  return {
    today,
    doanSinh,
    huynhTruong,
    total: doanSinh + huynhTruong,
    series,
    latest: latestWeek(series),
    averageRate: averageRate(series),
    newCount: newInWindow(series),
    year,
    activitiesThisYear: inYear ?? 0,
    upcoming,
  };
}
