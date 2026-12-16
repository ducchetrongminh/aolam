import { describe, expect, it } from "vitest";
import { ASSET_KINDS, filterAssets, groupAssets, parseAssetForm } from "../src/asset-rules";
import { canEditAsset } from "../src/member-access";
import type { Roles } from "../src/unit";

const ok = { ten: "Trống lớn", thuoc_ve: "", loai: "ritual", so_luong: "1" };

describe("parseAssetForm", () => {
  it("accepts a minimal asset for Cả đơn vị", () => {
    expect(parseAssetForm(ok, [1, 2])).toEqual({
      ok: true,
      values: {
        name: "Trống lớn",
        troopId: null,
        kind: "ritual",
        quantity: 1,
        location: null,
        note: null,
      },
    });
  });
  it("tidies spaces and keeps location and note", () => {
    const r = parseAssetForm(
      { ...ok, ten: "  Lều   4 người ", vi_tri: " Kho ", ghi_chu: " hỏng 1 ", thuoc_ve: "2" },
      [1, 2],
    );
    expect(r).toMatchObject({
      ok: true,
      values: { name: "Lều 4 người", troopId: 2, location: "Kho", note: "hỏng 1" },
    });
  });
  it("names every wrong field at once", () => {
    const r = parseAssetForm({ ten: " ", thuoc_ve: "9", loai: "x", so_luong: "2,5" }, [1]);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["kind", "name", "quantity", "troop"]);
  });
  it.each(["", "-1", "1.5", "abc", "1000001", "99999999"])("refuses quantity %j", (q) => {
    expect(parseAssetForm({ ...ok, so_luong: q }, []).ok).toBe(false);
  });
  it.each(["0", "30", "1000000"])("accepts quantity %j", (q) => {
    expect(parseAssetForm({ ...ok, so_luong: q }, []).ok).toBe(true);
  });
  it("refuses a Đoàn of another unit and junk ids", () => {
    expect(parseAssetForm({ ...ok, thuoc_ve: "5" }, [1]).ok).toBe(false);
    expect(parseAssetForm({ ...ok, thuoc_ve: "1; drop" }, [1]).ok).toBe(false);
  });
  it("caps lengths", () => {
    expect(parseAssetForm({ ...ok, ten: "a".repeat(101) }, []).ok).toBe(false);
    expect(parseAssetForm({ ...ok, ghi_chu: "a".repeat(301) }, []).ok).toBe(false);
  });
  it("has six kinds", () => expect(ASSET_KINDS).toHaveLength(6));
});

const rows = [
  { name: "Trống lớn", troopId: null, kind: "ritual", location: "Kho sau chùa" },
  { name: "Chuông", troopId: null, kind: "ritual", location: null },
  { name: "Loa kéo", troopId: null, kind: "activity", location: "Tủ" },
  { name: "Lều", troopId: 2, kind: "camp", location: "Nhà Đoàn" },
];

describe("filterAssets", () => {
  it("keeps only the chosen Thuộc về", () => {
    expect(filterAssets(rows, { troop: null }).map((r) => r.name)).toEqual([
      "Trống lớn",
      "Chuông",
      "Loa kéo",
    ]);
    expect(filterAssets(rows, { troop: 2 }).map((r) => r.name)).toEqual(["Lều"]);
  });
  it("searches without case or accents, in name and location", () => {
    expect(filterAssets(rows, { troop: null, q: "TRONG" }).map((r) => r.name)).toEqual([
      "Trống lớn",
    ]);
    expect(filterAssets(rows, { troop: null, q: "kho sau" }).map((r) => r.name)).toEqual([
      "Trống lớn",
    ]);
    expect(filterAssets(rows, { troop: null, q: "zzz" })).toEqual([]);
  });
});

describe("groupAssets", () => {
  it("groups by Loại in fixed order and sorts by name", () => {
    const g = groupAssets(filterAssets(rows, { troop: null }));
    expect(g.map((x) => x.label)).toEqual(["Nghi lễ", "Sinh hoạt"]);
    expect(g[0]?.rows.map((r) => r.name)).toEqual(["Chuông", "Trống lớn"]);
  });
});

describe("canEditAsset", () => {
  const r = (o: Partial<Roles>): Roles => ({
    isManager: false,
    canGrantKeyRoles: false,
    isSecretary: false,
    isTreasurer: false,
    isLeadership: false,
    isThuongVu: false,
    troopsInCharge: [],
    ...o,
  });
  it("Thủ quỹ edits unit assets only; Thư ký / Leadership are read-only", () => {
    expect(canEditAsset(r({ isTreasurer: true }), null)).toBe(true);
    expect(canEditAsset(r({ isTreasurer: true }), 3)).toBe(false);
    expect(canEditAsset(r({ isSecretary: true, isManager: true }), null)).toBe(false);
    expect(canEditAsset(r({ isLeadership: true }), null)).toBe(false);
  });
  it("in charge edits only own Đoàn", () => {
    const x = r({ troopsInCharge: [2] });
    expect(canEditAsset(x, 2)).toBe(true);
    expect(canEditAsset(x, 3)).toBe(false);
    expect(canEditAsset(x, null)).toBe(false);
  });
  it("others edit nothing", () => expect(canEditAsset(r({}), 2)).toBe(false));
});
