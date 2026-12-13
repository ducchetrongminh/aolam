// Groups of AI work and what a connection may do in each (spec 017 T1, ADR 0033). One table: the
// consent page, the guard and the connection list all read it. A tool names its group; a read tool
// needs `read` or `write`, a write tool needs `write`. Tools with no group are reference tools.

export const AI_GROUPS = [
  {
    key: "members",
    label: "Đoàn sinh",
    text: "Xem danh sách; nhập, sửa, chuyển Đoàn, đổi tình trạng, bậc học",
  },
  { key: "structure", label: "Đội / Chúng / Đàn", text: "Xem; tạo, đổi tên, xếp Đoàn sinh vào" },
  { key: "leaders", label: "Huynh trưởng", text: "Xem; sửa hồ sơ, nghỉ phép, quay lại" },
  { key: "attendance", label: "Sĩ số và điểm danh", text: "Xem tuần; ghi sĩ số, điểm danh" },
  { key: "activities", label: "Hoạt động", text: "Xem; tạo, sửa, điểm danh hoạt động" },
  { key: "assets", label: "Khí mãnh", text: "Xem; thêm, sửa, đổi số lượng" },
  {
    key: "unit_info",
    label: "Thông tin đơn vị",
    text: "Xem; sửa (chỉ Thường vụ mới dùng được)",
  },
  { key: "files", label: "Tệp Drive", text: "Xem cây thư mục; tạo, đổi tên, tải lên tệp nhỏ" },
] as const;

export type Group = (typeof AI_GROUPS)[number]["key"];
export type Level = "read" | "write";
export type Scope = Partial<Record<Group, Level>>;

export const GROUP_KEYS = AI_GROUPS.map((g) => g.key) as Group[];
export const groupLabel = (k: string) => AI_GROUPS.find((g) => g.key === k)?.label ?? k;
export const LEVEL_LABEL: Record<Level, string> = { read: "chỉ đọc", write: "đọc và ghi" };

/** Reads the stored JSON defensively: unknown keys or values are dropped. */
export function parseScope(v: unknown): Scope {
  const out: Scope = {};
  if (typeof v !== "object" || v === null || Array.isArray(v)) return out;
  for (const g of GROUP_KEYS) {
    const x = (v as Record<string, unknown>)[g];
    if (x === "read" || x === "write") out[g] = x;
  }
  return out;
}

/** Can a connection with this scope call a tool of `group` that reads or writes? */
export function allows(scope: Scope, group: Group | undefined, write: boolean): boolean {
  if (!group) return true;
  const level = scope[group];
  return write ? level === "write" : level === "read" || level === "write";
}

/** The consent form: field `g_<group>` = off | read | write. Unknown values count as off. */
export function scopeFromForm(form: Record<string, unknown>): Scope {
  const out: Scope = {};
  for (const g of GROUP_KEYS) {
    const v = form[`g_${g}`];
    if (v === "read" || v === "write") out[g] = v;
  }
  return out;
}
