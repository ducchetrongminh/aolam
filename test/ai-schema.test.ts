import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  AI_CLASSIFICATION,
  AI_MEMBER_FIELDS,
  classOf,
  columnsOf,
  project,
  unclassified,
  WRITE_ONLY_FIELDS,
} from "../src/ai-schema";

// P6 (classification part): every column of every AI-visible table is classified.
describe("field classification (ADR 0034)", () => {
  it("every column of every AI-visible table is read, pii or never", () => {
    expect(unclassified()).toEqual([]);
  });
  it("the map has no column the schema lacks (a rename must update it)", () => {
    for (const [name, e] of Object.entries(AI_CLASSIFICATION)) {
      const real = new Set(Object.keys(getTableColumns(e.table)));
      for (const k of Object.keys(e.cols)) expect(real.has(k), `${name}.${k}`).toBe(true);
    }
  });
  it("the PII columns of member are exactly the personal ones", () => {
    expect(columnsOf("member", "pii").sort()).toEqual(
      ["address", "birthPlace", "fatherName", "guardianName", "guardianPhone", "motherName"].sort(),
    );
  });
  it("ids of other tables and secrets are never", () => {
    expect(classOf("member", "unitId")).toBe("never");
    expect(classOf("unit", "joinToken")).toBe("never");
    expect(classOf("unit", "termsAcceptedByEmail")).toBe("never");
    expect(classOf("driveFile", "driveId")).toBe("never");
  });
  it("level and camp columns are read", () => {
    expect(classOf("member", "lv_so_thien_on")).toBe("read");
    expect(classOf("member", "camp_tuyet_son_decision_no")).toBe("read");
    expect(classOf("member", "leader_lv_kien_decision_no")).toBe("read");
    expect(classOf("member", "lv_nope")).toBeUndefined();
  });
  it("project keeps read columns only", () => {
    const out = project("member", {
      fullName: "A",
      guardianPhone: "0912",
      unitId: 1,
      address: "x",
    });
    expect(out).toEqual({ fullName: "A" });
  });
  it("no read field of a Đoàn sinh is a write-only one", () => {
    for (const f of WRITE_ONLY_FIELDS)
      expect(AI_MEMBER_FIELDS as readonly string[]).not.toContain(f);
  });
});
