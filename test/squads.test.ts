import { describe, expect, it } from "vitest";
import { canEditMember, canManageStructure, canTransfer } from "../src/member-access";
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
  const inCharge = rolesOf(false, ["troop_leader"], ["t1"]);
  const key = rolesOf(false, ["secretary"]);
  const plain = rolesOf(false, []);
  it("structure: managers only", () => {
    expect(canManageStructure(manager)).toBe(true);
    expect(canManageStructure(inCharge)).toBe(false);
    expect(canManageStructure(plain)).toBe(false);
  });
  it("edit: a manager, or in charge of that Đoàn only", () => {
    expect(canEditMember(manager, "t2")).toBe(true);
    expect(canEditMember(inCharge, "t1")).toBe(true);
    expect(canEditMember(inCharge, "t2")).toBe(false);
    expect(canEditMember(inCharge, null)).toBe(false);
    expect(canEditMember(plain, "t1")).toBe(false);
  });
  it("transfer: key roles only, not Thủ quỹ", () => {
    expect(canTransfer(key)).toBe(true);
    expect(canTransfer(manager)).toBe(false);
    expect(canTransfer(rolesOf(true, []))).toBe(true);
  });
});
