import { describe, expect, it } from "vitest";
import {
  canAddMember,
  canDeleteMember,
  canEditMember,
  canManageStructure,
  canTransfer,
} from "../src/member-access";
import { addLabel, genderChoices, kindAfterGender, squadKindsFor, squadNoun } from "../src/squads";
import { rolesOf } from "../src/unit";

describe("squad kinds (Q3)", () => {
  it("Đàn in Đồng, Đội for Nam, Chúng for Nữ, a choice in Chung", () => {
    expect(squadKindsFor("dong", "nam")).toEqual(["dan"]);
    expect(squadKindsFor("dong", "chung")).toEqual(["dan"]);
    expect(squadKindsFor("thieu", "nam")).toEqual(["doi"]);
    expect(squadKindsFor("thanh", "nu")).toEqual(["chung"]);
    expect(squadKindsFor("thieu", "chung")).toEqual(["doi", "chung"]);
  });
  it("kind follows the Đoàn's gender; Chung keeps it; Đàn never changes (Q2)", () => {
    expect(kindAfterGender("chung", "nam")).toBe("doi");
    expect(kindAfterGender("doi", "nu")).toBe("chung");
    expect(kindAfterGender("doi", "chung")).toBe("doi");
    expect(kindAfterGender("chung", "chung")).toBe("chung");
    expect(kindAfterGender("dan", "nu")).toBe("dan");
  });
  it("button label names the kinds", () => {
    expect(addLabel("dong", "nu")).toBe("Thêm Đàn");
    expect(addLabel("thieu", "chung")).toBe("Thêm Đội hoặc Chúng");
    expect(squadNoun("dong", "chung")).toBe("Đàn");
    expect(squadNoun("thanh", "nu")).toBe("Chúng");
    expect(squadNoun("thieu", "chung")).toBe("Đội/Chúng");
  });
});

describe("genderChoices", () => {
  it("Nam and Nữ change only via Chung", () => {
    expect(genderChoices("nam")).toEqual(["nam", "chung"]);
    expect(genderChoices("nu")).toEqual(["nu", "chung"]);
    expect(genderChoices("chung")).toEqual(["chung", "nam", "nu"]);
  });
});

describe("member-access (A3, A4)", () => {
  const manager = rolesOf(false, ["treasurer"]);
  const inCharge = rolesOf(false, ["troop_leader"], [1]);
  const key = rolesOf(false, ["secretary"]);
  const plain = rolesOf(false, []);
  it("structure: managers only", () => {
    expect(canManageStructure(manager)).toBe(true);
    expect(canManageStructure(inCharge)).toBe(false);
    expect(canManageStructure(plain)).toBe(false);
  });
  it("add & delete: a manager, or in charge of that Đoàn only (amendment 17/12/2026)", () => {
    expect(canAddMember(manager)).toBe(true);
    expect(canAddMember(inCharge)).toBe(true);
    expect(canAddMember(plain)).toBe(false);
    expect(canDeleteMember(manager, 2)).toBe(true);
    expect(canDeleteMember(inCharge, 1)).toBe(true);
    expect(canDeleteMember(inCharge, 2)).toBe(false);
    expect(canDeleteMember(inCharge, null)).toBe(false);
    expect(canDeleteMember(plain, 1)).toBe(false);
  });
  it("edit: a manager, or in charge of that Đoàn only", () => {
    expect(canEditMember(manager, 2)).toBe(true);
    expect(canEditMember(inCharge, 1)).toBe(true);
    expect(canEditMember(inCharge, 2)).toBe(false);
    expect(canEditMember(inCharge, null)).toBe(false);
    expect(canEditMember(plain, 1)).toBe(false);
  });
  it("transfer: key roles only, not Thủ quỹ", () => {
    expect(canTransfer(key)).toBe(true);
    expect(canTransfer(manager)).toBe(false);
    expect(canTransfer(rolesOf(true, []))).toBe(true);
  });
});
