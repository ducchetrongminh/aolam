import { desc, eq, sql } from "drizzle-orm";
import type { Context } from "hono";
import { type ActivityKind, dateRange, KIND_LABEL, KINDS } from "./activity-rules";
import type { Tx } from "./db/client";
import { activity, activityAttendee } from "./db/schema";
import { linkBtn } from "./layout";

// "Hoạt động đã tham dự" on a Đoàn sinh's page and a Huynh trưởng's record page (spec 012).
// Activities this person has a mark on, newest first, counts per kind. Not the "Trại huấn luyện"
// of spec 009: that is a camp of a higher level with a decision number; this is the unit's diary.

const STEP = 10;
const tag = "rounded-md border border-stone-300 bg-stone-100 px-2 py-0.5 text-xs text-stone-700";

/** The `?hoat-dong=N` of the page: how many to show, 10 by default, at most 200. */
export function activityLimit(c: Context): number {
  const n = Number(c.req.query("hoat-dong"));
  return Number.isInteger(n) && n >= STEP && n <= 200 ? n : STEP;
}

export async function profileActivities(tx: Tx, memberId: number, limit: number) {
  const rows = await tx
    .select({
      id: activity.id,
      name: activity.name,
      kind: activity.kind,
      startsOn: activity.startsOn,
      endsOn: activity.endsOn,
    })
    .from(activityAttendee)
    .innerJoin(activity, eq(activity.id, activityAttendee.activityId))
    .where(eq(activityAttendee.memberId, memberId))
    .orderBy(desc(activity.startsOn), desc(activity.id))
    .limit(limit + 1);
  const counts = await tx
    .select({ kind: activity.kind, n: sql<number>`count(*)::int` })
    .from(activityAttendee)
    .innerJoin(activity, eq(activity.id, activityAttendee.activityId))
    .where(eq(activityAttendee.memberId, memberId))
    .groupBy(activity.kind);
  return {
    items: rows.slice(0, limit),
    more: rows.length > limit,
    limit,
    counts: new Map<ActivityKind, number>(counts.map((r) => [r.kind, r.n])),
  };
}

export const ProfileActivities = (p: {
  data: Awaited<ReturnType<typeof profileActivities>>;
  unitId: number;
  here: string; // the page's own address, for "Xem thêm"
}) => (
  <section class="mt-8">
    <h2 class="text-xl font-bold">Hoạt động đã tham dự</h2>
    {p.data.items.length === 0 ? (
      <p class="mt-2 text-stone-600">Chưa tham dự hoạt động nào</p>
    ) : (
      <>
        <p class="mt-2 text-stone-700">
          {KINDS.map((k) => `${k.label} ${p.data.counts.get(k.code) ?? 0}`).join(" · ")}
        </p>
        <ul class="mt-2">
          {p.data.items.map((a) => (
            <li>
              <a
                href={`/don-vi/${p.unitId}/hoat-dong/${a.id}`}
                class="flex min-h-14 items-center justify-between gap-3 border-b border-stone-200 py-2 hover:bg-stone-50"
              >
                <span class="min-w-0">
                  <span class="block font-semibold">{a.name}</span>
                  <span class="block text-sm text-stone-600">
                    {dateRange(a.startsOn, a.endsOn)}
                  </span>
                </span>
                <span class={tag}>{KIND_LABEL[a.kind]}</span>
              </a>
            </li>
          ))}
        </ul>
        {p.data.more && (
          <a href={`${p.here}?hoat-dong=${p.data.limit + STEP}`} class={`${linkBtn} -ml-3`}>
            Xem thêm
          </a>
        )}
      </>
    )}
  </section>
);
