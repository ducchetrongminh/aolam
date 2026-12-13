// Group `unit_info` (spec 017 T9): `get_unit` (read columns only), the write action `update_unit`
// (managers, same validation as the web form via unit-info-rules.ts) and the reference tool
// `get_guide` (spec 010 articles, no group: every connection may read it).

import { eq } from "drizzle-orm";
import { z } from "zod";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { done, refuse, type Tool, type ToolResult } from "./ai-types";
import { commune, province, unit } from "./db/schema";
import { GUIDE } from "./guide-content";
import { introOf } from "./unit-home-rules";
import { checkUnitInfo, unitInfoSet } from "./unit-info-rules";
import { WEEKDAY_LABEL, type Weekday } from "./week";

const none = z.object({}).strict();

async function current(ctx: Parameters<Tool["run"]>[0]) {
  return (await ctx.tx.select().from(unit))[0];
}

export const getUnit: Tool<typeof none> = {
  name: "get_unit",
  group: "unit_info",
  description:
    "Thông tin đơn vị: tên, tự viện, địa chỉ tự viện, phường/xã, ngày sinh hoạt, lời giới thiệu.",
  schema: none,
  write: false,
  run: async (ctx): Promise<ToolResult> => {
    const u = await current(ctx);
    if (!u) return refuse("Không tìm thấy đơn vị.");
    const place = (
      await ctx.tx
        .select({ c: commune.name, p: province.name })
        .from(commune)
        .innerJoin(province, eq(province.code, commune.provinceCode))
        .where(eq(commune.code, u.commune))
    )[0];
    return done({
      id: u.id,
      name: u.name,
      temple_name: u.templeName,
      temple_address: u.templeAddress,
      commune: place ? `${place.c}, ${place.p}` : null,
      meeting_weekday: u.meetingWeekday,
      meeting_weekday_label: WEEKDAY_LABEL[u.meetingWeekday as Weekday] ?? null,
      intro: introOf(u.intro),
    });
  },
};

const updateUnit: Action<{
  name?: string;
  temple_name?: string;
  temple_address?: string;
  meeting_weekday?: number;
  intro?: string;
}> = {
  action: "update_unit",
  description: "Sửa thông tin đơn vị (chỉ Thường vụ, Quản trị viên): chỉ gửi các trường cần đổi",
  shape: {
    name: z.string().max(300).optional(),
    temple_name: z.string().max(300).optional(),
    temple_address: z.string().max(400).optional(),
    meeting_weekday: z
      .number()
      .int()
      .min(1)
      .max(7)
      .optional()
      .describe("1 = Thứ Hai … 7 = Chủ nhật"),
    intro: z.string().max(500).optional().describe("Tối đa 120 ký tự; rỗng = không hiện"),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    // Same as `managersOnly` on the web page.
    if (!ctx.roles.isManager)
      return refuse("Việc này dành cho Thường vụ và Quản trị viên của đơn vị.");
    const u = await current(ctx);
    if (!u) return refuse("Không tìm thấy đơn vị.");
    const { v, weekday, errors } = checkUnitInfo({
      name: a.name ?? u.name,
      templeName: a.temple_name ?? u.templeName,
      address: a.temple_address ?? u.templeAddress,
      meetingWeekday: String(a.meeting_weekday ?? u.meetingWeekday),
      intro: a.intro ?? introOf(u.intro),
    });
    const names = {
      name: "name",
      templeName: "temple_name",
      address: "temple_address",
      weekday: "meeting_weekday",
      intro: "intro",
    };
    const list = Object.entries(errors).map(([k, message]) => ({
      field: names[k as keyof typeof names],
      message: message as string,
    }));
    if (list.length) return { kind: "errors", errors: list };
    const set = unitInfoSet(v, weekday);
    const was = {
      name: u.name,
      temple_name: u.templeName,
      temple_address: u.templeAddress,
      meeting_weekday: String(u.meetingWeekday),
      intro: introOf(u.intro),
    };
    const now = {
      name: set.name,
      temple_name: set.templeName,
      temple_address: set.templeAddress,
      meeting_weekday: String(set.meetingWeekday),
      intro: set.intro,
    };
    const changes = (Object.keys(now) as (keyof typeof now)[])
      .filter((k) => was[k] !== now[k])
      .map((k) => ({ field: k, old: was[k] || "(trống)", new: now[k] || "(trống)" }));
    if (changes.length === 0) return { kind: "none" };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ was: u, set }),
      apply: async () => {
        await ctx.tx.update(unit).set(set).where(eq(unit.id, ctx.unitId));
        return { affected: 1 };
      },
    };
  },
};
export const unitWrites = defineWrites("unit_info", "Thông tin đơn vị", [updateUnit]);

const guideIn = z
  .object({ slug: z.string().max(60).optional().describe("Bỏ trống để xem danh sách bài") })
  .strict();
export const getGuide: Tool<typeof guideIn> = {
  name: "get_guide",
  description:
    "Hướng dẫn sử dụng Áo Lam: danh sách bài, hoặc nội dung một bài (các bước, câu hỏi thường gặp).",
  schema: guideIn,
  write: false,
  run: async (_ctx, a): Promise<ToolResult> => {
    if (!a.slug)
      return done({
        articles: GUIDE.map((g) => ({ slug: g.slug, title: g.title, summary: g.summary })),
      });
    const g = GUIDE.find((x) => x.slug === a.slug);
    if (!g) return refuse("Không có bài hướng dẫn này.", { slugs: GUIDE.map((x) => x.slug) });
    return done({
      slug: g.slug,
      title: g.title,
      summary: g.summary,
      who: g.who,
      steps: g.steps,
      faq: g.faq ?? [],
      notes: g.notes ?? [],
    });
  },
};
