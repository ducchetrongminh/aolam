// Group `attendance` (spec 017 T6): sĩ số and điểm danh by week. Reads mirror the pages; writes use the
// pages' own functions (`replaceHeadcountWeek`, `saveRollCall`, `loadPeople`, `weekday`, `pickWeek` rules)
// and the page's role rule (`canEditMember` for a roll call; sĩ số is open to every Huynh trưởng).
import { eq } from "drizzle-orm";
import { z } from "zod";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { done, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";
import { headcount, rollCall, troop } from "./db/schema";
import {
  type HeadcountRow,
  headcountHistory,
  loadWeek,
  MAX,
  replaceHeadcountWeek,
  thuongVuCount,
  weekday,
} from "./headcount-data";
import { nameKey } from "./import-rows";
import { canEditMember } from "./member-access";
import { activeCounts } from "./member-queries";
import { formatDate, parseInputDate, todayVN } from "./member-rules";
import { loadPeople, loadRecord, rollCallHistory, saveRollCall } from "./roll-call-data";
import { isMark, type RollStatus } from "./roll-call-people";
import { addDays, defaultWeek, meetingOn, WEEKDAY_LABEL, type Weekday, weekStart } from "./week";

const BTV = "Ban Thường vụ";
const MARK_LABEL: Record<RollStatus, string> = {
  present: "Có mặt",
  excused: "Vắng có phép",
  unexcused: "Vắng không phép",
};
const weekIn = z
  .string()
  .max(20)
  .optional()
  .describe(
    "Một ngày bất kỳ của tuần (dd/mm/yyyy hoặc yyyy-mm-dd); bỏ trống = tuần sinh hoạt gần nhất",
  );
const troopIn = z.string().min(1).max(100).describe("Tên Đoàn");

/** The week asked for (any day of it), or the latest meeting week. A later week is refused (spec 007). */
type Resolved = { error: string } | { error?: undefined; week: string; last: string; day: Weekday };
async function resolveWeek(ctx: ToolCtx, input: string | undefined): Promise<Resolved> {
  const day = await weekday(ctx.tx);
  const last = defaultWeek(todayVN(), day);
  if (!input?.trim()) return { week: last, last, day };
  const d = parseInputDate(input);
  if (!d || d < "1900-01-01")
    return { error: "Ngày chưa đúng. Viết dạng dd/mm/yyyy hoặc yyyy-mm-dd." };
  const week = weekStart(d);
  if (week > last)
    return {
      error: `Chưa ghi được tuần sau tuần sinh hoạt gần nhất (tuần bắt đầu ${formatDate(last)}).`,
    };
  return { week, last, day };
}

async function findTroop(ctx: ToolCtx, name: string) {
  const all = (await ctx.tx.select().from(troop)).filter((t) => nameKey(t.name) === nameKey(name));
  return all.length === 1 ? all[0] : undefined;
}
const NO_TROOP = "Không tìm thấy Đoàn này trong đơn vị.";

// ---------------------------------------------------------------- reads

const weekOnly = z.object({ week: weekIn }).strict();
const getWeek: Tool<typeof weekOnly> = {
  name: "get_week",
  group: "attendance",
  description:
    "Tuần sinh hoạt: ngày sinh hoạt của đơn vị, tuần đã ghi sĩ số chưa, Đoàn nào đã điểm danh. Tuần bắt đầu thứ Hai.",
  schema: weekOnly,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const w = await resolveWeek(ctx, a.week);
    if (w.error !== undefined) return refuse(w.error);
    const [hc, rolls, troops] = await Promise.all([
      ctx.tx.select({ id: headcount.id }).from(headcount).where(eq(headcount.weekStart, w.week)),
      ctx.tx
        .selectDistinct({ troopId: rollCall.troopId })
        .from(rollCall)
        .where(eq(rollCall.weekStart, w.week)),
      ctx.tx.select().from(troop),
    ]);
    const done_ = new Set(rolls.map((r) => r.troopId));
    return done({
      week_start: w.week,
      week_end: addDays(w.week, 6),
      meeting_weekday: WEEKDAY_LABEL[w.day],
      meeting_on: meetingOn(w.week, w.day),
      is_latest_week: w.week === w.last,
      headcount_saved: hc.length > 0,
      roll_calls: troops.map((t) => ({ troop: t.name, saved: done_.has(t.id) })),
    });
  },
};

const getHeadcount: Tool<typeof weekOnly> = {
  name: "get_headcount",
  group: "attendance",
  description:
    "Sĩ số của một tuần: từng Đoàn và Ban Thường vụ (sĩ số, Đoàn sinh cũ/mới có mặt, Huynh trưởng có mặt).",
  schema: weekOnly,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const r = await resolveWeek(ctx, a.week);
    if (r.error !== undefined) return refuse(r.error);
    const w = await loadWeek(ctx.tx, r.week);
    const lines = w.troops
      .filter((t) => w.rows.has(t.id))
      .map((t) => {
        const x = w.rows.get(t.id) as NonNullable<ReturnType<typeof w.rows.get>>;
        return {
          troop: t.name,
          enrolled: x.enrolled,
          returning_present: x.returningPresent,
          new_present: x.newPresent,
          huynh_truong_present: x.huynhTruongPresent,
        };
      });
    const b = w.rows.get(null);
    return done({
      week_start: w.week,
      meeting_on: w.meetingOn,
      saved: w.rows.size > 0,
      saved_by: w.savedBy || null,
      saved_at: w.savedAt ?? null,
      troops: lines,
      ban_thuong_vu: b ? { enrolled: b.enrolled, present: b.huynhTruongPresent } : null,
    });
  },
};

const rollIn = z.object({ troop: troopIn, week: weekIn }).strict();
const getRollCall: Tool<typeof rollIn> = {
  name: "get_roll_call",
  group: "attendance",
  description:
    "Điểm danh một Đoàn trong một tuần: ai được liệt kê (id, tên, Huynh trưởng hay Đoàn sinh, dấu hiện tại) và ai bị ẩn.",
  schema: rollIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const t = await findTroop(ctx, a.troop);
    if (!t) return refuse(NO_TROOP);
    const r = await resolveWeek(ctx, a.week);
    if (r.error !== undefined) return refuse(r.error);
    const rec = await loadRecord(ctx.tx, t, r.week);
    const on = rec.meetingOn ?? meetingOn(r.week, r.day);
    const l = await loadPeople(ctx.tx, t, r.week, on, rec);
    const collator = new Intl.Collator("vi");
    const sorted = (xs: typeof l.leaders) =>
      [...xs].sort((p, q) => collator.compare(p.name, q.name));
    const view = (p: (typeof l.leaders)[number]) => ({
      member_id: p.id,
      name: p.name,
      kind: p.kind,
      mark: p.mark || null,
      note: p.note || undefined,
    });
    return done({
      troop: t.name,
      week_start: r.week,
      meeting_on: on,
      saved: rec.marks.size > 0,
      saved_by: rec.savedBy || null,
      huynh_truong: sorted(l.leaders).map(view),
      doan_sinh: sorted(l.doanSinh).map(view),
      added_optional: sorted(l.added).map(view),
      hidden: l.hidden,
      marks: Object.keys(MARK_LABEL),
    });
  },
};

const histIn = z
  .object({
    troop: z.string().max(100).optional().describe("Tên Đoàn; bỏ trống = sĩ số cả đơn vị"),
    limit: z.number().int().min(1).max(100).default(12),
    offset: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();
const history: Tool<typeof histIn> = {
  name: "get_attendance_history",
  group: "attendance",
  description:
    "Lịch sử các tuần đã ghi: sĩ số cả đơn vị, hoặc điểm danh của một Đoàn (nếu có troop). Mới nhất trước.",
  schema: histIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    if (a.troop) {
      const t = await findTroop(ctx, a.troop);
      if (!t) return refuse(NO_TROOP);
      const rows = await rollCallHistory(ctx.tx, t.id, a.limit, a.offset);
      return done({
        troop: t.name,
        weeks: rows.map((x) => ({
          week_start: x.week,
          meeting_on: x.on,
          doan_sinh_present: x.ds_present,
          doan_sinh: x.ds,
          huynh_truong_present: x.ht_present,
          huynh_truong: x.ht,
        })),
      });
    }
    const rows = await headcountHistory(ctx.tx, a.limit, a.offset);
    return done({
      weeks: rows.map((x) => ({
        week_start: x.week,
        meeting_on: x.meeting_on,
        doan_sinh_present: x.ds,
        doan_sinh_enrolled: x.ss,
        huynh_truong_present: x.ht,
        ban_thuong_vu_present: x.btv,
      })),
    });
  },
};

// ---------------------------------------------------------------- writes

type HcRow = {
  troop: string;
  enrolled?: number;
  returning_present?: number;
  new_present?: number;
  huynh_truong_present?: number;
};
const count = z.number().int().min(0).max(MAX);
const setHeadcount: Action<{ week?: string; rows: HcRow[] }> = {
  action: "set_headcount",
  description:
    `Ghi sĩ số một tuần. Mỗi dòng là một Đoàn (hoặc "${BTV}"): returning_present (Đoàn sinh cũ có mặt), ` +
    "new_present (mới), huynh_truong_present, enrolled (sĩ số; bỏ trống = giữ số đã ghi hoặc số đang sinh hoạt). " +
    "Các Đoàn không nêu giữ nguyên. Ghi đè dòng đã có sẽ được báo trong bản xem trước.",
  shape: {
    week: weekIn,
    rows: z
      .array(
        z
          .object({
            troop: troopIn,
            enrolled: count.optional(),
            returning_present: count.optional(),
            new_present: count.optional(),
            huynh_truong_present: count.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const r = await resolveWeek(ctx, a.week);
    if (r.error !== undefined) return refuse(r.error);
    const w = await loadWeek(ctx.tx, r.week);
    const active = await activeCounts(ctx.tx);
    const errors: { row: number; field?: string; message: string }[] = [];
    const next = new Map<number | null, HeadcountRow>();
    const changes: unknown[] = [];
    const seen = new Set<number | null>();
    for (const [i, x] of a.rows.entries()) {
      const isBtv = nameKey(x.troop) === nameKey(BTV);
      const t = isBtv ? undefined : w.troops.filter((y) => nameKey(y.name) === nameKey(x.troop));
      if (!isBtv && t?.length !== 1) {
        errors.push({ row: i, field: "troop", message: NO_TROOP });
        continue;
      }
      const id = isBtv ? null : (t?.[0]?.id as number);
      if (seen.has(id)) {
        errors.push({ row: i, field: "troop", message: "Đoàn này đã có ở dòng trước." });
        continue;
      }
      seen.add(id);
      const old = w.rows.get(id);
      // The page's rule: a Đoàn row exists when a present-count is filled; Ban Thường vụ needs "có mặt".
      const given = isBtv
        ? x.huynh_truong_present !== undefined
        : [x.returning_present, x.new_present, x.huynh_truong_present].some((v) => v !== undefined);
      if (!old && !given) {
        errors.push({
          row: i,
          message: isBtv ? "Nhập số Huynh trưởng có mặt." : "Nhập ít nhất một số có mặt.",
        });
        continue;
      }
      const row: HeadcountRow = isBtv
        ? {
            troopId: null,
            enrolled: x.enrolled ?? old?.enrolled ?? (await thuongVuCount(ctx.tx)),
            returningPresent: null,
            newPresent: null,
            huynhTruongPresent: x.huynh_truong_present ?? old?.huynhTruongPresent ?? 0,
          }
        : {
            troopId: id,
            enrolled: x.enrolled ?? old?.enrolled ?? active.get(id as number) ?? 0,
            returningPresent: x.returning_present ?? old?.returningPresent ?? 0,
            newPresent: x.new_present ?? old?.newPresent ?? 0,
            huynhTruongPresent: x.huynh_truong_present ?? old?.huynhTruongPresent ?? 0,
          };
      next.set(id, row);
      const show = (v: HeadcountRow | undefined) =>
        v
          ? {
              enrolled: v.enrolled,
              returning_present: v.returningPresent,
              new_present: v.newPresent,
              huynh_truong_present: v.huynhTruongPresent,
            }
          : "chưa ghi";
      changes.push({
        troop: isBtv ? BTV : t?.[0]?.name,
        overwrites: !!old,
        old: show(old),
        new: show(row),
      });
    }
    if (errors.length) return { kind: "errors", errors };
    const rows: HeadcountRow[] = [];
    for (const [id, old] of w.rows) {
      const n = next.get(id);
      rows.push(n ?? { ...old, troopId: id });
    }
    for (const [id, n] of next) if (!w.rows.has(id)) rows.push(n);
    rows.sort((p, q) => (p.troopId ?? 1e12) - (q.troopId ?? 1e12));
    return {
      kind: "ready",
      changes: [{ week_start: w.week, meeting_on: w.meetingOn }, ...changes],
      fingerprint: await sha({ week: w.week, stamp: w.stamp, rows }),
      apply: async () => {
        await replaceHeadcountWeek(ctx.tx, {
          unitId: ctx.unitId,
          leaderId: ctx.leader.id,
          week: w.week,
          meetingOn: w.meetingOn,
          rows: rows.map(
            ({ troopId, enrolled, returningPresent, newPresent, huynhTruongPresent }) => ({
              troopId,
              enrolled,
              returningPresent,
              newPresent,
              huynhTruongPresent,
            }),
          ),
          loaded: w.stamp,
        });
        return { affected: next.size };
      },
    };
  },
};

type RcIn = {
  troop: string;
  week?: string;
  marks: { member_id: number; status: RollStatus }[];
};
const setRollCall: Action<RcIn> = {
  action: "set_roll_call",
  description:
    "Điểm danh một Đoàn trong một tuần: marks = [{member_id, status: present|excused|unexcused}]. " +
    "Giữ các dấu đã lưu của người không nêu; mọi người được liệt kê (trừ nhóm 'mới thêm') phải có dấu. " +
    "Chỉ Thường vụ hoặc Huynh trưởng phụ trách Đoàn mới ghi được.",
  shape: {
    troop: troopIn,
    week: weekIn,
    marks: z
      .array(
        z
          .object({
            member_id: z.number().int().min(1).max(2_147_483_647),
            status: z.enum(["present", "excused", "unexcused"]),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const t = await findTroop(ctx, a.troop);
    if (!t || !canEditMember(ctx.roles, t.id)) return refuse(NO_TROOP);
    const r = await resolveWeek(ctx, a.week);
    if (r.error !== undefined) return refuse(r.error);
    const rec = await loadRecord(ctx.tx, t, r.week);
    const on = rec.meetingOn ?? meetingOn(r.week, r.day);
    const l = await loadPeople(ctx.tx, t, r.week, on, rec);
    const listed = [...l.leaders, ...l.doanSinh, ...l.added];
    const byId = new Map(listed.map((p) => [p.id, p]));
    const errors: { row: number; field: string; message: string }[] = [];
    const final = new Map<number, RollStatus>(rec.marks);
    const seen = new Set<number>();
    for (const [i, m] of a.marks.entries()) {
      // A person the page would not list (another Đoàn, left, marked elsewhere) is refused row by row.
      if (!byId.has(m.member_id)) {
        errors.push({
          row: i,
          field: "member_id",
          message: "Người này không có trong danh sách điểm danh của Đoàn tuần này.",
        });
        continue;
      }
      if (seen.has(m.member_id) || !isMark(m.status)) {
        errors.push({ row: i, field: "member_id", message: "Dòng trùng hoặc dấu không hợp lệ." });
        continue;
      }
      seen.add(m.member_id);
      final.set(m.member_id, m.status);
    }
    if (errors.length) return { kind: "errors", errors };
    const unmarked = [...l.leaders, ...l.doanSinh].filter((p) => !final.has(p.id));
    if (unmarked.length > 0)
      return {
        kind: "errors",
        errors: [
          {
            row: -1,
            field: "marks",
            message: `Chưa lưu: còn ${unmarked.length} người chưa chọn.`,
          },
        ],
      };
    // Only people the page lists can carry a mark (saved ones that left stay, as on the page).
    const rows = [...final]
      .filter(([id]) => byId.has(id))
      .map(([memberId, status]) => ({ memberId, status }))
      .sort((p, q) => p.memberId - q.memberId);
    const changes = rows
      .filter((x) => rec.marks.get(x.memberId) !== x.status)
      .map((x) => ({
        member_id: x.memberId,
        name: byId.get(x.memberId)?.name,
        overwrites: rec.marks.has(x.memberId),
        old: rec.marks.has(x.memberId)
          ? MARK_LABEL[rec.marks.get(x.memberId) as RollStatus]
          : "chưa chọn",
        new: MARK_LABEL[x.status],
      }));
    if (changes.length === 0) return { kind: "none" };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ week: r.week, troop: t.id, stamp: rec.stamp, rows }),
      apply: async () => {
        await saveRollCall(ctx.tx, {
          unitId: ctx.unitId,
          leaderId: ctx.leader.id,
          week: r.week,
          troopId: t.id,
          meetingOn: on,
          rows,
          loaded: rec.stamp,
        });
        return { affected: changes.length };
      },
    };
  },
};

const attendanceWrites = defineWrites("attendance", "Sĩ số và điểm danh", [
  setHeadcount,
  setRollCall,
]);
/** Registered in `ai-tools.ts`. */
export const attendanceTools: Tool[] = [
  getWeek,
  getHeadcount,
  getRollCall,
  history,
  ...attendanceWrites,
] as unknown as Tool[];
