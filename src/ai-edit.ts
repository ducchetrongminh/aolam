// `preview_member_edit` and `confirm_member_edit` (spec 016 T6, ADR 0032). The change is merged into
// the stored profile and checked by the same `validateMemberChange` as the web form; the preview
// shows old → new (phone and address: only whether an old value exists); confirm accepts only if
// the person's stored data is exactly what the preview saw (S2).
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { savePreview, sha, takePreview } from "./ai-preview";
import { WRITE_ONLY_FIELDS } from "./ai-schema";
import { done, REVIEW_AGAIN, refuse, type Tool, type ToolCtx } from "./ai-types";
import { member, squad, troop } from "./db/schema";
import { nameKey } from "./import-rows";
import { LEVEL_CODES } from "./levels";
import { canEditMember } from "./member-access";
import { fromRow, type Values, validateMemberChange } from "./member-change";
import { formatDate } from "./member-rules";
import { fillRegisterNo } from "./register-no";
import { SQUAD_LABEL } from "./squads";

const text = z.string().max(300);
const changes = z
  .object({
    full_name: text,
    dharma_name: text,
    birth_date: text.describe("dd/mm/yyyy"),
    gender: z.enum(["nam", "nu"]),
    squad: text.describe('Tên Đội/Chúng/Đàn trong Đoàn hiện tại; "" để về Chưa xếp'),
    squad_role: z.enum(["leader", "assistant", ""]),
    joined_on: text.describe("dd/mm/yyyy, hoặc rỗng để xóa"),
    vow_on: text.describe("dd/mm/yyyy, hoặc rỗng để xóa"),
    guardian_name: text.describe("Chỉ ghi, không đọc lại được"),
    guardian_phone: text.describe("Chỉ ghi, không đọc lại được"),
    address: text.describe("Chỉ ghi, không đọc lại được"),
    current_level: z.enum(LEVEL_CODES),
  })
  .partial()
  .strict()
  .refine((c) => Object.keys(c).length > 0, "Cần ít nhất một thay đổi.");
type Changes = z.infer<typeof changes>;

// AI field → form value key.
const KEY: Record<keyof Changes, keyof Values> = {
  full_name: "name",
  dharma_name: "dharma",
  birth_date: "birth",
  gender: "gender",
  squad: "squad",
  squad_role: "role",
  joined_on: "joined",
  vow_on: "vow",
  guardian_name: "guardian",
  guardian_phone: "phone",
  address: "address",
  current_level: "level",
};
const FIELD_OF = Object.fromEntries(Object.entries(KEY).map(([f, k]) => [k, f])) as Record<
  string,
  string
>;
const WRITE_ONLY = new Set<string>(WRITE_ONLY_FIELDS);
const clean = (s: string) => s.trim().replace(/\s+/g, " ");
// ISO dates are accepted too: the form wants dd/mm/yyyy.
const asInput = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? formatDate(s) : s);

type Plan =
  | { kind: "errors"; errors: { field: string; message: string }[] }
  | { kind: "none" }
  | {
      kind: "ready";
      diff: { field: string; old: string; new: string }[];
      state: string;
      apply: () => Promise<void>;
    };

async function plan(ctx: ToolCtx, memberId: number, c: Changes): Promise<Plan | undefined> {
  const tx = ctx.tx;
  const m = (
    await tx
      .select()
      .from(member)
      .where(and(eq(member.id, memberId), eq(member.kind, "doan_sinh")))
      .for("update")
  )[0];
  const t = m?.troopId
    ? (await tx.select().from(troop).where(eq(troop.id, m.troopId)))[0]
    : undefined;
  if (!m || !t) return undefined;
  const squads = await tx.select().from(squad).where(eq(squad.troopId, t.id));
  const old = fromRow(m);
  const v: Values = { ...old };
  const errors: { field: string; message: string }[] = [];

  for (const [field, raw] of Object.entries(c) as [keyof Changes, string][]) {
    const val = typeof raw === "string" ? clean(raw) : raw;
    if (field === "squad") {
      if (val === "") v.squad = "";
      else {
        const hit = squads.filter((s) => nameKey(s.name) === nameKey(val));
        if (hit.length === 1) v.squad = String(hit[0]?.id);
        else
          errors.push({ field, message: `Không có Đội/Chúng/Đàn như vậy trong Đoàn ${t.name}.` });
      }
    } else if (field === "birth_date" || field === "joined_on" || field === "vow_on")
      v[KEY[field]] = asInput(val);
    else v[KEY[field]] = val;
  }
  // The old role does not follow to a new group (same rule as the form).
  const groupChanged = v.squad !== old.squad;
  if (groupChanged && c.squad_role === undefined) v.role = "";
  const genderChanged = v.gender !== m.gender;
  const oldGroup = m.squadId ? squads.find((s) => s.id === m.squadId) : undefined;
  const dropsGroup =
    genderChanged && !!m.squadId && !groupChanged && !!oldGroup && oldGroup.kind !== "dan";

  const { e, group, dates, columns } = await validateMemberChange(tx, t, v, m.id);
  if (dropsGroup) {
    delete e.squad;
    delete e.role;
  }
  for (const [k, message] of Object.entries(e)) errors.push({ field: FIELD_OF[k] ?? k, message });
  if (errors.length) return { kind: "errors", errors };

  const toSquad = dropsGroup ? null : group;
  const level = v.level ? (v.level as typeof m.currentLevel) : m.currentLevel;
  const set = {
    fullName: v.name,
    dharmaName: v.dharma || null,
    birthDate: dates.birth,
    gender: v.gender as "nam" | "nu",
    squadId: toSquad?.id ?? null,
    squadRole: toSquad && v.role ? (v.role as "leader" | "assistant") : null,
    joinedOn: dates.joined ?? null,
    vowOn: dates.vow ?? null,
    guardianName: v.guardian || null,
    guardianPhone: v.phone || null,
    currentLevel: level,
    ...columns,
  };
  const label = (k: keyof Values, x: Values) => {
    if (k === "squad") {
      const s = squads.find((q) => String(q.id) === x.squad);
      return s ? `${SQUAD_LABEL[s.kind]} ${s.name}` : "Chưa xếp";
    }
    return x[k] as string;
  };
  const after: Values = {
    ...v,
    squad: toSquad ? String(toSquad.id) : "",
    role: set.squadRole ?? "",
  };
  const diff: { field: string; old: string; new: string }[] = [];
  for (const [field, k] of Object.entries(KEY) as [keyof Changes, keyof Values][]) {
    const [a, b] = [old[k] as string, after[k] as string];
    // Write-only fields are always listed when sent, so an equal value cannot be told from a new one.
    if (a === b && !(WRITE_ONLY.has(field) && field in c)) continue;
    diff.push({
      field,
      old: WRITE_ONLY.has(field)
        ? a
          ? "đã có giá trị, sẽ thay"
          : "chưa có"
        : label(k, old) || "(trống)",
      new: label(k, after) || "(trống)",
    });
  }
  // A group dropped by a gender change shows too (the form asks the person to confirm this).
  if (dropsGroup && !diff.some((d) => d.field === "squad"))
    diff.push({ field: "squad", old: label("squad", old), new: "Chưa xếp (đổi giới tính)" });
  if (diff.length === 0) return { kind: "none" };
  const state = await sha({ id: m.id, old, set });
  return {
    kind: "ready",
    diff,
    state,
    apply: async () => {
      await tx.update(member).set(set).where(eq(member.id, m.id));
      await fillRegisterNo(tx, ctx.unitId, m.id);
    },
  };
}

const NOT_FOUND = "Không tìm thấy Đoàn sinh này trong đơn vị.";
const memberId = z.number().int().min(1).max(2_147_483_647).describe("id từ list_members");

async function allowed(ctx: ToolCtx, id: number) {
  const m = (
    await ctx.tx.select({ troopId: member.troopId }).from(member).where(eq(member.id, id))
  )[0];
  return !m || canEditMember(ctx.roles, m.troopId);
}

const previewIn = z.object({ member_id: memberId, changes });
export const previewMemberEdit: Tool<typeof previewIn> = {
  name: "preview_member_edit",
  group: "members",
  level: "write",
  description:
    "Xem trước việc sửa thông tin một Đoàn sinh (cũ → mới). Không ghi gì. Trả về preview_id: sau khi " +
    "người dùng đồng ý, gọi confirm_member_edit với đúng member_id, changes và preview_id.",
  schema: previewIn,
  write: false,
  run: async (ctx, a) => {
    if (!(await allowed(ctx, a.member_id))) return refuse(NOT_FOUND);
    const p = await plan(ctx, a.member_id, a.changes);
    if (!p) return refuse(NOT_FOUND);
    if (p.kind === "errors")
      return refuse("Chưa sửa được, hãy sửa các lỗi rồi xem trước lại.", { errors: p.errors });
    if (p.kind === "none") return done({ message: "Không có gì thay đổi.", changes: [] });
    const id = await savePreview(ctx, "edit", await sha(a), p.state);
    return done({
      preview_id: id,
      valid_for_minutes: 60,
      changes: p.diff,
      next: "Cho người dùng xem các thay đổi, hỏi họ có đồng ý không, rồi gọi confirm_member_edit.",
    });
  },
};

const confirmIn = z.object({
  preview_id: z.string().min(1).max(64),
  member_id: memberId,
  changes,
});
export const confirmMemberEdit: Tool<typeof confirmIn> = {
  name: "confirm_member_edit",
  group: "members",
  level: "write",
  description:
    "Ghi thay đổi đã xem trước. Chỉ khi người dùng đã đồng ý. Gửi lại đúng member_id, changes của " +
    "preview_member_edit và preview_id. Dùng được một lần.",
  schema: confirmIn,
  write: true,
  run: async (ctx, a) => {
    const stored = await takePreview(
      ctx,
      a.preview_id,
      "edit",
      await sha({ member_id: a.member_id, changes: a.changes }),
    );
    if (!stored) return refuse(REVIEW_AGAIN);
    if (!(await allowed(ctx, a.member_id))) return refuse(NOT_FOUND);
    const p = await plan(ctx, a.member_id, a.changes);
    if (p?.kind !== "ready" || p.state !== stored) return refuse(REVIEW_AGAIN);
    await p.apply();
    return {
      ...done({ updated: 1, fields: p.diff.map((d) => d.field) }, 1),
      action: "update_member",
      touched: [{ entity: "member" as const, id: a.member_id }],
    };
  },
};
