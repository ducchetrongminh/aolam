// Data and save rules of Hoạt động attendance (spec 012, ADR 0022), shared by the page
// (activity.tsx) and the AI tools (spec 017 T7): one place, so a tool never has its own copy.
import { eq, inArray, sql } from "drizzle-orm";
import { type ActivityCandidate, type ActivityPerson, activityPeople } from "./activity-rules";
import type { Tx } from "./db/client";
import { activity, activityAttendee, member, squad, troop } from "./db/schema";
import { SQUAD_LABEL } from "./squads";

type Row = typeof activity.$inferSelect;

/** A save made on a copy older than what is stored is refused, never merged (ADR 0022). */
export class Conflict extends Error {}

export type Loaded = {
  people: ActivityPerson[];
  troops: { id: number; name: string }[];
  squads: { id: number; troopId: number; label: string }[];
  stamp: string; // attendance_saved_at in microseconds, "" when not recorded
  savedBy: string | undefined; // "" when that Huynh trưởng was deleted
};

export async function load(tx: Tx, a: Row): Promise<Loaded> {
  const savedRows = await tx
    .select({ id: activityAttendee.memberId, troopId: activityAttendee.troopId })
    .from(activityAttendee)
    .where(eq(activityAttendee.activityId, a.id));
  const saved = new Map(savedRows.map((r) => [r.id, r.troopId]));
  const ids = [...saved.keys()];
  const rows = await tx
    .select({
      id: member.id,
      name: member.fullName,
      kind: member.kind,
      status: member.status,
      troopId: member.troopId,
      squadId: member.squadId,
    })
    .from(member)
    .where(
      ids.length > 0
        ? sql`(${member.status} = 'active' or ${inArray(member.id, ids)})`
        : eq(member.status, "active"),
    );
  const candidates: ActivityCandidate[] = rows;
  const troops = await tx.select({ id: troop.id, name: troop.name }).from(troop);
  const squads = (await tx.select().from(squad)).map((s) => ({
    id: s.id,
    troopId: s.troopId,
    label: `${SQUAD_LABEL[s.kind]} ${s.name}`,
  }));
  const stamp = (
    (await tx.execute(
      sql`select coalesce((extract(epoch from attendance_saved_at) * 1000000)::bigint::text, '') as s
          from activity where id = ${a.id}`,
    )) as unknown as { rows: { s: string }[] }
  ).rows[0]?.s;
  let savedBy: string | undefined;
  if (a.attendanceSavedAt)
    savedBy = a.attendanceSavedBy
      ? ((
          await tx
            .select({ n: member.fullName })
            .from(member)
            .where(eq(member.id, a.attendanceSavedBy))
        )[0]?.n ?? "")
      : "";
  return {
    people: activityPeople({ candidates, saved }),
    troops,
    squads,
    stamp: stamp ?? "",
    savedBy,
  };
}

/** Replaces the activity's attendance and guest count; throws `Conflict` on a stale `loaded` stamp. */
export async function saveAttendance(
  tx: Tx,
  o: {
    unitId: number;
    leaderId: number;
    activityId: number;
    checked: Set<number>;
    kinds: Map<number, "doan_sinh" | "huynh_truong">;
    guests: number;
    loaded: string;
  },
) {
  await tx.transaction(async (sp) => {
    const x = sp as unknown as Tx;
    const now = (
      (await x.execute(
        sql`select coalesce((extract(epoch from attendance_saved_at) * 1000000)::bigint::text, '') as s
            from activity where id = ${o.activityId} for update`,
      )) as unknown as { rows: { s: string }[] }
    ).rows[0]?.s;
    if ((now ?? "") !== o.loaded) throw new Conflict();
    const old = new Map(
      (
        await x
          .select({ id: activityAttendee.memberId, troopId: activityAttendee.troopId })
          .from(activityAttendee)
          .where(eq(activityAttendee.activityId, o.activityId))
      ).map((r) => [r.id, r.troopId]),
    );
    const current = new Map(
      (await x.select({ id: member.id, troopId: member.troopId }).from(member)).map((m) => [
        m.id,
        m.troopId,
      ]),
    );
    await x.delete(activityAttendee).where(eq(activityAttendee.activityId, o.activityId));
    const rows = [...o.checked].map((id) => {
      const isDs = o.kinds.get(id) === "doan_sinh";
      return {
        unitId: o.unitId,
        activityId: o.activityId,
        memberId: id,
        // The Đoàn at the time of saving: kept for who was already on the record.
        troopId: !isDs ? null : old.has(id) ? (old.get(id) ?? null) : (current.get(id) ?? null),
      };
    });
    if (rows.length > 0) await x.insert(activityAttendee).values(rows);
    await x
      .update(activity)
      .set({ guests: o.guests, attendanceSavedBy: o.leaderId, attendanceSavedAt: sql`now()` })
      .where(eq(activity.id, o.activityId));
  });
}
