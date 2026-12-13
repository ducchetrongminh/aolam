// `preview_import` and `confirm_import` (spec 016 T5, ADR 0032). JSON rows become the same cells a
// file would have, then go through the same `parseRows` / `classify` / `fingerprint` and the same
// `commitImport` as the web import (spec 003). Phone is accepted and validated, never returned.
import { sql } from "drizzle-orm";
import { z } from "zod";
import { savePreview, sha, takePreview } from "./ai-preview";
import { done, REVIEW_AGAIN, refuse, type Tool, type ToolCtx } from "./ai-types";
import { commitImport, unitData } from "./import";
import {
  classify,
  fingerprint,
  IMPORT_COLUMNS,
  type Preview,
  type PreviewRow,
  parseRows,
  type UnitData,
} from "./import-rows";
import { CAMPS, LEVEL_CODES, LEVELS, levelLabel } from "./levels";
import { todayVN } from "./member-rules";
import type { Cell, Row } from "./xlsx";

const MAX_ROWS = 100;
const cell = z.union([z.string().max(1000), z.number().finite()]);
const dateMap = <T extends readonly [string, ...string[]]>(codes: T) =>
  z.partialRecord(z.enum(codes), cell);

const importRow = z
  .object({
    name: cell.optional().describe("Họ và tên (bắt buộc)"),
    dharma: cell.optional().describe("Pháp danh"),
    birth: cell.optional().describe("Ngày sinh dd/mm/yyyy hoặc chỉ năm (bắt buộc)"),
    gender: cell.optional().describe('"Nam" hoặc "Nữ" (bắt buộc)'),
    troop: cell.optional().describe("Tên một Đoàn đã có của đơn vị (bắt buộc), xem list_troops"),
    squad: cell.optional().describe("Tên Đội/Chúng/Đàn trong Đoàn; chưa có thì được tạo"),
    joined: cell.optional().describe("Ngày gia nhập"),
    vow: cell.optional().describe("Ngày phát nguyện"),
    guardian: cell.optional().describe("Họ tên phụ huynh"),
    phone: cell.optional().describe("Số điện thoại phụ huynh (chỉ ghi, không đọc lại được)"),
    levels: dateMap(LEVEL_CODES).optional().describe("Ngày lên bậc, theo mã bậc (describe_schema)"),
    camps: dateMap(CAMPS.map((k) => k.code) as [string, ...string[]])
      .optional()
      .describe("Ngày trúng cách trại, theo mã trại"),
  })
  .strict();
type ImportRow = z.infer<typeof importRow>;

const rowsSchema = z.array(importRow).min(1).max(MAX_ROWS);

const asCell = (v: string | number | undefined): Cell | undefined =>
  v === undefined || v === ""
    ? undefined
    : typeof v === "number"
      ? { t: "number", v }
      : { t: "text", v };

/** The AI's rows as the cells of the template: header row first, row numbers start at 1 for the first row. */
export function toTemplateRows(rows: ImportRow[]): Row[] {
  const header: Row = {
    n: 0,
    cells: IMPORT_COLUMNS.map((c) => ({ t: "text", v: c.header }) as Cell),
  };
  const pick = (r: ImportRow, key: string) => {
    if (key.startsWith("lv:")) return r.levels?.[key.slice(3) as keyof typeof r.levels];
    if (key.startsWith("camp:")) return r.camps?.[key.slice(5) as keyof typeof r.camps];
    return (r as unknown as Record<string, string | number | undefined>)[key];
  };
  return [
    header,
    ...rows.map((r, i) => ({ n: i + 1, cells: IMPORT_COLUMNS.map((c) => asCell(pick(r, c.key))) })),
  ];
}

async function classifyRows(ctx: ToolCtx, rows: ImportRow[]) {
  const today = todayVN();
  const { rows: parsed } = parseRows(toTemplateRows(rows), today);
  const unit = await unitData(ctx.tx);
  const preview = classify(parsed, unit, today);
  return { unit, preview, fp: await fingerprint(preview) };
}

function describeRow(r: PreviewRow, unit: UnitData, preview: Preview) {
  const troop = unit.troops.find((t) => t.id === r.troopId)?.name ?? null;
  let squad: string | null = null;
  if (r.place && "squadId" in r.place) {
    const id = r.place.squadId;
    squad = unit.squads.find((s) => s.id === id)?.name ?? null;
  } else if (r.place) {
    const key = r.place.newSquad;
    const made = preview.newSquads.find((s) => s.key === key);
    squad = made ? `${made.name} (tạo mới)` : null;
  }
  return {
    row: r.n,
    name: r.name ?? null,
    status: r.status === "add" ? "sẽ thêm" : r.status === "existing" ? "đã có, bỏ qua" : "lỗi",
    troop,
    squad: r.status === "add" ? squad : null,
    current_level: r.currentLevel ? levelLabel(r.currentLevel) : null,
    errors: r.errors,
    warnings: r.warnings,
  };
}

const previewIn = z.object({ rows: rowsSchema });
export const previewImport: Tool<typeof previewIn> = {
  name: "preview_import",
  group: "members",
  level: "write",
  description:
    "Xem trước việc nhập tối đa 100 Đoàn sinh. Không ghi gì vào danh sách. Trả về preview_id: " +
    "sau khi người dùng đồng ý, gọi confirm_import với đúng các dòng này và preview_id.",
  schema: previewIn,
  write: false,
  run: async (ctx, args) => {
    const { unit, preview, fp } = await classifyRows(ctx, args.rows);
    const count = (s: PreviewRow["status"]) => preview.rows.filter((r) => r.status === s).length;
    const id = await savePreview(ctx, "import", await sha(args.rows), fp);
    return done({
      preview_id: id,
      valid_for_minutes: 60,
      summary: {
        add: count("add"),
        existing: count("existing"),
        error: count("error"),
        new_groups: preview.newSquads.length,
      },
      rows: preview.rows.map((r) => describeRow(r, unit, preview)),
      next:
        count("add") > 0
          ? "Cho người dùng xem kết quả, hỏi họ có đồng ý không, rồi gọi confirm_import."
          : "Không có dòng nào để thêm.",
    });
  },
};

const confirmIn = z.object({
  preview_id: z.string().min(1).max(64),
  rows: rowsSchema,
});
export const confirmImport: Tool<typeof confirmIn> = {
  name: "confirm_import",
  group: "members",
  level: "write",
  description:
    "Ghi các dòng đã xem trước vào danh sách. Chỉ khi người dùng đã đồng ý. Gửi lại đúng các dòng " +
    "của preview_import và preview_id. Dùng được một lần.",
  schema: confirmIn,
  write: true,
  run: async (ctx, args) => {
    await ctx.tx.execute(sql`select id from unit for update`);
    const stored = await takePreview(ctx, args.preview_id, "import", await sha(args.rows));
    if (!stored) return refuse(REVIEW_AGAIN);
    const { preview, fp } = await classifyRows(ctx, args.rows);
    if (fp !== stored) return refuse(REVIEW_AGAIN);
    const { added, ids } = await commitImport(ctx.tx, ctx.unitId, preview);
    const result = done(
      {
        added,
        existing_skipped: preview.rows.filter((r) => r.status === "existing").length,
        rejected: preview.rows.filter((r) => r.status === "error").length,
        note: "Số điện thoại và địa chỉ chỉ được ghi, không đọc lại được qua AI.",
      },
      added,
    );
    return {
      ...result,
      action: "import",
      touched: ids.map((id) => ({ entity: "member" as const, id })),
    };
  },
};

// Used by describe_schema.
export const IMPORT_HELP = {
  max_rows: MAX_ROWS,
  levels: LEVELS.map((l) => ({ code: l.code, label: l.label })),
  camps: CAMPS.map((k) => ({ code: k.code, label: k.label })),
};
