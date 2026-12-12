// Group `activities` (spec 017 T7): hoạt động and their attendance. Same rules as the pages:
// `validateActivity` (activity-rules.ts) for the fields, `load` / `saveAttendance` (activity-data.ts)
// for attendance. Every Huynh trưởng may do all of this on the web (only delete is for managers, and
// no tool deletes), so there is no role check here either.
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { load, saveAttendance } from "./activity-data";
import {
  type ActivityValues,
  countAttendance,
  KIND_LABEL,
  KINDS,
  NAME_MAX,
  NOTE_MAX,
  PLACE_MAX,
  parseGuests,
  validateActivity,
} from "./activity-rules";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { done, refuse, type Tool, type ToolResult } from "./ai-types";
import { activity } from "./db/schema";
import { formatDate } from "./member-rules";

const NOT_FOUND = "Không tìm thấy hoạt động này trong đơn vị.";
const activityId = z.number().int().min(1).max(2_147_483_647).describe("id từ list_activities");
const kindCodes = KINDS.map((k) => k.code) as [string, ...string[]];
const dateIn = z.string().max(20).describe("dd/mm/yyyy hoặc yyyy-mm-dd");

const view = (a: typeof activity.$inferSelect) => ({
  id: a.id,
  name: a.name,
  kind: a.kind,
  kind_label: KIND_LABEL[a.kind],
  starts_on: a.startsOn,
  ends_on: a.endsOn,
  place: a.place,
  note: a.note,
  guests: a.guests,
  attendance_saved_at: a.attendanceSavedAt,
});

// ---------------------------------------------------------------- reads

const listIn = z
  .object({
    kind: z.enum(kindCodes).optional(),
    year: z.number().int().min(1900).max(2200).optional(),
    limit: z.number().int().min(1).max(100).default(50),
    offset: z.number().int().min(0).max(100_000).default(0),
  })
  .strict();
const listActivities: Tool<typeof listIn> = {
  name: "list_activities",
  group: "activities",
  description:
    "Danh sách hoạt động (trại, lễ, khóa tu…), mới nhất trước, kèm số người đã điểm danh. Lọc theo loại, năm.",
  schema: listIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const where = and(
      a.kind ? eq(activity.kind, a.kind as never) : undefined,
      a.year ? sql`extract(year from ${activity.startsOn}) = ${a.year}` : undefined,
    );
    const total = (
      await ctx.tx.select({ n: sql<number>`count(*)::int` }).from(activity).where(where)
    )[0]?.n;
    const rows = await ctx.tx
      .select({
        a: activity,
        n: sql<number>`(select count(*)::int from activity_attendee x where x.activity_id = activity.id)`,
      })
      .from(activity)
      .where(where)
      .orderBy(sql`${activity.startsOn} desc, ${activity.id} desc`)
      .limit(a.limit)
      .offset(a.offset);
    return done({
      total,
      offset: a.offset,
      activities: rows.map((r) => ({
        id: r.a.id,
        name: r.a.name,
        kind: r.a.kind,
        starts_on: r.a.startsOn,
        ends_on: r.a.endsOn,
        recorded: r.a.attendanceSavedAt !== null,
        attendees: r.n,
      })),
    });
  },
};

const getIn = z.object({ activity_id: activityId }).strict();
const getActivity: Tool<typeof getIn> = {
  name: "get_activity",
  group: "activities",
  description:
    "Chi tiết một hoạt động: thông tin, số khách, những ai đã điểm danh, và những ai có thể thêm (id, tên) để dùng với set_activity_roll_call.",
  schema: getIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const row = (await ctx.tx.select().from(activity).where(eq(activity.id, a.activity_id)))[0];
    if (!row) return refuse(NOT_FOUND);
    const l = await load(ctx.tx, row);
    const here = l.people.filter((p) => p.checked);
    const n = countAttendance(here, row.guests);
    const person = (p: (typeof here)[number]) => ({
      member_id: p.id,
      name: p.name,
      kind: p.kind,
      note: p.note || undefined,
    });
    return done({
      ...view(row),
      date_text: row.endsOn
        ? `${formatDate(row.startsOn)} – ${formatDate(row.endsOn)}`
        : formatDate(row.startsOn),
      summary: n.line,
      attendees: here.map(person),
      can_add: l.people.filter((p) => !p.checked).map(person),
    });
  },
};

// ---------------------------------------------------------------- writes

type Fields = {
  name?: string;
  kind?: string;
  starts_on?: string;
  ends_on?: string;
  place?: string;
  note?: string;
};
const fieldShape = {
  name: z
    .string()
    .max(NAME_MAX + 50)
    .optional(),
  kind: z
    .enum(kindCodes)
    .optional()
    .describe(KINDS.map((k) => `${k.code} = ${k.label}`).join(", ")),
  starts_on: dateIn.optional(),
  ends_on: dateIn.optional().describe("Bỏ trống hoặc rỗng = một ngày"),
  place: z
    .string()
    .max(PLACE_MAX + 50)
    .optional(),
  note: z
    .string()
    .max(NOTE_MAX + 100)
    .optional(),
};
const valuesOf = (a: typeof activity.$inferSelect): ActivityValues => ({
  name: a.name,
  kind: a.kind,
  startsOn: a.startsOn,
  endsOn: a.endsOn,
  place: a.place,
  note: a.note,
});
const show = (v: ActivityValues) => ({
  name: v.name,
  kind: KIND_LABEL[v.kind],
  starts_on: v.startsOn,
  ends_on: v.endsOn ?? "(một ngày)",
  place: v.place ?? "(trống)",
  note: v.note ?? "(trống)",
});
const problems = (e: Record<string, string>) =>
  Object.entries(e).map(([field, message]) => ({ field, message }));

const createActivity: Action<Fields> = {
  action: "create_activity",
  description: "Tạo hoạt động. Bắt buộc name, kind, starts_on.",
  shape: fieldShape,
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const r = validateActivity({
      name: a.name,
      kind: a.kind,
      startsOn: a.starts_on,
      endsOn: a.ends_on,
      place: a.place,
      note: a.note,
    });
    if (!r.ok) return { kind: "errors", errors: problems(r.errors) };
    return {
      kind: "ready",
      changes: [{ field: "activity", old: "(chưa có)", new: show(r.values) }],
      fingerprint: await sha(r.values),
      apply: async () => {
        const [row] = await ctx.tx
          .insert(activity)
          .values({ ...r.values, unitId: ctx.unitId, createdBy: ctx.leader.id })
          .returning({ id: activity.id });
        return {
          affected: 1,
          touched: row ? [{ entity: "activity" as const, id: row.id }] : undefined,
        };
      },
    };
  },
};

const updateActivity: Action<Fields & { activity_id: number }> = {
  action: "update_activity",
  description: "Sửa hoạt động: chỉ nêu các trường cần đổi, còn lại giữ nguyên.",
  shape: { activity_id: activityId, ...fieldShape },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const row = (
      await ctx.tx.select().from(activity).where(eq(activity.id, a.activity_id)).for("update")
    )[0];
    if (!row) return refuse(NOT_FOUND);
    const old = valuesOf(row);
    const r = validateActivity({
      name: a.name ?? old.name,
      kind: a.kind ?? old.kind,
      startsOn: a.starts_on ?? old.startsOn,
      endsOn: a.ends_on ?? old.endsOn,
      place: a.place ?? old.place,
      note: a.note ?? old.note,
    });
    if (!r.ok) return { kind: "errors", errors: problems(r.errors) };
    const was = show(old) as Record<string, string>;
    const now = show(r.values) as Record<string, string>;
    const changes = Object.keys(now)
      .filter((k) => was[k] !== now[k])
      .map((k) => ({ field: k, old: was[k], new: now[k] }));
    if (changes.length === 0) return { kind: "none" };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ row, values: r.values }),
      apply: async () => {
        await ctx.tx.update(activity).set(r.values).where(eq(activity.id, row.id));
        return { affected: 1, touched: [{ entity: "activity" as const, id: row.id }] };
      },
    };
  },
};

const setRollCall: Action<{
  activity_id: number;
  add?: number[];
  remove?: number[];
  guests?: number;
}> = {
  action: "set_activity_roll_call",
  description:
    "Điểm danh hoạt động: add = member_id thêm vào danh sách tham dự, remove = bỏ ra, guests = số khách. " +
    "Chỉ thêm được người có trong can_add của get_activity.",
  shape: {
    activity_id: activityId,
    add: z.array(z.number().int().min(1).max(2_147_483_647)).max(200).optional(),
    remove: z.array(z.number().int().min(1).max(2_147_483_647)).max(200).optional(),
    guests: z.number().int().min(0).max(9999).optional(),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const row = (
      await ctx.tx.select().from(activity).where(eq(activity.id, a.activity_id)).for("update")
    )[0];
    if (!row) return refuse(NOT_FOUND);
    if (!a.add?.length && !a.remove?.length && a.guests === undefined)
      return refuse("Cần ít nhất một thay đổi.");
    const l = await load(ctx.tx, row);
    // Only who the page lists is accepted (someone else, or someone gone and not on the record, is refused).
    const allowed = new Map(l.people.map((p) => [p.id, p]));
    const errors: { row: number; field: string; message: string }[] = [];
    const checked = new Set(l.people.filter((p) => p.checked).map((p) => p.id));
    const check = (ids: number[] | undefined, field: string, f: (id: number) => void) =>
      ids?.forEach((id, i) => {
        if (!allowed.has(id))
          errors.push({
            row: i,
            field,
            message: "Người này không có trong danh sách điểm danh của hoạt động.",
          });
        else f(id);
      });
    check(a.add, "add", (id) => checked.add(id));
    check(a.remove, "remove", (id) => checked.delete(id));
    if (errors.length) return { kind: "errors", errors };
    const guests = a.guests ?? row.guests;
    if (parseGuests(String(guests)) === undefined)
      return {
        kind: "errors",
        errors: [{ row: -1, field: "guests", message: "Nhập số nguyên từ 0 đến 9999." }],
      };
    const was = new Set(l.people.filter((p) => p.checked).map((p) => p.id));
    const added = [...checked].filter((id) => !was.has(id));
    const removed = [...was].filter((id) => !checked.has(id));
    if (added.length + removed.length === 0 && guests === row.guests) return { kind: "none" };
    const changes: unknown[] = [
      ...added.map((id) => ({
        member_id: id,
        name: allowed.get(id)?.name,
        old: "chưa tham dự",
        new: "tham dự",
      })),
      ...removed.map((id) => ({
        member_id: id,
        name: allowed.get(id)?.name,
        old: "tham dự",
        new: "bỏ khỏi danh sách",
      })),
      ...(guests !== row.guests ? [{ field: "guests", old: row.guests, new: guests }] : []),
    ];
    if (l.stamp !== "")
      changes.unshift({ overwrites: true, note: "Hoạt động đã được điểm danh trước đó." });
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ id: row.id, stamp: l.stamp, checked: [...checked].sort(), guests }),
      apply: async () => {
        await saveAttendance(ctx.tx, {
          unitId: ctx.unitId,
          leaderId: ctx.leader.id,
          activityId: row.id,
          checked,
          kinds: new Map(l.people.map((p) => [p.id, p.kind])),
          guests,
          loaded: l.stamp,
        });
        return {
          affected: added.length + removed.length,
          touched: [{ entity: "activity" as const, id: row.id }],
        };
      },
    };
  },
};

const activityWrites = defineWrites("activities", "Hoạt động", [
  createActivity,
  updateActivity,
  setRollCall,
]);
/** Registered in `ai-tools.ts`. */
export const activityTools: Tool[] = [
  listActivities,
  getActivity,
  ...activityWrites,
] as unknown as Tool[];
