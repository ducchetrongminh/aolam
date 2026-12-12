// Data and save rules of Điểm danh Đoàn (spec 007 part 2, ADR 0017), shared by the page
// (roll-call.tsx) and the AI tools (spec 017 T6): one place, so a tool never has its own copy.
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Tx } from "./db/client";
import { member, position, rollCall, squad, troopAssignment } from "./db/schema";
import { weekday } from "./headcount-data";
import { parseDate, todayVN } from "./member-rules";
import { type Candidate, type RollStatus, rollCallPeople } from "./roll-call-people";
import { defaultWeek, meetingOn, pickWeek, weekStart } from "./week";

const collator = new Intl.Collator("vi");

/** A save made on a copy older than what is stored is refused, never merged (ADR 0017). */
export class Conflict extends Error {}

export type Week = { week: string; last: string; meetingOn: string };

export async function pick(tx: Tx, param: unknown): Promise<Week> {
  const day = await weekday(tx);
  const today = todayVN();
  const week = pickWeek(param, today, day);
  return { week, last: defaultWeek(today, day), meetingOn: meetingOn(week, day) };
}
export const isLater = (param: unknown, w: Week) => {
  const d = parseDate(param);
  return !!d && weekStart(d) > w.last;
};

export type Record_ = {
  marks: Map<number, RollStatus>;
  stamp: string; // saved_at in microseconds, "" when not saved
  savedBy: string | undefined; // "" when that Huynh trưởng was deleted
  savedAt: Date | undefined;
  meetingOn: string | undefined;
};

export async function loadRecord(tx: Tx, t: { id: number }, week: string): Promise<Record_> {
  const rows = await tx
    .select({
      id: rollCall.memberId,
      status: rollCall.status,
      by: rollCall.savedBy,
      at: rollCall.savedAt,
      on: rollCall.meetingOn,
    })
    .from(rollCall)
    .where(and(eq(rollCall.troopId, t.id), eq(rollCall.weekStart, week)));
  const stamp = (
    await tx.execute(
      sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
          from roll_call where week_start = ${week} and troop_id = ${t.id}`,
    )
  ).rows[0]?.s as string;
  const first = rows[0];
  let savedBy: string | undefined;
  if (first)
    savedBy = first.by
      ? ((await tx.select({ n: member.fullName }).from(member).where(eq(member.id, first.by)))[0]
          ?.n ?? "")
      : "";
  return {
    marks: new Map(rows.map((r) => [r.id, r.status])),
    stamp: stamp ?? "",
    savedBy,
    savedAt: first?.at,
    meetingOn: first?.on,
  };
}

export async function loadPeople(
  tx: Tx,
  t: { id: number },
  week: string,
  on: string,
  rec: Record_,
) {
  const saved = [...rec.marks.keys()];
  const people = await tx
    .select({
      id: member.id,
      name: member.fullName,
      kind: member.kind,
      status: member.status,
      troopId: member.troopId,
      squadId: member.squadId,
      joinedOn: member.joinedOn,
    })
    .from(member)
    .where(
      or(
        eq(member.troopId, t.id),
        eq(member.kind, "huynh_truong"),
        saved.length > 0 ? inArray(member.id, saved) : undefined,
      ),
    );
  const held = await tx
    .select({ id: position.memberId })
    .from(position)
    .where(
      and(
        eq(position.troopId, t.id),
        inArray(position.kind, ["troop_leader", "assistant_troop_leader"]),
      ),
    );
  const given = await tx
    .select({ id: troopAssignment.memberId })
    .from(troopAssignment)
    .where(eq(troopAssignment.troopId, t.id));
  const inCharge = new Set([...held, ...given].map((x) => x.id));
  const elsewhere = new Set(
    (
      await tx
        .select({ id: rollCall.memberId })
        .from(rollCall)
        .where(and(eq(rollCall.weekStart, week), ne(rollCall.troopId, t.id)))
    ).map((x) => x.id),
  );
  const candidates: Candidate[] = people.map((m) => ({
    id: m.id,
    name: m.name,
    kind: m.kind,
    status: m.status,
    troopId: m.troopId,
    squadId: m.squadId,
    joinedOn: m.joinedOn,
    inCharge: inCharge.has(m.id),
  }));
  const squads = (await tx.select().from(squad).where(eq(squad.troopId, t.id))).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  return {
    ...rollCallPeople({
      troopId: t.id,
      meetingOn: on,
      candidates,
      saved: rec.marks,
      elsewhere,
    }),
    squads,
  };
}
export type Loaded = Awaited<ReturnType<typeof loadPeople>>;

/** Replaces the Đoàn's rows of the week; throws `Conflict` when `loaded` is not the stored stamp. */
export async function saveRollCall(
  tx: Tx,
  o: {
    unitId: number;
    leaderId: number;
    week: string;
    troopId: number;
    meetingOn: string;
    rows: { memberId: number; status: RollStatus }[];
    loaded: string;
  },
) {
  await tx.transaction(async (sp) => {
    const x = sp as unknown as Tx;
    const now = (
      await x.execute(
        sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
            from (select saved_at from roll_call
                  where week_start = ${o.week} and troop_id = ${o.troopId} for update) q`,
      )
    ).rows[0]?.s as string;
    if ((now ?? "") !== o.loaded) throw new Conflict();
    await x
      .delete(rollCall)
      .where(and(eq(rollCall.weekStart, o.week), eq(rollCall.troopId, o.troopId)));
    await x.insert(rollCall).values(
      o.rows.map((r) => ({
        ...r,
        unitId: o.unitId,
        weekStart: o.week,
        troopId: o.troopId,
        meetingOn: o.meetingOn,
        savedBy: o.leaderId,
      })),
    );
  });
}

export type RollCallWeekLine = {
  week: string;
  on: string;
  ds: number;
  ds_present: number;
  ht: number;
  ht_present: number;
};

/** A Đoàn's saved weeks, newest first, with counts (the history page and `get_attendance_history`). */
export async function rollCallHistory(tx: Tx, troopId: number, limit: number, offset = 0) {
  return (
    await tx.execute(sql`
      select r.week_start::text as week, max(r.meeting_on)::text as on,
        (count(*) filter (where m.kind = 'doan_sinh'))::int as ds,
        (count(*) filter (where m.kind = 'doan_sinh' and r.status = 'present'))::int as ds_present,
        (count(*) filter (where m.kind = 'huynh_truong'))::int as ht,
        (count(*) filter (where m.kind = 'huynh_truong' and r.status = 'present'))::int as ht_present
      from roll_call r join member m on m.unit_id = r.unit_id and m.id = r.member_id
      where r.troop_id = ${troopId}
      group by r.week_start order by r.week_start desc limit ${limit} offset ${offset}`)
  ).rows as RollCallWeekLine[];
}
