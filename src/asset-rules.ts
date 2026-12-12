import { cleanText } from "./import-rows";
import { matchesQuery } from "./member-rules";

// Khí mãnh (spec 011): rules with no database and no Hono, unit-tested on their own.

export const ASSET_KINDS = [
  { code: "ritual", label: "Nghi lễ" },
  { code: "activity", label: "Sinh hoạt" },
  { code: "camp", label: "Trại và ngoài trời" },
  { code: "arts", label: "Văn nghệ" },
  { code: "books", label: "Kinh sách và tài liệu" },
  { code: "other", label: "Khác" },
] as const;
export type AssetKind = (typeof ASSET_KINDS)[number]["code"];
export const kindLabel = (code: string) => ASSET_KINDS.find((k) => k.code === code)?.label ?? code;

export const NAME_MAX = 100;
export const PLACE_MAX = 100;
export const NOTE_MAX = 300;
export const QTY_MAX = 1_000_000;

export type AssetValues = {
  name: string;
  troopId: number | null; // null = Cả đơn vị
  kind: AssetKind;
  quantity: number;
  location: string | null;
  note: string | null;
};
export type AssetErrors = Partial<
  Record<"name" | "troop" | "kind" | "quantity" | "location" | "note", string>
>;

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A whole number from 0 to `QTY_MAX` typed as digits only, else undefined. */
export function parseQuantity(v: unknown): number | undefined {
  const s = str(v).trim();
  if (!/^\d{1,7}$/.test(s)) return undefined;
  const n = Number(s);
  return n <= QTY_MAX ? n : undefined;
}

/** What `troop` may hold: empty (Cả đơn vị) or the id of a Đoàn of this unit. */
export function parseTroop(v: unknown, troopIds: number[]): number | null | undefined {
  const s = str(v).trim();
  if (s === "") return null;
  if (!/^\d{1,9}$/.test(s)) return undefined;
  const n = Number(s);
  return troopIds.includes(n) ? n : undefined;
}

export function parseAssetForm(
  body: Record<string, unknown>,
  troopIds: number[],
): { ok: true; values: AssetValues } | { ok: false; errors: AssetErrors } {
  const errors: AssetErrors = {};
  const name = cleanText(str(body.ten));
  if (name === "") errors.name = "Nhập tên khí mãnh.";
  else if (name.length > NAME_MAX) errors.name = `Tên không quá ${NAME_MAX} chữ.`;
  const troopId = parseTroop(body.thuoc_ve, troopIds);
  if (troopId === undefined) errors.troop = "Chọn Cả đơn vị hoặc một Đoàn của đơn vị.";
  const kind = ASSET_KINDS.find((k) => k.code === str(body.loai))?.code;
  if (!kind) errors.kind = "Chọn loại.";
  const quantity = parseQuantity(body.so_luong);
  if (quantity === undefined)
    errors.quantity = `Số lượng phải là số nguyên từ 0 đến ${QTY_MAX.toLocaleString("vi-VN")}.`;
  const location = cleanText(str(body.vi_tri));
  if (location.length > PLACE_MAX) errors.location = `Vị trí không quá ${PLACE_MAX} chữ.`;
  const note = cleanText(str(body.ghi_chu));
  if (note.length > NOTE_MAX) errors.note = `Ghi chú không quá ${NOTE_MAX} chữ.`;
  if (Object.keys(errors).length > 0 || !kind || quantity === undefined || troopId === undefined)
    return { ok: false, errors };
  return {
    ok: true,
    values: { name, troopId, kind, quantity, location: location || null, note: note || null },
  };
}

type Row = { name: string; troopId: number | null; kind: string; location: string | null };

/** One tab of the list: Cả đơn vị (`troop` null) or one Đoàn; `q` searches name and location. */
export function filterAssets<T extends Row>(
  rows: T[],
  f: { troop: number | null; q?: string },
): T[] {
  return rows.filter(
    (r) => r.troopId === f.troop && (!f.q || matchesQuery(f.q, r.name, r.location)),
  );
}

const collator = new Intl.Collator("vi");

/** Rows grouped by Loại (fixed order, empty groups left out), each group sorted by name. */
export function groupAssets<T extends Row>(rows: T[]) {
  return ASSET_KINDS.map((k) => ({
    ...k,
    rows: rows.filter((r) => r.kind === k.code).sort((a, b) => collator.compare(a.name, b.name)),
  })).filter((g) => g.rows.length > 0);
}
