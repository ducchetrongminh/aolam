// Groups `members` and `structure` beyond import and edit (spec 017 T4): `get_member`, the status,
// chuyển Đoàn and tu học actions, and the Đội/Chúng/Đàn tools. Every rule is the web's own: the same
// role helpers (`canEditMember`, `canTransfer`), `parseTuHoc`, `statusSet`, `squadKindsFor`.
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { memberView } from "./ai-schema";
import { done, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";
import { member, squad, troop } from "./db/schema";

import { nameKey } from "./import-rows";
import { CAMPS, isLevel, LEVEL_CODES, LEVELS, levelLabel } from "./levels";
import { canEditMember, canTransfer } from "./member-access";
import { squadFits, statusSet, troopFits } from "./member-actions";
import { STATUS_LABEL } from "./member-rules";
import { NAME_MAX, nameTaken } from "./name-taken";
import { SQUAD_LABEL, squadKindsFor } from "./squads";
import { parseTuHoc, valuesOf } from "./tu-hoc";

const NOT_FOUND = "Không tìm thấy Đoàn sinh này trong đơn vị.";
const id = z.number().int().min(1).max(2_147_483_647);
const memberId = id.describe("id từ list_members");
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

/** A Đoàn sinh the grantor may edit, locked for update; or a refusal in the web's words. */
async function editable(ctx: ToolCtx, mid: number) {
  const m = (
    await ctx.tx
      .select()
      .from(member)
      .where(and(eq(member.id, mid), eq(member.kind, "doan_sinh")))
      .for("update")
  )[0];
  if (!m || !canEditMember(ctx.roles, m.troopId)) return undefined;
  return m;
}

// ---- reads ----

const getIn = z.object({ member_id: memberId }).strict();
export const getMember: Tool<typeof getIn> = {
  name: "get_member",
  group: "members",
  description:
    "Chi tiết một Đoàn sinh: các trường đọc được, quá trình tu học (bậc, trại, số quyết định). Không có " +
    "số điện thoại, địa chỉ, tên phụ huynh (chỉ ghi được).",
  schema: getIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const m = (
      await ctx.tx
        .select()
        .from(member)
        .where(and(eq(member.id, a.member_id), eq(member.kind, "doan_sinh")))
    )[0];
    if (!m) return refuse(NOT_FOUND);
    const [t, s] = await Promise.all([
      m.troopId ? ctx.tx.select().from(troop).where(eq(troop.id, m.troopId)) : [],
      m.squadId ? ctx.tx.select().from(squad).where(eq(squad.id, m.squadId)) : [],
    ]);
    const decisions: Record<string, string> = {};
    for (const l of LEVELS) {
      const v = m[`lv_${l.code}_decision_no` as keyof typeof m];
      if (typeof v === "string" && v) decisions[l.code] = v;
    }
    const exams: Record<string, string> = {};
    for (const l of LEVELS) {
      const v = m[`lv_${l.code}_exam_on` as keyof typeof m];
      if (typeof v === "string" && v) exams[l.code] = v;
    }
    return done({
      ...memberView(m, t[0]?.name ?? null, s[0]?.name ?? null),
      family_register_no: m.familyRegisterNo,
      bhd_register_no: m.bhdRegisterNo,
      refuge_on: m.refugeOn,
      level_exams: exams,
      level_decisions: decisions,
    });
  },
};

const none = z.object({}).strict();
export const listSquads: Tool<typeof none> = {
  name: "list_squads",
  group: "structure",
  description: "Các Đội/Chúng/Đàn của từng Đoàn, kèm số Đoàn sinh đang sinh hoạt.",
  schema: none,
  write: false,
  run: async (ctx) => {
    const [troops, squads, people] = await Promise.all([
      ctx.tx.select().from(troop),
      ctx.tx.select().from(squad),
      ctx.tx
        .select({ squadId: member.squadId, status: member.status, kind: member.kind })
        .from(member),
    ]);
    const collator = new Intl.Collator("vi");
    return done({
      squads: squads
        .map((s) => ({
          id: s.id,
          name: s.name,
          kind: SQUAD_LABEL[s.kind],
          troop: troops.find((t) => t.id === s.troopId)?.name ?? null,
          active_members: people.filter(
            (p) => p.squadId === s.id && p.kind === "doan_sinh" && p.status === "active",
          ).length,
        }))
        .sort((a, b) => collator.compare(`${a.troop}${a.name}`, `${b.troop}${b.name}`)),
    });
  },
};

// ---- members: set_status, transfer, set_study ----

const setStatus: Action<{ member_id: number; status: "active" | "inactive" | "transferred" }> = {
  action: "set_status",
  description: "Đổi tình trạng: active (sinh hoạt), inactive (nghỉ), transferred (chuyển đi)",
  shape: { member_id: memberId, status: z.enum(["active", "inactive", "transferred"]) },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const m = await editable(ctx, a.member_id);
    if (!m) return refuse(NOT_FOUND);
    if (m.status === a.status) return { kind: "none" };
    const set = statusSet(a.status);
    return {
      kind: "ready",
      changes: [
        { field: "status", old: STATUS_LABEL[m.status], new: STATUS_LABEL[a.status] },
        ...(m.squadRole && a.status !== "active"
          ? [{ field: "squad_role", old: m.squadRole, new: "(bỏ vai trò trưởng/phó)" }]
          : []),
      ],
      fingerprint: await sha({ m, set }),
      apply: async () => {
        await ctx.tx.update(member).set(set).where(eq(member.id, m.id));
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

const transfer: Action<{ member_id: number; troop: string; squad?: string }> = {
  action: "transfer",
  description:
    "Chuyển Đoàn sinh sang Đoàn khác (Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên)",
  shape: {
    member_id: memberId,
    troop: z.string().max(NAME_MAX).describe("Tên Đoàn mới"),
    squad: z
      .string()
      .max(NAME_MAX)
      .optional()
      .describe("Tên Đội/Chúng/Đàn của Đoàn mới; bỏ trống = Chưa xếp"),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    // Same order as the web: the right to transfer is checked before anything is read.
    if (!canTransfer(ctx.roles))
      return refuse(
        "Chỉ Gia trưởng, Liên Đoàn trưởng, Thư ký hoặc Quản trị viên mới chuyển Đoàn được.",
      );
    const m = (
      await ctx.tx
        .select()
        .from(member)
        .where(and(eq(member.id, a.member_id), eq(member.kind, "doan_sinh")))
        .for("update")
    )[0];
    if (!m) return refuse(NOT_FOUND);
    if (m.status !== "active")
      return refuse("Hãy đưa Đoàn sinh lại sinh hoạt trước khi chuyển Đoàn.");
    const troops = await ctx.tx.select().from(troop);
    const to = troops.filter((t) => nameKey(t.name) === nameKey(a.troop));
    if (to.length !== 1 || to[0]?.id === m.troopId)
      return refuse("Không có Đoàn như vậy để chuyển tới.", {
        troops: troops.filter((t) => t.id !== m.troopId).map((t) => t.name),
      });
    const target = to[0] as (typeof troops)[number];
    if (!troopFits(target, m.gender))
      return refuse(
        `Chỉ chuyển được sang Đoàn ${m.gender === "nu" ? "Nữ" : "Nam"} hoặc Đoàn Chung.`,
      );
    const groups = (await ctx.tx.select().from(squad).where(eq(squad.troopId, target.id))).filter(
      (s) => squadFits(s, m.gender),
    );
    const wanted = a.squad ? clean(a.squad) : "";
    const group = wanted ? groups.find((s) => nameKey(s.name) === nameKey(wanted)) : undefined;
    if (wanted && !group) return refuse("Hãy chọn Đội/Chúng/Đàn của Đoàn này.");
    const old = m.troopId ? troops.find((t) => t.id === m.troopId) : undefined;
    const set = { troopId: target.id, squadId: group?.id ?? null, squadRole: null };
    return {
      kind: "ready",
      changes: [
        { field: "troop", old: old?.name ?? "(chưa có)", new: target.name },
        {
          field: "squad",
          old: m.squadId ? "(Đội/Chúng/Đàn cũ)" : "Chưa xếp",
          new: group ? `${SQUAD_LABEL[group.kind]} ${group.name}` : "Chưa xếp",
        },
        ...(m.squadRole ? [{ field: "squad_role", old: m.squadRole, new: "(bỏ vai trò)" }] : []),
      ],
      fingerprint: await sha({ m, set }),
      apply: async () => {
        await ctx.tx.update(member).set(set).where(eq(member.id, m.id));
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

const dateText = z.string().max(20).describe("dd/mm/yyyy, hoặc rỗng để xóa");
type StudyIn = {
  member_id: number;
  levels?: Record<string, { on?: string; exam?: string; decision?: string }>;
  camps?: Record<string, { on?: string; decision?: string }>;
  current_level?: (typeof LEVEL_CODES)[number];
};
const setStudy: Action<StudyIn> = {
  action: "set_study",
  description:
    "Ghi quá trình tu học: ngày lên bậc (on), ngày trúng cách (exam), số quyết định (decision) theo mã bậc; ngày và số quyết định của trại; và bậc đang học (current_level)",
  shape: {
    member_id: memberId,
    levels: z
      .partialRecord(
        z.enum(LEVEL_CODES),
        z
          .object({
            on: dateText.optional(),
            exam: dateText.optional(),
            decision: z.string().max(60).optional(),
          })
          .strict(),
      )
      .optional(),
    camps: z
      .partialRecord(
        z.enum(CAMPS.map((k) => k.code) as [string, ...string[]]),
        z.object({ on: dateText.optional(), decision: z.string().max(60).optional() }).strict(),
      )
      .optional(),
    current_level: z.enum(LEVEL_CODES).optional(),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const m = await editable(ctx, a.member_id);
    if (!m) return refuse(NOT_FOUND);
    // Start from what is stored, lay the AI's values over it, and let the web's parser judge.
    const v = valuesOf(m);
    const body: Record<string, string> = { ...v };
    const touched: string[] = [];
    for (const [code, x] of Object.entries(a.levels ?? {})) {
      if (x.on !== undefined) {
        body[`${code}_on`] = x.on;
        touched.push(`${code}_on`);
      }
      if (x.exam !== undefined) {
        body[`${code}_exam`] = x.exam;
        touched.push(`${code}_exam`);
      }
      if (x.decision !== undefined) {
        body[`${code}_dec`] = x.decision;
        touched.push(`${code}_dec`);
      }
    }
    for (const [code, x] of Object.entries(a.camps ?? {})) {
      if (x.on !== undefined) {
        body[`${code}_on`] = x.on;
        touched.push(`${code}_on`);
      }
      if (x.decision !== undefined) {
        body[`${code}_dec`] = x.decision;
        touched.push(`${code}_dec`);
      }
    }
    if (touched.length === 0 && a.current_level === undefined)
      return refuse("Cần ít nhất một thay đổi.");
    const parsed = parseTuHoc(body, false, m.birthDate ?? "1900-01-01");
    const errors = Object.entries(parsed.e).map(([field, message]) => ({ field, message }));
    if (errors.length) return { kind: "errors", errors };
    const changes = touched
      .filter((k) => (v[k] ?? "") !== (body[k] ?? ""))
      .map((k) => ({ field: k, old: v[k] || "(trống)", new: body[k] || "(trống)" }));
    const level = a.current_level;
    if (level && isLevel(level) && level !== m.currentLevel)
      changes.push({
        field: "current_level",
        old: m.currentLevel ? levelLabel(m.currentLevel) : "(trống)",
        new: levelLabel(level),
      });
    if (changes.length === 0) return { kind: "none" };
    const set = {
      ...parsed.cols,
      ...(level && changes.some((c) => c.field === "current_level") ? { currentLevel: level } : {}),
    };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ m, set }),
      apply: async () => {
        await ctx.tx.update(member).set(set).where(eq(member.id, m.id));
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

// ---- structure: create_squad, rename_squad, assign_squad ----

async function troopByName(ctx: ToolCtx, name: string) {
  const all = (await ctx.tx.select().from(troop)).filter((t) => nameKey(t.name) === nameKey(name));
  return all.length === 1 ? all[0] : undefined;
}
const nameError = async (ctx: ToolCtx, name: string, troopId: number, except?: number) => {
  if (!name) return "Hãy nhập tên.";
  if (name.length > NAME_MAX) return `Tên dài tối đa ${NAME_MAX} ký tự.`;
  if (await nameTaken(ctx.tx, squad, name, except, eq(squad.troopId, troopId)))
    return "Đoàn này đã có Đội/Chúng/Đàn tên này.";
  return "";
};

const createSquad: Action<{ troop: string; name: string; kind?: "doi" | "chung" | "dan" }> = {
  action: "create_squad",
  description:
    "Tạo Đội/Chúng/Đàn trong một Đoàn (kind chỉ cần khi Đoàn Chung của ngành Thiếu, Thanh)",
  shape: {
    troop: z.string().max(NAME_MAX).describe("Tên Đoàn"),
    name: z.string().max(NAME_MAX + 50),
    kind: z.enum(["doi", "chung", "dan"]).optional(),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const t = await troopByName(ctx, a.troop);
    if (!t || !canEditMember(ctx.roles, t.id))
      return refuse("Không tìm thấy Đoàn này trong đơn vị.");
    const allowed = squadKindsFor(t.branch, t.gender);
    const name = clean(a.name);
    const errors: { field: string; message: string }[] = [];
    const e = await nameError(ctx, name, t.id);
    if (e) errors.push({ field: "name", message: e });
    const kind =
      allowed.length === 1 ? allowed[0] : a.kind && allowed.includes(a.kind) ? a.kind : undefined;
    if (!kind) errors.push({ field: "kind", message: "Hãy chọn Đội hoặc Chúng." });
    if (errors.length || !kind) return { kind: "errors", errors };
    return {
      kind: "ready",
      changes: [
        { field: "squad", old: "(chưa có)", new: `${SQUAD_LABEL[kind]} ${name} trong ${t.name}` },
      ],
      fingerprint: await sha({ t: t.id, name, kind }),
      apply: async () => {
        const made = await ctx.tx
          .insert(squad)
          .values({ unitId: ctx.unitId, troopId: t.id, name, kind })
          .onConflictDoNothing()
          .returning({ id: squad.id });
        if (!made[0]) throw new Error("squad exists");
        return { affected: 1 };
      },
    };
  },
};

async function squadOf(ctx: ToolCtx, troopName: string, name: string) {
  const t = await troopByName(ctx, troopName);
  if (!t) return undefined;
  const s = (await ctx.tx.select().from(squad).where(eq(squad.troopId, t.id))).filter(
    (x) => nameKey(x.name) === nameKey(name),
  );
  return s.length === 1 ? { t, s: s[0] as (typeof s)[number] } : undefined;
}

const renameSquad: Action<{ troop: string; squad: string; new_name: string }> = {
  action: "rename_squad",
  description: "Đổi tên một Đội/Chúng/Đàn",
  shape: {
    troop: z.string().max(NAME_MAX),
    squad: z.string().max(NAME_MAX).describe("Tên hiện tại"),
    new_name: z.string().max(NAME_MAX + 50),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const f = await squadOf(ctx, a.troop, a.squad);
    if (!f || !canEditMember(ctx.roles, f.t.id)) return refuse("Không tìm thấy Đội/Chúng/Đàn này.");
    const name = clean(a.new_name);
    const e = await nameError(ctx, name, f.t.id, f.s.id);
    if (e) return { kind: "errors", errors: [{ field: "new_name", message: e }] };
    if (name === f.s.name) return { kind: "none" };
    return {
      kind: "ready",
      changes: [{ field: "name", old: f.s.name, new: name }],
      fingerprint: await sha({ s: f.s, name }),
      apply: async () => {
        await ctx.tx.update(squad).set({ name }).where(eq(squad.id, f.s.id));
        return { affected: 1 };
      },
    };
  },
};

const assignSquad: Action<{ member_id: number; squad?: string }> = {
  action: "assign_squad",
  description: "Xếp Đoàn sinh vào Đội/Chúng/Đàn của Đoàn hiện tại; bỏ trống squad = Chưa xếp",
  shape: { member_id: memberId, squad: z.string().max(NAME_MAX).optional() },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const m = await editable(ctx, a.member_id);
    if (!m || !m.troopId) return refuse(NOT_FOUND);
    const groups = await ctx.tx.select().from(squad).where(eq(squad.troopId, m.troopId));
    const wanted = a.squad ? clean(a.squad) : "";
    const group = wanted ? groups.find((s) => nameKey(s.name) === nameKey(wanted)) : undefined;
    if (wanted && !group)
      return {
        kind: "errors",
        errors: [{ field: "squad", message: "Không có Đội/Chúng/Đàn như vậy trong Đoàn." }],
      };
    if (group && !squadFits(group, m.gender))
      return {
        kind: "errors",
        errors: [
          {
            field: "squad",
            message: `${SQUAD_LABEL[group.kind]} này không hợp với giới tính của Đoàn sinh.`,
          },
        ],
      };
    if ((group?.id ?? null) === m.squadId) return { kind: "none" };
    // The role does not follow to another group (same rule as the form).
    const set = { squadId: group?.id ?? null, squadRole: null };
    const old = groups.find((s) => s.id === m.squadId);
    return {
      kind: "ready",
      changes: [
        {
          field: "squad",
          old: old ? `${SQUAD_LABEL[old.kind]} ${old.name}` : "Chưa xếp",
          new: group ? `${SQUAD_LABEL[group.kind]} ${group.name}` : "Chưa xếp",
        },
      ],
      fingerprint: await sha({ m, set }),
      apply: async () => {
        await ctx.tx.update(member).set(set).where(eq(member.id, m.id));
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

export const memberWrites = defineWrites("members", "Đoàn sinh", [setStatus, transfer, setStudy]);
export const structureWrites = defineWrites("structure", "Đội/Chúng/Đàn", [
  createSquad,
  renameSquad,
  assignSquad,
]);
