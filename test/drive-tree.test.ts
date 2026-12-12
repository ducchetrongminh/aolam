import { describe, expect, it } from "vitest";
import {
  canChangeFolder,
  canCreateChild,
  canManageInFolder,
  canView,
  cleanFolderName,
  type FolderInfo,
  folderPlan,
  SYSTEM_TREE,
} from "../src/drive-tree";
import type { Roles } from "../src/unit";

const roles = (o: Partial<Roles> = {}): Roles =>
  ({ isManager: false, troopsInCharge: [], ...o }) as Roles;
const manager = roles({ isManager: true });
const inCharge2 = roles({ troopsInCharge: [2] });
const plain = roles();

const folder = (o: Partial<FolderInfo> = {}): FolderInfo => ({
  slot: null,
  subject: "unit",
  scopeTroopId: null,
  managerOnly: false,
  ...o,
});

describe("cleanFolderName", () => {
  it("removes control characters, tidies spaces, caps at 200", () => {
    expect(cleanFolderName("  Trại\u0000  Xuân\n2026 ")).toBe("Trại Xuân 2026");
    expect(cleanFolderName("a".repeat(300))).toHaveLength(200);
  });
  it("never returns an empty name", () => {
    expect(cleanFolderName("  \u0007 ")).toBe("(không tên)");
  });
});

describe("folderPlan: where a file goes (AC 8)", () => {
  it.each([
    ["quyet_dinh", ["Hành chính", "Quyết định và công văn"]],
    ["bien_ban", ["Hành chính", "Biên bản họp"]],
    ["tai_chinh", ["Hành chính", "Tài chính"]],
    ["tai_lieu", ["Hành chính", "Tài liệu chung"]],
    ["sao_luu", ["Hành chính", "Sao lưu"]],
    ["khac", ["Khác"]],
  ] as const)("unit folder %s", (slot, names) => {
    expect(folderPlan({ kind: "unit", slot }).map((s) => s.name)).toEqual(names);
  });

  it("a Đoàn: Đoàn / <Đoàn>", () => {
    const p = folderPlan({ kind: "troop", troop: { id: 2, name: "Oanh Vũ" } });
    expect(p.map((s) => s.name)).toEqual(["Đoàn", "Oanh Vũ"]);
    expect(p.map((s) => s.slot)).toEqual(["doan", "troop"]);
    expect(p[1]).toMatchObject({ subject: "troop", troopId: 2, memberId: null });
  });

  it("a Đoàn sinh's papers: Đoàn / <Đoàn> / Đoàn sinh / <Họ tên> / Giấy tờ", () => {
    const p = folderPlan({
      kind: "member",
      member: { id: 9, name: "Nguyễn Thị Hạnh" },
      troop: { id: 2, name: "Oanh Vũ" },
      slot: "giay_to",
    });
    expect(p.map((s) => s.name)).toEqual([
      "Đoàn",
      "Oanh Vũ",
      "Đoàn sinh",
      "Nguyễn Thị Hạnh",
      "Giấy tờ",
    ]);
    expect(p.map((s) => s.slot)).toEqual(["doan", "troop", "doan_sinh", "member", "giay_to"]);
    expect(p[2]).toMatchObject({ subject: "troop", troopId: 2 });
    expect(p[3]).toMatchObject({ subject: "member", memberId: 9, troopId: null });
    expect(p[4]).toMatchObject({ subject: "member", memberId: 9, troopId: null });
  });

  it("a Đoàn sinh's photos", () => {
    const p = folderPlan({
      kind: "member",
      member: { id: 9, name: "A" },
      troop: { id: 2, name: "T" },
      slot: "anh",
    });
    expect(p.at(-1)).toMatchObject({ slot: "anh", name: "Ảnh" });
  });

  it("a Huynh trưởng: Huynh trưởng / <Họ tên>", () => {
    const p = folderPlan({ kind: "leader", leader: { id: 5, name: "Lê Văn An" } });
    expect(p.map((s) => s.name)).toEqual(["Huynh trưởng", "Lê Văn An"]);
    expect(p[1]).toMatchObject({ subject: "leader", memberId: 5, troopId: null });
  });

  it.each([
    ["hanh_chinh", ["Hành chính"]],
    ["doan", ["Đoàn"]],
    ["huynh_truong", ["Huynh trưởng"]],
    ["hoat_dong", ["Hoạt động"]],
  ] as const)("the folder %s itself", (slot, names) => {
    expect(folderPlan({ kind: "unit", slot }).map((s) => s.name)).toEqual(names);
  });

  it("the Đoàn sinh list of a Đoàn, and a Đoàn sinh's own folder", () => {
    const troop = { id: 2, name: "Oanh Vũ" };
    expect(folderPlan({ kind: "troop", troop, students: true }).map((s) => s.name)).toEqual([
      "Đoàn",
      "Oanh Vũ",
      "Đoàn sinh",
    ]);
    const p = folderPlan({ kind: "member", member: { id: 9, name: "Hạnh" }, troop });
    expect(p.map((s) => s.slot)).toEqual(["doan", "troop", "doan_sinh", "member"]);
  });

  it("names go through cleanFolderName", () => {
    const p = folderPlan({ kind: "troop", troop: { id: 2, name: " Oanh\u0000 Vũ " } });
    expect(p[1]?.name).toBe("Oanh Vũ");
  });

  it("only Sao lưu is manager-only", () => {
    expect(folderPlan({ kind: "unit", slot: "sao_luu" }).at(-1)?.managerOnly).toBe(true);
    expect(folderPlan({ kind: "unit", slot: "bien_ban" }).at(-1)?.managerOnly).toBe(false);
  });

  it("every slot code in the tree is unique", () => {
    const slots = SYSTEM_TREE.map((n) => n.slot);
    expect(new Set(slots).size).toBe(slots.length);
  });
});

describe("canView (Sao lưu: managers only)", () => {
  it("everyone sees an ordinary folder", () => {
    expect(canView(plain, folder())).toBe(true);
  });
  it("only managers see a manager-only folder", () => {
    expect(canView(plain, folder({ managerOnly: true }))).toBe(false);
    expect(canView(inCharge2, folder({ managerOnly: true }))).toBe(false);
    expect(canView(manager, folder({ managerOnly: true }))).toBe(true);
  });
});

describe("canManageInFolder: rename or delete a file in it (AC 20)", () => {
  it("managers: any folder", () => {
    expect(canManageInFolder(manager, folder())).toBe(true);
  });
  it("in charge of a Đoàn: that Đoàn's folders and its Đoàn sinh folders", () => {
    expect(canManageInFolder(inCharge2, folder({ subject: "troop", scopeTroopId: 2 }))).toBe(true);
    expect(canManageInFolder(inCharge2, folder({ subject: "member", scopeTroopId: 2 }))).toBe(true);
  });
  it("in charge of another Đoàn: refused", () => {
    expect(canManageInFolder(inCharge2, folder({ subject: "troop", scopeTroopId: 3 }))).toBe(false);
    expect(canManageInFolder(inCharge2, folder({ subject: "member", scopeTroopId: 3 }))).toBe(
      false,
    );
  });
  it("unit and Huynh trưởng folders: managers only", () => {
    expect(canManageInFolder(inCharge2, folder({ subject: "unit" }))).toBe(false);
    expect(canManageInFolder(inCharge2, folder({ subject: "leader" }))).toBe(false);
  });
  it("a Đoàn sinh with no Đoàn: managers only", () => {
    expect(canManageInFolder(inCharge2, folder({ subject: "member", scopeTroopId: null }))).toBe(
      false,
    );
  });
  it("an ordinary leader, even the uploader: no", () => {
    expect(canManageInFolder(plain, folder({ subject: "troop", scopeTroopId: 2 }))).toBe(false);
  });
});

describe("canChangeFolder: rename or delete the folder itself (AC 11)", () => {
  it("a system folder: nobody, not even a manager", () => {
    expect(canChangeFolder(manager, folder({ slot: "bien_ban" }))).toBe(false);
    expect(canChangeFolder(manager, folder({ slot: "member", subject: "member" }))).toBe(false);
  });
  it("a user-made folder follows canManageInFolder", () => {
    expect(canChangeFolder(manager, folder())).toBe(true);
    expect(canChangeFolder(inCharge2, folder({ subject: "troop", scopeTroopId: 2 }))).toBe(true);
    expect(canChangeFolder(plain, folder({ subject: "troop", scopeTroopId: 2 }))).toBe(false);
  });
});

describe("canCreateChild", () => {
  it("any user folder and the folders for documents are open", () => {
    expect(canCreateChild(folder())).toBe(true);
    expect(canCreateChild(folder({ slot: "bien_ban" }))).toBe(true);
    expect(canCreateChild(folder({ slot: "giay_to", subject: "member" }))).toBe(true);
    expect(canCreateChild(folder({ slot: "khac" }))).toBe(true);
    expect(canCreateChild(folder({ slot: "troop", subject: "troop" }))).toBe(true);
  });
  it("Sao lưu takes no user folders", () => {
    expect(canCreateChild(folder({ slot: "sao_luu", managerOnly: true }))).toBe(false);
    expect(canCreateChild(folder({ managerOnly: true }))).toBe(false);
  });
  it("lists the app fills itself take none", () => {
    for (const slot of ["doan", "doan_sinh", "huynh_truong", "hoat_dong", "nam"] as const)
      expect(canCreateChild(folder({ slot }))).toBe(false);
  });
});
