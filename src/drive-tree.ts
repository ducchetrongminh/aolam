import type { Roles } from "./unit";

// The folder tree of the unit's Drive (spec 013, ADR 0027). This file is the one place the layout
// lives: change a name or add a slot here and nothing else needs to know. Pure: no database, no Drive.

export type Subject = "unit" | "troop" | "member" | "leader";

export const SLOTS = [
  "hanh_chinh",
  "quyet_dinh",
  "bien_ban",
  "tai_chinh",
  "tai_lieu",
  "sao_luu",
  "doan",
  "troop",
  "doan_sinh",
  "member",
  "giay_to",
  "anh",
  "huynh_truong",
  "leader",
  "hoat_dong",
  "nam",
  "khac",
] as const;
export type Slot = (typeof SLOTS)[number];

type Node = {
  slot: Slot;
  /** Fixed Vietnamese name; null = the name of the Đoàn, Đoàn sinh or Huynh trưởng. */
  name: string | null;
  parent: Slot | null;
  subject: Subject;
  /** A list the app fills itself: users cannot add folders here. */
  container?: boolean;
  managerOnly?: boolean;
};

export const SYSTEM_TREE: readonly Node[] = [
  { slot: "hanh_chinh", name: "Hành chính", parent: null, subject: "unit" },
  { slot: "quyet_dinh", name: "Quyết định và công văn", parent: "hanh_chinh", subject: "unit" },
  { slot: "bien_ban", name: "Biên bản họp", parent: "hanh_chinh", subject: "unit" },
  { slot: "tai_chinh", name: "Tài chính", parent: "hanh_chinh", subject: "unit" },
  { slot: "tai_lieu", name: "Tài liệu chung", parent: "hanh_chinh", subject: "unit" },
  { slot: "sao_luu", name: "Sao lưu", parent: "hanh_chinh", subject: "unit", managerOnly: true },
  { slot: "doan", name: "Đoàn", parent: null, subject: "unit", container: true },
  { slot: "troop", name: null, parent: "doan", subject: "troop" },
  { slot: "doan_sinh", name: "Đoàn sinh", parent: "troop", subject: "troop", container: true },
  { slot: "member", name: null, parent: "doan_sinh", subject: "member" },
  { slot: "giay_to", name: "Giấy tờ", parent: "member", subject: "member" },
  { slot: "anh", name: "Ảnh", parent: "member", subject: "member" },
  { slot: "huynh_truong", name: "Huynh trưởng", parent: null, subject: "unit", container: true },
  { slot: "leader", name: null, parent: "huynh_truong", subject: "leader" },
  { slot: "hoat_dong", name: "Hoạt động", parent: null, subject: "unit", container: true },
  { slot: "nam", name: null, parent: "hoat_dong", subject: "unit", container: true },
  { slot: "khac", name: "Khác", parent: null, subject: "unit" },
];
const node = (slot: Slot) => SYSTEM_TREE.find((n) => n.slot === slot) as Node;

/** A folder name sent to Drive: control characters out, spaces tidied, at most 200 characters. */
export function cleanFolderName(s: string): string {
  const t = s
    // biome-ignore lint/suspicious/noControlCharactersInRegex: that is the point
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200)
    .trim();
  return t || "(không tên)";
}

/** One folder to make sure of, parent first. `troopId` / `memberId` are the subject columns of the row. */
export type PlanStep = {
  slot: Slot;
  name: string;
  subject: Subject;
  troopId: number | null;
  memberId: number | null;
  managerOnly: boolean;
};

type Named = { id: number; name: string };
export const UNIT_SLOTS = [
  "hanh_chinh",
  "quyet_dinh",
  "bien_ban",
  "tai_chinh",
  "tai_lieu",
  "sao_luu",
  "doan",
  "huynh_truong",
  "hoat_dong",
  "khac",
] as const;
export type UnitSlot = (typeof UNIT_SLOTS)[number];

export type Target =
  | { kind: "unit"; slot: UnitSlot }
  /** A Đoàn's folder; `students` = its "Đoàn sinh" list. */
  | { kind: "troop"; troop: Named; students?: boolean }
  /** A Đoàn sinh's folder; `slot` = its Giấy tờ or Ảnh. */
  | { kind: "member"; member: Named; troop: Named; slot?: "giay_to" | "anh" }
  | { kind: "leader"; leader: Named };

/** The folders from the unit's root down to the target; the caller creates what is missing. */
export function folderPlan(t: Target): PlanStep[] {
  const step = (slot: Slot, name?: string): PlanStep => {
    const n = node(slot);
    return {
      slot,
      name: cleanFolderName(name ?? n.name ?? ""),
      subject: n.subject,
      troopId: null,
      memberId: null,
      managerOnly: n.managerOnly ?? false,
    };
  };
  if (t.kind === "unit") {
    const parent = node(t.slot).parent;
    return [...(parent ? [step(parent)] : []), step(t.slot)];
  }
  if (t.kind === "troop") {
    const troop = { ...step("troop", t.troop.name), troopId: t.troop.id };
    return t.students
      ? [step("doan"), troop, { ...step("doan_sinh"), troopId: t.troop.id }]
      : [step("doan"), troop];
  }
  if (t.kind === "leader")
    return [step("huynh_truong"), { ...step("leader", t.leader.name), memberId: t.leader.id }];
  return [
    step("doan"),
    { ...step("troop", t.troop.name), troopId: t.troop.id },
    { ...step("doan_sinh"), troopId: t.troop.id },
    { ...step("member", t.member.name), memberId: t.member.id },
    ...(t.slot ? [{ ...step(t.slot), memberId: t.member.id }] : []),
  ];
}

/** What the rules need to know about a folder. `scopeTroopId`: the Đoàn it belongs to now (a Đoàn sinh's current Đoàn). */
export type FolderInfo = {
  slot: Slot | null;
  subject: Subject;
  scopeTroopId: number | null;
  managerOnly: boolean;
};

/** Sao lưu and what is in it: managers only; everything else: every Huynh trưởng. */
export const canView = (roles: Roles, f: FolderInfo) => !f.managerOnly || roles.isManager;

/** Rename or delete a file in this folder: Thường vụ; in charge of the Đoàn: that Đoàn's folders. */
export const canManageInFolder = (roles: Roles, f: FolderInfo) =>
  roles.isManager ||
  ((f.subject === "troop" || f.subject === "member") &&
    f.scopeTroopId !== null &&
    roles.troopsInCharge.includes(f.scopeTroopId));

/** Rename or delete the folder itself: only a user-made folder, by whoever manages what is in it. */
export const canChangeFolder = (roles: Roles, f: FolderInfo) =>
  f.slot === null && canManageInFolder(roles, f);

/** "Thư mục mới" here: not in Sao lưu, not in a list the app fills itself. */
export const canCreateChild = (f: FolderInfo) =>
  !f.managerOnly && !(f.slot !== null && node(f.slot).container);

/** A file name sent to Drive: control characters out, spaces tidied, at most 255 characters. */
export function cleanFileName(s: string): string {
  const t = s
    // biome-ignore lint/suspicious/noControlCharactersInRegex: that is the point
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 255)
    .trim();
  return t || "tep";
}

/** A media type the browser sent, or `application/octet-stream` when it does not look like one. */
export function safeMime(s: unknown): string {
  return typeof s === "string" && s.length <= 100 && /^[a-z0-9][\w.+-]*\/[a-z0-9][\w.+-]*$/i.test(s)
    ? s.toLowerCase()
    : "application/octet-stream";
}
