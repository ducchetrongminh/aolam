// The tool table (spec 016, ADR 0032): the only things an AI can do. No tool deletes, changes a
// role or position, approves a join, manages connections or exports (test: the names are fixed).
import { eq } from "drizzle-orm";
import { z } from "zod";
import { activityTools } from "./ai-activities";
import { assetWrites, getAsset, listAssets } from "./ai-assets";
import { attendanceTools } from "./ai-attendance";
import { confirmMemberEdit, previewMemberEdit } from "./ai-edit";
import { fileWrites, listFiles } from "./ai-files";
import { allows, type Scope } from "./ai-groups";
import { confirmImport, IMPORT_HELP, previewImport } from "./ai-import";
import { getLeader, leaderWrites, listLeaders } from "./ai-leaders";
import { needsWrite } from "./ai-level";
import { getMember, listSquads, memberWrites, structureWrites } from "./ai-members";
import { AI_MEMBER_FIELDS, columnsOf, memberView, WRITE_ONLY_FIELDS } from "./ai-schema";
import { done, type Tool } from "./ai-types";
import { getGuide, getUnit, unitWrites } from "./ai-unit";
import { confirmUpload, previewUpload } from "./ai-upload";
import { member, squad, troop } from "./db/schema";
import { nameKey } from "./import-rows";
import { compareNames, matchesQuery } from "./member-rules";
import { SQUAD_LABEL } from "./squads";

const snake = (k: string) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
const none = z.object({}).strict();
const describeSchema: Tool<typeof none> = {
  name: "describe_schema",
  description:
    "Mô tả dữ liệu Đoàn sinh: các trường đọc được, trường chỉ ghi (số điện thoại phụ huynh, địa chỉ), " +
    "mã bậc và trại, giới hạn. Gọi trước khi nhập hoặc sửa.",
  schema: none,
  write: false,
  run: async () =>
    done({
      readable_member_fields: AI_MEMBER_FIELDS,
      write_only_fields: WRITE_ONLY_FIELDS,
      not_readable_columns: {
        note: "Cột chứa dữ liệu cá nhân: AI không đọc được ở bất kỳ công cụ nào (sinh từ bảng phân loại cột).",
        member: columnsOf("member", "pii").map(snake),
      },
      write_only_note:
        "Ghi được khi nhập hoặc sửa nhưng không bao giờ đọc lại được; bản xem trước chỉ nói đã có giá trị hay chưa.",
      import: {
        max_rows: IMPORT_HELP.max_rows,
        row_fields: [
          "name*",
          "birth*",
          "gender*",
          "troop*",
          "dharma",
          "squad",
          "joined",
          "vow",
          "guardian",
          "phone",
          "levels",
          "camps",
        ],
        required_note: "* bắt buộc. Ngày: dd/mm/yyyy hoặc chỉ năm. Giới tính: Nam hoặc Nữ.",
        levels: IMPORT_HELP.levels,
        camps: IMPORT_HELP.camps,
      },
      edit_fields: [
        "full_name",
        "dharma_name",
        "birth_date",
        "gender",
        "squad",
        "squad_role",
        "joined_on",
        "vow_on",
        "guardian_name",
        "guardian_phone",
        "address",
        "current_level",
      ],
      cannot_do: "Xóa, đổi chức vụ, duyệt người vào, đổi Đoàn, quản lý kết nối, xuất dữ liệu.",
    }),
};

const listTroops: Tool<typeof none> = {
  name: "list_troops",
  group: "members",
  description:
    "Danh sách Đoàn của đơn vị, mỗi Đoàn có các Đội/Chúng/Đàn và số Đoàn sinh đang sinh hoạt.",
  schema: none,
  write: false,
  run: async (ctx) => {
    const troops = await ctx.tx.select().from(troop);
    const squads = await ctx.tx.select().from(squad);
    const people = await ctx.tx
      .select({ troopId: member.troopId, status: member.status, kind: member.kind })
      .from(member);
    const collator = new Intl.Collator("vi");
    return done({
      troops: troops
        .sort((a, b) => collator.compare(a.name, b.name))
        .map((t) => ({
          name: t.name,
          branch: t.branch,
          gender: t.gender,
          active_members: people.filter(
            (p) => p.troopId === t.id && p.kind === "doan_sinh" && p.status === "active",
          ).length,
          squads: squads
            .filter((s) => s.troopId === t.id)
            .map((s) => ({ name: s.name, kind: SQUAD_LABEL[s.kind] })),
        })),
    });
  },
};

const listIn = z
  .object({
    troop: z.string().max(100).optional().describe("Tên Đoàn"),
    status: z.enum(["active", "inactive", "transferred"]).optional(),
    query: z.string().max(100).optional().describe("Tìm theo tên hoặc pháp danh, không cần dấu"),
    limit: z.number().int().min(1).max(100).default(50),
    offset: z.number().int().min(0).max(100_000).default(0),
  })
  .strict();
const listMembers: Tool<typeof listIn> = {
  name: "list_members",
  group: "members",
  description:
    "Danh sách Đoàn sinh (không có số điện thoại, địa chỉ). Lọc theo Đoàn, tình trạng, tên.",
  schema: listIn,
  write: false,
  run: async (ctx, a) => {
    const troops = await ctx.tx.select().from(troop);
    const squads = await ctx.tx.select().from(squad);
    const want = a.troop
      ? troops.filter((t) => nameKey(t.name) === nameKey(a.troop as string))
      : null;
    const all = (await ctx.tx.select().from(member).where(eq(member.kind, "doan_sinh")))
      .filter((m) => (want ? want.some((t) => t.id === m.troopId) : true))
      .filter((m) => (a.status ? m.status === a.status : true))
      .filter((m) => (a.query ? matchesQuery(a.query, m.fullName, m.dharmaName) : true))
      .sort((x, y) => compareNames(x.fullName, y.fullName));
    const items = all
      .slice(a.offset, a.offset + a.limit)
      .map((m) =>
        memberView(
          m,
          troops.find((t) => t.id === m.troopId)?.name ?? null,
          squads.find((s) => s.id === m.squadId)?.name ?? null,
        ),
      );
    return done({ total: all.length, offset: a.offset, members: items });
  },
};

export const TOOLS: Tool[] = [
  describeSchema,
  listTroops,
  listMembers,
  getMember,
  listSquads,
  previewImport,
  confirmImport,
  previewMemberEdit,
  confirmMemberEdit,
  ...memberWrites,
  ...structureWrites,
  listAssets,
  getAsset,
  ...assetWrites,
  getUnit,
  getGuide,
  ...unitWrites,
  listLeaders,
  getLeader,
  ...leaderWrites,
  listFiles,
  ...fileWrites,
  previewUpload,
  confirmUpload,
  ...attendanceTools,
  ...activityTools,
] as unknown as Tool[];

export const toolByName = (name: string) => TOOLS.find((t) => t.name === name);

type Json = Record<string, unknown>;
const variantsOf = (j: Json) =>
  Array.isArray(j.oneOf)
    ? (j.oneOf as Json[])
    : Array.isArray(j.anyOf)
      ? (j.anyOf as Json[])
      : undefined;

/**
 * The write tools take a union on `action`. AI apps want a top-level `type: "object"`, so the union is
 * flattened: every field of every action, `action` as an enum. The server still validates with the real
 * union; `unionHelp` tells the AI which fields each action needs.
 */
function flattenUnion(j: Json): Json {
  const vs = variantsOf(j);
  if (!vs) return j;
  const properties: Json = {};
  const actions: string[] = [];
  for (const v of vs) {
    const props = (v.properties ?? {}) as Record<string, Json>;
    for (const [k, def] of Object.entries(props)) {
      if (k === "action") actions.push(String(def.const));
      else if (!(k in properties)) properties[k] = def;
    }
  }
  const everyone = vs.map((v) => (v.required ?? []) as string[]);
  const common = (everyone[0] ?? []).filter((k) => everyone.every((r) => r.includes(k)));
  return {
    type: "object",
    properties: { action: { type: "string", enum: actions }, ...properties },
    required: [...new Set(["action", ...common])],
  };
}

function unionHelp(j: Json): string {
  const vs = variantsOf(j);
  if (!vs) return "";
  const lines = vs.map((v) => {
    const props = (v.properties ?? {}) as Record<string, Json>;
    const need = ((v.required ?? []) as string[]).filter(
      (k) => k !== "action" && k !== "preview_id",
    );
    const opt = Object.keys(props).filter(
      (k) => k !== "action" && k !== "preview_id" && !need.includes(k),
    );
    return `- ${String((props.action ?? {}).const)}: cần ${need.join(", ") || "(không)"}${opt.length ? `; tùy chọn ${opt.join(", ")}` : ""}`;
  });
  return `\nCác action:\n${lines.join("\n")}`;
}

/** What `tools/list` says: JSON Schema from the same zod schema that validates the call. */
export function listTools(scope: Scope) {
  return TOOLS.filter((t) => allows(scope, t.group, needsWrite(t))).map((t) => {
    const { $schema: _drop, ...raw } = z.toJSONSchema(t.schema, { io: "input" }) as Record<
      string,
      unknown
    >;
    const inputSchema = flattenUnion(raw);
    return {
      name: t.name,
      description: t.description + unionHelp(raw),
      inputSchema,
      annotations: t.write
        ? { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
        : { readOnlyHint: true },
    };
  });
}
