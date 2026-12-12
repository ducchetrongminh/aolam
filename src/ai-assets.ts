// Group `assets` (Khí mãnh, spec 017 T8): `list_assets`, `get_asset`, and the actions create, update
// and set_quantity. Rules are the web's own: `parseAssetForm` / `parseQuantity` (asset-rules.ts),
// `canEditAsset` (member-access.ts) and the shared writes of asset-write.ts.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { done, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";
import {
  ASSET_KINDS,
  type AssetValues,
  filterAssets,
  kindLabel,
  parseAssetForm,
  parseQuantity,
  QTY_MAX,
} from "./asset-rules";
import { insertAsset, saveQuantity, updateAsset } from "./asset-write";
import { asset, troop } from "./db/schema";
import { nameKey } from "./import-rows";
import { canEditAsset } from "./member-access";

const NOT_FOUND = "Không tìm thấy khí mãnh này trong đơn vị.";
const WHOLE = "Cả đơn vị";
const KINDS = ASSET_KINDS.map((k) => k.code) as [string, ...string[]];
const assetId = z.number().int().min(1).max(2_147_483_647).describe("id từ list_assets");

type Row = typeof asset.$inferSelect;
const view = (r: Row, troops: { id: number; name: string }[]) => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  kind_label: kindLabel(r.kind),
  troop: r.troopId === null ? WHOLE : (troops.find((t) => t.id === r.troopId)?.name ?? null),
  quantity: r.quantity,
  location: r.location,
  note: r.note,
  saved_at: r.savedAt,
});

// ---- reads ----

const listIn = z
  .object({
    troop: z.string().max(100).optional().describe(`Tên Đoàn, hoặc "${WHOLE}"`),
    kind: z.enum(KINDS).optional(),
    query: z.string().max(100).optional().describe("Tìm theo tên hoặc vị trí, không cần dấu"),
    limit: z.number().int().min(1).max(100).default(50),
    offset: z.number().int().min(0).max(100_000).default(0),
  })
  .strict();
export const listAssets: Tool<typeof listIn> = {
  name: "list_assets",
  group: "assets",
  description: "Danh sách khí mãnh của đơn vị, lọc theo Đoàn (Thuộc về), loại, tên hoặc vị trí.",
  schema: listIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const troops = await ctx.tx.select({ id: troop.id, name: troop.name }).from(troop);
    let rows = await ctx.tx.select().from(asset);
    if (a.troop !== undefined) {
      const whole = nameKey(a.troop) === nameKey(WHOLE);
      const t = troops.find((x) => nameKey(x.name) === nameKey(a.troop as string));
      if (!whole && !t) return done({ total: 0, offset: a.offset, assets: [] });
      rows = filterAssets(rows, { troop: whole ? null : (t?.id ?? null), q: a.query });
    } else if (a.query)
      rows = rows.filter((r) => filterAssets([r], { troop: r.troopId, q: a.query }).length);
    if (a.kind) rows = rows.filter((r) => r.kind === a.kind);
    const collator = new Intl.Collator("vi");
    rows.sort((x, y) => collator.compare(x.name, y.name));
    return done({
      total: rows.length,
      offset: a.offset,
      assets: rows.slice(a.offset, a.offset + a.limit).map((r) => view(r, troops)),
    });
  },
};

const getIn = z.object({ asset_id: assetId }).strict();
export const getAsset: Tool<typeof getIn> = {
  name: "get_asset",
  group: "assets",
  description: "Chi tiết một khí mãnh.",
  schema: getIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const r = (await ctx.tx.select().from(asset).where(eq(asset.id, a.asset_id)))[0];
    if (!r) return refuse(NOT_FOUND);
    return done(view(r, await ctx.tx.select({ id: troop.id, name: troop.name }).from(troop)));
  },
};

// ---- writes ----

type Troops = { id: number; name: string }[];
const body = (v: {
  name: string;
  troopId: number | null;
  kind: string;
  quantity: number;
  location: string | null;
  note: string | null;
}) => ({
  ten: v.name,
  thuoc_ve: v.troopId === null ? "" : String(v.troopId),
  loai: v.kind,
  so_luong: String(v.quantity),
  vi_tri: v.location ?? "",
  ghi_chu: v.note ?? "",
});

/** Thuộc về by name: "" or "Cả đơn vị" = the whole unit; else one Đoàn. `undefined` = unknown. */
function troopOf(troops: Troops, name: string): number | null | undefined {
  if (name.trim() === "" || nameKey(name) === nameKey(WHOLE)) return null;
  return troops.find((t) => nameKey(t.name) === nameKey(name))?.id;
}
const label = (troops: Troops, id: number | null) =>
  id === null ? WHOLE : (troops.find((t) => t.id === id)?.name ?? "(đã xóa)");

const FIELD = {
  name: "name",
  troop: "troop",
  kind: "kind",
  quantity: "quantity",
  location: "location",
  note: "note",
};
const errorList = (e: Record<string, string | undefined>) =>
  Object.entries(e).map(([k, message]) => ({
    field: FIELD[k as keyof typeof FIELD] ?? k,
    message: message as string,
  }));

const shape = {
  name: z.string().max(300),
  troop: z
    .string()
    .max(100)
    .optional()
    .describe(`Thuộc về: tên Đoàn, hoặc "${WHOLE}" (bỏ trống = ${WHOLE})`),
  kind: z.enum(KINDS).describe(ASSET_KINDS.map((k) => `${k.code} = ${k.label}`).join("; ")),
  quantity: z.number().int().min(0).max(QTY_MAX),
  location: z.string().max(300).optional(),
  note: z.string().max(600).optional(),
};

async function loadAsset(ctx: ToolCtx, id: number) {
  return (await ctx.tx.select().from(asset).where(eq(asset.id, id)).for("update"))[0];
}

const createAsset: Action<{
  name: string;
  troop?: string;
  kind: string;
  quantity: number;
  location?: string;
  note?: string;
}> = {
  action: "create_asset",
  description: "Thêm một khí mãnh (Thường vụ: cả đơn vị hoặc bất kỳ Đoàn; Đoàn trưởng: Đoàn mình)",
  shape,
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const troops = await ctx.tx.select({ id: troop.id, name: troop.name }).from(troop);
    const tid = troopOf(troops, a.troop ?? "");
    if (tid === undefined)
      return {
        kind: "errors",
        errors: [{ field: "troop", message: "Chọn Cả đơn vị hoặc một Đoàn của đơn vị." }],
      };
    const parsed = parseAssetForm(
      body({
        name: a.name,
        troopId: tid,
        kind: a.kind,
        quantity: a.quantity,
        location: a.location ?? null,
        note: a.note ?? null,
      }),
      troops.map((t) => t.id),
    );
    if (!parsed.ok) return { kind: "errors", errors: errorList(parsed.errors) };
    const v = parsed.values;
    if (!canEditAsset(ctx.roles, v.troopId))
      return refuse(
        "Bạn không có quyền thêm khí mãnh cho Thuộc về này. Hãy nhờ Thường vụ hoặc Huynh trưởng phụ trách Đoàn đó.",
      );
    return {
      kind: "ready",
      changes: [
        {
          field: "asset",
          old: "(chưa có)",
          new: `${v.name} · ${kindLabel(v.kind)} · ${v.quantity} · ${label(troops, v.troopId)}`,
        },
      ],
      fingerprint: await sha({ v }),
      apply: async () => {
        const id = await insertAsset(ctx.tx, ctx.unitId, ctx.leader.id, v);
        return { affected: 1, touched: [{ entity: "asset", id }] };
      },
    };
  },
};

const updateShape = {
  asset_id: assetId,
  name: shape.name.optional(),
  troop: shape.troop,
  kind: shape.kind.optional(),
  quantity: shape.quantity.optional(),
  location: z.string().max(300).optional().describe("Rỗng để xóa"),
  note: z.string().max(600).optional().describe("Rỗng để xóa"),
};
const updateAssetAction: Action<{
  asset_id: number;
  name?: string;
  troop?: string;
  kind?: string;
  quantity?: number;
  location?: string;
  note?: string;
}> = {
  action: "update_asset",
  description: "Sửa khí mãnh: chỉ gửi các trường cần đổi",
  shape: updateShape,
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const r = await loadAsset(ctx, a.asset_id);
    if (!r || !canEditAsset(ctx.roles, r.troopId)) return refuse(NOT_FOUND);
    const troops = await ctx.tx.select({ id: troop.id, name: troop.name }).from(troop);
    let tid: number | null | undefined = r.troopId;
    if (a.troop !== undefined) tid = troopOf(troops, a.troop);
    if (tid === undefined)
      return {
        kind: "errors",
        errors: [{ field: "troop", message: "Chọn Cả đơn vị hoặc một Đoàn của đơn vị." }],
      };
    const parsed = parseAssetForm(
      body({
        name: a.name ?? r.name,
        troopId: tid,
        kind: a.kind ?? r.kind,
        quantity: a.quantity ?? r.quantity,
        location: a.location !== undefined ? a.location : r.location,
        note: a.note !== undefined ? a.note : r.note,
      }),
      troops.map((t) => t.id),
    );
    if (!parsed.ok) return { kind: "errors", errors: errorList(parsed.errors) };
    const v: AssetValues = parsed.values;
    // Moving into a Thuộc về the grantor may not write is refused, as on the web.
    if (!canEditAsset(ctx.roles, v.troopId))
      return refuse("Bạn không có quyền chuyển khí mãnh sang Thuộc về này.");
    const changes: { field: string; old: string; new: string }[] = [];
    const diff = (f: string, o: string, n: string) =>
      o !== n && changes.push({ field: f, old: o || "(trống)", new: n || "(trống)" });
    diff("name", r.name, v.name);
    diff("troop", label(troops, r.troopId), label(troops, v.troopId));
    diff("kind", kindLabel(r.kind), kindLabel(v.kind));
    diff("quantity", String(r.quantity), String(v.quantity));
    diff("location", r.location ?? "", v.location ?? "");
    diff("note", r.note ?? "", v.note ?? "");
    if (changes.length === 0) return { kind: "none" };
    return {
      kind: "ready",
      changes,
      fingerprint: await sha({ r, v }),
      apply: async () => {
        await updateAsset(ctx.tx, r.id, ctx.leader.id, v);
        return { affected: 1, touched: [{ entity: "asset", id: r.id }] };
      },
    };
  },
};

const setQuantity: Action<{ asset_id: number; quantity?: number; step?: 1 | -1 }> = {
  action: "set_quantity",
  description: "Đổi số lượng: quantity (số mới) hoặc step (+1 / -1, không xuống dưới 0)",
  shape: {
    asset_id: assetId,
    quantity: z.number().int().min(0).max(QTY_MAX).optional(),
    step: z.union([z.literal(1), z.literal(-1)]).optional(),
  },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const r = await loadAsset(ctx, a.asset_id);
    if (!r || !canEditAsset(ctx.roles, r.troopId)) return refuse(NOT_FOUND);
    if ((a.quantity === undefined) === (a.step === undefined))
      return {
        kind: "errors",
        errors: [{ field: "quantity", message: "Gửi quantity hoặc step, không gửi cả hai." }],
      };
    const next =
      a.step !== undefined ? Math.max(0, r.quantity + a.step) : parseQuantity(String(a.quantity));
    if (next === undefined || next > QTY_MAX)
      return {
        kind: "errors",
        errors: [
          {
            field: "quantity",
            message: `Số lượng phải là số nguyên từ 0 đến ${QTY_MAX.toLocaleString("vi-VN")}.`,
          },
        ],
      };
    if (next === r.quantity) return { kind: "none" };
    return {
      kind: "ready",
      changes: [{ field: "quantity", old: String(r.quantity), new: String(next) }],
      fingerprint: await sha({ r, next }),
      apply: async () => {
        await saveQuantity(ctx.tx, r.id, ctx.leader.id, next);
        return { affected: 1, touched: [{ entity: "asset", id: r.id }] };
      },
    };
  },
};

export const assetWrites = defineWrites("assets", "Khí mãnh", [
  createAsset,
  updateAssetAction,
  setQuantity,
]);
