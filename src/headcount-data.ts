// Data and save rules of Sĩ số gia đình (spec 007 part 1, ADR 0017), shared by the page
// (headcount.tsx) and the AI tools (spec 017 T6): one place, so a tool never has its own copy.
import { and, countDistinct, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { headcount, member, position, THUONG_VU, troop, unit } from "./db/schema";
import { parseDate, todayVN } from "./member-rules";
import { defaultWeek, meetingOn, pickWeek, type Weekday, weekStart } from "./week";

const collator = new Intl.Collator("vi");
export const MAX = 9999;
export const NUMBER = /^\d+$/;

/** A save made on a copy older than what is stored is refused, never merged (ADR 0017). */
export class Conflict extends Error {}

export type Saved = typeof headcount.$inferSelect;
export type Week = {
  week: string; // Monday
  last: string; // the default week: no later week may be opened or saved
  meetingOn: string;
  troops: { id: number; name: string }[];
  rows: Map<number | null, Saved>; // by troop id; null = Ban Thường vụ
  stamp: string; // saved_at of the week in microseconds, "" when not saved
  savedBy: string | undefined; // name; "" when that Huynh trưởng was deleted
  savedAt: Date | undefined;
};

export const weekday = async (tx: Tx) =>
  ((await tx.select({ d: unit.meetingWeekday }).from(unit))[0]?.d ?? 7) as Weekday;

export async function loadWeek(tx: Tx, param: unknown): Promise<Week> {
  const day = await weekday(tx);
  const today = todayVN();
  const week = pickWeek(param, today, day);
  const troops = (await tx.select({ id: troop.id, name: troop.name }).from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const saved = await tx.select().from(headcount).where(eq(headcount.weekStart, week));
  const stamp = (
    await tx.execute(
      sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
          from headcount where week_start = ${week}`,
    )
  ).rows[0]?.s as string;
  const first = saved[0];
  let savedBy: string | undefined;
  if (first) {
    savedBy = first.savedBy
      ? ((
          await tx.select({ n: member.fullName }).from(member).where(eq(member.id, first.savedBy))
        )[0]?.n ?? "")
      : "";
  }
  return {
    week,
    last: defaultWeek(today, day),
    meetingOn: first?.meetingOn ?? meetingOn(week, day),
    troops,
    rows: new Map(saved.map((r) => [r.troopId, r])),
    stamp: stamp ?? "",
    savedBy,
    savedAt: first?.savedAt,
  };
}

/** A later week than the default one is never opened for entry, nor saved (spec AC). */
export const isLater = (param: unknown, w: Week) => {
  const d = parseDate(param);
  return !!d && weekStart(d) > w.last;
};

export type HeadcountRow = {
  troopId: number | null;
  enrolled: number;
  returningPresent: number | null;
  newPresent: number | null;
  huynhTruongPresent: number;
};

/**
 * Replaces the week's rows (one record per week): locks the week, refuses a copy older than the
 * stored one (`loaded` = its stamp, "" when none), deletes, inserts. Throws `Conflict`.
 */
export async function replaceHeadcountWeek(
  tx: Tx,
  o: {
    unitId: number;
    leaderId: number;
    week: string;
    meetingOn: string;
    rows: HeadcountRow[];
    loaded: string;
  },
) {
  await tx.transaction(async (sp) => {
    const t = sp as unknown as Tx;
    // Serialize concurrent saves for the same (unit, week), including two simultaneous first saves
    // when no rows exist yet for SELECT ... FOR UPDATE to lock (READ COMMITTED race, ADR 0017).
    await t.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`headcount:${o.unitId}:${o.week}`}, 0))`,
    );
    const now = (
      await t.execute(
        sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
            from (select saved_at from headcount where week_start = ${o.week} for update) x`,
      )
    ).rows[0]?.s as string;
    if ((now ?? "") !== o.loaded) throw new Conflict();
    if (o.loaded !== "") await t.delete(headcount).where(eq(headcount.weekStart, o.week));
    if (o.rows.length > 0)
      await t.insert(headcount).values(
        o.rows.map((r) => ({
          ...r,
          unitId: o.unitId,
          weekStart: o.week,
          meetingOn: o.meetingOn,
          savedBy: o.leaderId,
        })),
      );
  });
}

/** Distinct active Huynh trưởng holding a Thường vụ position (a person counts once). */
export async function thuongVuCount(tx: Tx): Promise<number> {
  const rows = await tx
    .select({ n: countDistinct(position.memberId) })
    .from(position)
    .innerJoin(member, eq(member.id, position.memberId))
    .where(and(inArray(position.kind, [...THUONG_VU]), eq(member.status, "active")));
  return rows[0]?.n ?? 0;
}

export type HeadcountWeekLine = {
  week: string;
  meeting_on: string;
  ds: number;
  ss: number;
  ht: number;
  btv: number | null;
  btv_ss: number | null;
};

/** Weeks with a saved headcount, newest first, with totals (the history page and `get_attendance_history`). */
export async function headcountHistory(tx: Tx, limit: number, offset = 0) {
  return (
    await tx.execute(sql`
      select week_start::text as week, max(meeting_on)::text as meeting_on,
        coalesce(sum(returning_present + new_present) filter (where troop_id is not null), 0)::int as ds,
        coalesce(sum(enrolled) filter (where troop_id is not null), 0)::int as ss,
        coalesce(sum(huynh_truong_present) filter (where troop_id is not null), 0)::int as ht,
        max(huynh_truong_present) filter (where troop_id is null) as btv,
        max(enrolled) filter (where troop_id is null) as btv_ss
      from headcount group by week_start order by week_start desc limit ${limit} offset ${offset}`)
  ).rows as HeadcountWeekLine[];
}
