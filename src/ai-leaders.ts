// Group `leaders` (spec 017 T5): `list_leaders`, `get_leader` and the writes `update_leader`,
// `update_leader_record`, `set_leave`, `return_leader`. Every rule is the web's own: `mayEditLeader`,
// `leaderNameChange`, `checkLeaderDates`, `profileCheck`, `parseTuHoc`, `retire`, `otherManagers`.
// A leader's email, admin flag and PII (address, birth place, parents' names) are never returned.
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { done, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";
import { member } from "./db/schema";
import {
  checkLeaderDates,
  type LeaderDates,
  leaderNameChange,
  mayEditLeader,
} from "./leader-actions";
import {
  byGivenName,
  LAST_MANAGER,
  leaderWhere,
  otherManagers,
  retire,
  returnToActive,
  rolesByLeader,
  selectLeaders,
} from "./leaders";
import { formatDate } from "./member-rules";
import { profileCheck, profileFromBody, profileFromRow } from "./profile-fields";
import { fillRegisterNo } from "./register-no";
import { parseTuHoc, valuesOf } from "./tu-hoc";

const NOT_FOUND = "Không có Huynh trưởng này trong đơn vị.";
const id = z.number().int().min(1).max(2_147_483_647);
const leaderId = id.describe("id từ list_leaders");
const clean = (s: string) => s.trim().replace(/\s+/g, " ");
const PII_OLD = (had: boolean) => (had ? "đã có giá trị, sẽ thay" : "chưa có");

const rowOf = async (ctx: ToolCtx, lid: number) =>
  (
    await ctx.tx
      .select()
      .from(member)
      .where(and(eq(member.id, lid), eq(member.kind, "huynh_truong")))
      .for("update")
  )[0];

// ---- reads ----

const listIn = z
  .object({
    status: z.enum(["active", "inactive"]).default("active"),
    limit: z.number().int().min(1).max(100).default(50),
    offset: z.number().int().min(0).max(100_000).default(0),
  })
  .strict();
export const listLeaders: Tool<typeof listIn> = {
  name: "list_leaders",
  group: "leaders",
  description:
    "Danh sách Huynh trưởng (tên, pháp danh, tình trạng, chức vụ). Không có email, địa chỉ, số điện thoại.",
  schema: listIn,
  write: false,
  run: async (ctx, a) => {
    const all = (await selectLeaders(ctx.tx).where(leaderWhere(eq(member.status, a.status)))).sort(
      byGivenName,
    );
    const rolesOf = await rolesByLeader(ctx.tx);
    return done({
      total: all.length,
      offset: a.offset,
      leaders: all.slice(a.offset, a.offset + a.limit).map((l) => ({
        id: l.id,
        full_name: l.fullName,
        dharma_name: l.dharmaName,
        status: l.status,
        roles: rolesOf(l.id),
      })),
    });
  },
};

const getIn = z.object({ leader_id: leaderId }).strict();
export const getLeader: Tool<typeof getIn> = {
  name: "get_leader",
  group: "leaders",
  description:
    "Chi tiết một Huynh trưởng: lý lịch đọc được (ngày, số sổ, pháp danh, quy y), chức vụ, quá trình tu học. " +
    "Địa chỉ, nơi sinh, tên cha mẹ chỉ ghi được, không đọc lại.",
  schema: getIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const m = (
      await ctx.tx
        .select()
        .from(member)
        .where(and(eq(member.id, a.leader_id), eq(member.kind, "huynh_truong")))
    )[0];
    if (!m) return refuse(NOT_FOUND);
    const rolesOf = await rolesByLeader(ctx.tx);
    const study = Object.fromEntries(Object.entries(valuesOf(m)).filter(([, v]) => v));
    return done({
      id: m.id,
      full_name: m.fullName,
      dharma_name: m.dharmaName,
      status: m.status,
      birth_date: m.birthDate,
      joined_on: m.joinedOn,
      vow_on: m.vowOn,
      refuge_on: m.refugeOn,
      ordination_master: m.ordinationMaster,
      family_register_no: m.familyRegisterNo,
      bhd_register_no: m.bhdRegisterNo,
      roles: rolesOf(m.id),
      study,
    });
  },
};

// ---- writes ----

const updateLeader: Action<{ leader_id: number; full_name?: string; dharma_name?: string }> = {
  action: "update_leader",
  description:
    "Sửa họ tên và pháp danh của một Huynh trưởng (Thường vụ, Quản trị viên, hoặc chính người đó)",
  shape: {
    leader_id: leaderId,
    full_name: z.string().max(300).optional(),
    dharma_name: z.string().max(300).optional().describe('Rỗng "" để xóa'),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const m = await rowOf(ctx, a.leader_id);
    if (!m || !mayEditLeader(ctx.roles, m.id, ctx.leader.id)) return refuse(NOT_FOUND);
    if (a.full_name === undefined && a.dharma_name === undefined)
      return refuse("Cần ít nhất một thay đổi.");
    const change = leaderNameChange(
      clean(a.full_name ?? m.fullName),
      clean(a.dharma_name ?? m.dharmaName ?? ""),
    );
    if ("error" in change)
      return { kind: "errors", errors: [{ field: "full_name", message: change.error }] };
    const changes: { field: string; old: string; new: string }[] = [];
    if (change.set.fullName !== m.fullName)
      changes.push({ field: "full_name", old: m.fullName, new: change.set.fullName });
    if (change.set.dharmaName !== m.dharmaName)
      changes.push({
        field: "dharma_name",
        old: m.dharmaName ?? "(trống)",
        new: change.set.dharmaName ?? "(trống)",
      });
    if (changes.length === 0) return { kind: "none" };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ m, set: change.set }),
      apply: async () => {
        await ctx.tx.update(member).set(change.set).where(eq(member.id, m.id));
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

const profileShape = {
  family_no: z.string().max(60).optional().describe("Số sổ gia đình"),
  bhd_no: z.string().max(60).optional().describe("Số danh bộ BHD"),
  birth_place: z.string().max(300).optional().describe("Chỉ ghi, không đọc lại được"),
  address: z.string().max(300).optional().describe("Chỉ ghi, không đọc lại được"),
  refuge: dateText(),
  master: z.string().max(300).optional().describe("Bổn sư quy y"),
  father: z.string().max(300).optional().describe("Chỉ ghi, không đọc lại được"),
  mother: z.string().max(300).optional().describe("Chỉ ghi, không đọc lại được"),
};
function dateText() {
  return z.string().max(20).optional().describe("dd/mm/yyyy, hoặc rỗng để xóa");
}
const PROFILE_FIELD = {
  family_no: "familyNo",
  bhd_no: "bhdNo",
  birth_place: "birthPlace",
  address: "address",
  refuge: "refuge",
  master: "master",
  father: "father",
  mother: "mother",
} as const;
// Never returned: shown in a preview only as "đã có giá trị, sẽ thay" / "chưa có".
const WRITE_ONLY = new Set(["birth_place", "address", "father", "mother"]);

type RecordIn = {
  leader_id: number;
  birth?: string;
  joined?: string;
  vow?: string;
  study?: Record<string, string>;
} & { [K in keyof typeof profileShape]?: string };

const updateRecord: Action<RecordIn> = {
  action: "update_leader_record",
  description:
    "Sửa lý lịch (birth, joined, vow dạng dd/mm/yyyy; số sổ, quy y, bổn sư; nơi sinh, địa chỉ, cha, mẹ chỉ ghi) " +
    "và quá trình tu học (study: khóa như hl_kien_on, hl_kien_dec, hc_<trại>_on, so_thien_on, so_thien_exam, so_thien_dec). Thường vụ hoặc chính người đó",
  shape: {
    leader_id: leaderId,
    birth: dateText(),
    joined: dateText(),
    vow: dateText(),
    ...profileShape,
    study: z.record(z.string().max(40), z.string().max(60)).optional(),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const m = await rowOf(ctx, a.leader_id);
    if (!m || !mayEditLeader(ctx.roles, m.id, ctx.leader.id)) return refuse(NOT_FOUND);
    const fmt = (x: string | null) => (x ? formatDate(x) : "");
    const oldDates: LeaderDates = {
      birth: fmt(m.birthDate),
      joined: fmt(m.joinedOn),
      vow: fmt(m.vowOn),
    };
    const dates: LeaderDates = {
      birth: a.birth !== undefined ? clean(a.birth) : oldDates.birth,
      joined: a.joined !== undefined ? clean(a.joined) : oldDates.joined,
      vow: a.vow !== undefined ? clean(a.vow) : oldDates.vow,
    };
    const oldProfile = profileFromRow(m);
    const body: Record<string, unknown> = { ...oldProfile };
    const sentAs = a as Record<string, unknown>;
    for (const [f, k] of Object.entries(PROFILE_FIELD))
      if (sentAs[f] !== undefined) body[k] = sentAs[f];
    const profile = profileFromBody(body);
    const study = a.study ?? {};
    const oldStudy = valuesOf(m);
    const unknown = Object.keys(study).filter((k) => !(k in oldStudy));
    const errors: { field: string; message: string }[] = unknown.map((k) => ({
      field: `study.${k}`,
      message: "Khóa này không có trong quá trình tu học.",
    }));
    const sent =
      a.birth !== undefined ||
      a.joined !== undefined ||
      a.vow !== undefined ||
      Object.keys(PROFILE_FIELD).some((f) => (a as Record<string, unknown>)[f] !== undefined);
    if (!sent && Object.keys(study).length === 0) return refuse("Cần ít nhất một thay đổi.");
    const { e, dates: parsed } = checkLeaderDates(dates);
    const prof = await profileCheck(ctx.tx, profile, m.id);
    for (const [k, message] of Object.entries({ ...e, ...prof.e }))
      errors.push({ field: k, message });
    const tuBody = { ...oldStudy, ...study };
    const tu = parseTuHoc(tuBody, true, m.birthDate ?? "1900-01-01");
    if (Object.keys(study).length > 0)
      for (const [k, message] of Object.entries(tu.e))
        errors.push({ field: `study.${k}`, message });
    if (errors.length) return { kind: "errors", errors };

    const changes: { field: string; old: string; new: string }[] = [];
    for (const [f, k] of [
      ["birth", "birth"],
      ["joined", "joined"],
      ["vow", "vow"],
    ] as const)
      if (dates[k] !== oldDates[k])
        changes.push({ field: f, old: oldDates[k] || "(trống)", new: dates[k] || "(trống)" });
    for (const [f, k] of Object.entries(PROFILE_FIELD)) {
      if ((a as Record<string, unknown>)[f] === undefined) continue;
      const [was, now] = [oldProfile[k], profile[k]];
      if (WRITE_ONLY.has(f)) {
        // Always listed when sent: an equal value cannot be told from a new one.
        changes.push({ field: f, old: PII_OLD(!!was), new: now || "(trống)" });
      } else if (was !== now)
        changes.push({ field: f, old: was || "(trống)", new: now || "(trống)" });
    }
    for (const k of Object.keys(study))
      if ((oldStudy[k] ?? "") !== (tu.v[k] ?? ""))
        changes.push({
          field: `study.${k}`,
          old: oldStudy[k] || "(trống)",
          new: tu.v[k] || "(trống)",
        });
    if (changes.length === 0) return { kind: "none" };
    const set = {
      birthDate: parsed.birthDate ?? null,
      joinedOn: parsed.joinedOn ?? null,
      vowOn: parsed.vowOn ?? null,
      ...prof.columns,
      ...(Object.keys(study).length > 0 ? tu.cols : {}),
    };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ m, set }),
      apply: async () => {
        await ctx.tx.update(member).set(set).where(eq(member.id, m.id));
        await fillRegisterNo(ctx.tx, ctx.unitId, m.id);
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

const MANAGERS_ONLY = "Việc này dành cho Thường vụ và Quản trị viên của đơn vị.";

const setLeave: Action<{ leader_id: number }> = {
  action: "set_leave",
  description:
    "Cho Huynh trưởng nghỉ (Đã nghỉ): mất quyền vào đơn vị, chức vụ và giao tạm; hồ sơ giữ. Chỉ Thường vụ, Quản trị viên; không tự cho mình nghỉ",
  shape: { leader_id: leaderId },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    if (!ctx.roles.isManager) return refuse(MANAGERS_ONLY);
    const m = await rowOf(ctx, a.leader_id);
    if (!m) return refuse(NOT_FOUND);
    if (m.id === ctx.leader.id)
      return refuse("Bạn không tự cho mình nghỉ qua AI được. Hãy làm trên web (Rời đơn vị).");
    if (m.status !== "active") return { kind: "none" };
    if ((await otherManagers(ctx.tx, m.id)) === 0) return refuse(LAST_MANAGER);
    const roles = (await rolesByLeader(ctx.tx))(m.id);
    return {
      kind: "ready",
      changes: [
        { field: "status", old: "Đang sinh hoạt", new: "Đã nghỉ" },
        ...(roles.length > 0 ? [{ field: "roles", old: roles.join(", "), new: "(mất hết)" }] : []),
      ],
      fingerprint: await sha({ m, roles }),
      apply: async () => {
        await retire(ctx.tx, m.id);
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

const returnLeader: Action<{ leader_id: number }> = {
  action: "return_leader",
  description:
    "Đưa Huynh trưởng đã nghỉ lại sinh hoạt (chưa có chức vụ). Chỉ Thường vụ, Quản trị viên",
  shape: { leader_id: leaderId },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    if (!ctx.roles.isManager) return refuse(MANAGERS_ONLY);
    const m = await rowOf(ctx, a.leader_id);
    if (!m) return refuse(NOT_FOUND);
    if (m.status === "active") return { kind: "none" };
    return {
      kind: "ready",
      changes: [
        { field: "status", old: "Đã nghỉ", new: "Đang sinh hoạt" },
        { field: "roles", old: "(không)", new: "(chưa có chức vụ, gán lại trên web)" },
      ],
      fingerprint: await sha({ m }),
      apply: async () => {
        await returnToActive(ctx.tx, m.id);
        return { affected: 1, touched: [{ entity: "member", id: m.id }] };
      },
    };
  },
};

export const leaderWrites = defineWrites("leaders", "Huynh trưởng", [
  updateLeader,
  updateRecord,
  setLeave,
  returnLeader,
]);
