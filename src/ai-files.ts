// Group `files` (spec 017 T10, ADR 0035): `list_files` and the folder/file actions. The rules are the
// web's own (drive-tree.ts rights, drive-actions.ts name checks); nothing here reads file content,
// and Drive ids never leave the server (classified `never`, ADR 0034).
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type Action, defineWrites, type Plan } from "./ai-kit";
import { sha } from "./ai-preview";
import { done, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";
import { driveFile, driveFolder } from "./db/schema";
import { DriveError, driveFor } from "./drive";
import {
  type Actor,
  driveConnectionOf,
  fileNameCheck,
  folderNameCheck,
  infoOf,
  insertChildFolder,
  scopeTroopOf,
} from "./drive-actions";
import { allFolders, type FolderRow } from "./drive-folders";
import { canChangeFolder, canCreateChild, canManageInFolder, canView } from "./drive-tree";

export const NO_FOLDER = "Không có thư mục này.";
export const NOT_CONNECTED = "Drive chưa kết nối. Người quản lý cần kết nối ở trang Tệp.";
const folderId = z.number().int().min(1).max(2_147_483_647).describe("id từ list_files");
const fileId = z.number().int().min(1).max(2_147_483_647).describe("id file từ list_files");

export const actorOf = (ctx: ToolCtx): Actor => ({
  tx: ctx.tx,
  roles: ctx.roles,
  unitId: ctx.unitId,
  leaderId: ctx.leader.id,
});

/** The unit's Drive, if connected and configured; else undefined (the caller refuses in words). */
export async function driveOfCtx(ctx: ToolCtx) {
  const conn = await driveConnectionOf(ctx.tx);
  const e = ctx.env;
  if (conn?.status !== "ok" || !e.DRIVE_TOKEN_KEY || !e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET)
    return undefined;
  return {
    conn,
    drive: driveFor(ctx.env, {
      unitId: conn.unitId,
      keyVersion: conn.keyVersion,
      tokenEnc: conn.tokenEnc,
    }),
  };
}

/** Folder names from the root down, for the AI to say where something is. */
function pathOf(rows: FolderRow[], f: FolderRow): string {
  const names: string[] = [];
  for (
    let x: FolderRow | undefined = f;
    x && names.length < 20;
    x = rows.find((r) => r.id === x?.parentId)
  )
    names.unshift(x.name);
  return names.join(" › ");
}

/** A folder the grantor may see, or undefined (same answer for "not there" and "hidden", as the web). */
export async function visibleFolder(ctx: ToolCtx, id: number) {
  const rows = await allFolders(ctx.tx);
  const f = rows.find((r) => r.id === id);
  return f && canView(ctx.roles, infoOf(f, null)) ? { f, rows } : undefined;
}

// ---- read ----

const listIn = z
  .object({
    folder_id: folderId.optional().describe("Bỏ trống = liệt kê các thư mục"),
    limit: z.number().int().min(1).max(100).default(50),
    offset: z.number().int().min(0).max(100_000).default(0),
  })
  .strict();
export const listFiles: Tool<typeof listIn> = {
  name: "list_files",
  group: "files",
  description:
    "Thư mục và tệp của đơn vị trên Drive: tên, loại, dung lượng, ngày tải lên. Không đọc được nội dung " +
    "tệp. Bỏ trống folder_id để xem các thư mục (có đường dẫn); đưa folder_id để xem thư mục con và tệp trong đó. " +
    "Thư mục của Đoàn, Đoàn sinh… chỉ có sau khi ai đó mở chúng trên web.",
  schema: listIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const rows = await allFolders(ctx.tx);
    const seen = (f: FolderRow) => canView(ctx.roles, infoOf(f, null));
    const view = (f: FolderRow) => ({
      id: f.id,
      name: f.name,
      path: pathOf(rows, f),
      parent_id: f.parentId,
      made_by_app: f.slot !== null,
    });
    if (a.folder_id === undefined) {
      const all = rows
        .filter(seen)
        .sort((x, y) => pathOf(rows, x).localeCompare(pathOf(rows, y), "vi"));
      return done({
        total: all.length,
        offset: a.offset,
        folders: all.slice(a.offset, a.offset + a.limit).map(view),
      });
    }
    const f = rows.find((r) => r.id === a.folder_id);
    if (!f || !seen(f)) return refuse(NO_FOLDER);
    const subs = rows
      .filter((r) => r.parentId === f.id && seen(r))
      .sort((x, y) => x.name.localeCompare(y.name, "vi"));
    const files = await ctx.tx
      .select({
        id: driveFile.id,
        name: driveFile.name,
        type: driveFile.mime,
        size: driveFile.size,
        uploaded_at: driveFile.uploadedAt,
      })
      .from(driveFile)
      .where(and(eq(driveFile.folderId, f.id), isNull(driveFile.goneAt)))
      .orderBy(asc(driveFile.name), asc(driveFile.id))
      .limit(a.limit)
      .offset(a.offset);
    const total = (
      await ctx.tx
        .select({ n: sql<number>`count(*)::int` })
        .from(driveFile)
        .where(and(eq(driveFile.folderId, f.id), isNull(driveFile.goneAt)))
    )[0]?.n;
    return done({
      folder: view(f),
      can_add_subfolder: canCreateChild(infoOf(f, null)),
      subfolders: subs.slice(a.offset, a.offset + a.limit).map(view),
      total_files: total ?? 0,
      offset: a.offset,
      files,
    });
  },
};

// ---- writes ----

const nameIn = z.string().max(400).describe("Tên mới");

const createFolder: Action<{ folder_id: number; name: string }> = {
  action: "create_folder",
  description:
    "Tạo thư mục con trong một thư mục (không tạo được trong Sao lưu hay danh sách ứng dụng tự lập)",
  shape: { folder_id: folderId.describe("Thư mục cha"), name: nameIn },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const hit = await visibleFolder(ctx, a.folder_id);
    if (!hit) return refuse(NO_FOLDER);
    const { f, rows } = hit;
    if (!canCreateChild(infoOf(f, null)))
      return refuse("Thư mục này do ứng dụng tự lập, không thêm thư mục con được.");
    const d = await driveOfCtx(ctx);
    if (!d) return refuse(NOT_CONNECTED);
    const checked = await folderNameCheck(ctx, rows, f, a.name);
    if ("error" in checked)
      return { kind: "errors", errors: [{ field: "name", message: checked.error }] };
    return {
      kind: "ready",
      changes: [{ field: "folder", old: "(chưa có)", new: `${pathOf(rows, f)} › ${checked.name}` }],
      fingerprint: await sha({
        f,
        name: checked.name,
        kids: rows.filter((r) => r.parentId === f.id).map((r) => r.name),
      }),
      apply: async () => {
        // One at a time per unit, as the web does.
        await ctx.tx.execute(sql`select 1 from drive_connection for update`);
        await insertChildFolder(actorOf(ctx), d.drive, f, checked.name);
        return { affected: 1 };
      },
    };
  },
};

const renameFolder: Action<{ folder_id: number; name: string }> = {
  action: "rename_folder",
  description: "Đổi tên thư mục do người dùng tạo (không đổi tên thư mục ứng dụng tự lập)",
  shape: { folder_id: folderId, name: nameIn },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const hit = await visibleFolder(ctx, a.folder_id);
    if (!hit) return refuse(NO_FOLDER);
    const { f, rows } = hit;
    if (f.slot !== null) return refuse("Thư mục này do ứng dụng tự lập, không đổi tên được.");
    if (!canChangeFolder(ctx.roles, infoOf(f, await scopeTroopOf(ctx.tx, f))))
      return refuse("Bạn không có quyền làm việc này.");
    const d = await driveOfCtx(ctx);
    if (!d) return refuse(NOT_CONNECTED);
    const checked = await folderNameCheck(
      ctx,
      rows,
      rows.find((x) => x.id === f.parentId) ?? null,
      a.name,
      f.id,
    );
    if ("error" in checked)
      return { kind: "errors", errors: [{ field: "name", message: checked.error }] };
    if (checked.name === f.name) return { kind: "none" };
    return {
      kind: "ready",
      changes: [{ field: "name", old: f.name, new: checked.name }],
      fingerprint: await sha({ f, name: checked.name }),
      apply: async () => {
        await ctx.tx.select().from(driveFolder).for("update").where(eq(driveFolder.id, f.id));
        await d.drive.rename(f.driveId, checked.name);
        await ctx.tx
          .update(driveFolder)
          .set({ name: checked.name })
          .where(eq(driveFolder.id, f.id));
        return { affected: 1 };
      },
    };
  },
};

const renameFile: Action<{ file_id: number; name: string }> = {
  action: "rename_file",
  description: "Đổi tên một tệp",
  shape: { file_id: fileId, name: nameIn },
  plan: async (ctx, a): Promise<Plan | ToolResult> => {
    const file = (await ctx.tx.select().from(driveFile).where(eq(driveFile.id, a.file_id)))[0];
    const hit = file ? await visibleFolder(ctx, file.folderId) : undefined;
    if (!file || file.goneAt || !hit) return refuse("Không có tệp này.");
    if (!canManageInFolder(ctx.roles, infoOf(hit.f, await scopeTroopOf(ctx.tx, hit.f))))
      return refuse("Bạn không có quyền làm việc này.");
    const d = await driveOfCtx(ctx);
    if (!d) return refuse(NOT_CONNECTED);
    const checked = fileNameCheck(a.name);
    if ("error" in checked)
      return { kind: "errors", errors: [{ field: "name", message: checked.error }] };
    if (checked.name === file.name) return { kind: "none" };
    return {
      kind: "ready",
      changes: [{ field: "name", old: file.name, new: checked.name }],
      fingerprint: await sha({ file, name: checked.name }),
      apply: async () => {
        try {
          await d.drive.rename(file.driveId, checked.name);
        } catch (e) {
          // Gone from Drive: the web marks the file gone; nothing was renamed.
          if (e instanceof DriveError && e.kind === "not_found") {
            await ctx.tx
              .update(driveFile)
              .set({ goneAt: new Date() })
              .where(eq(driveFile.id, file.id));
            return { affected: 0 };
          }
          throw e;
        }
        await ctx.tx.update(driveFile).set({ name: checked.name }).where(eq(driveFile.id, file.id));
        return { affected: 1 };
      },
    };
  },
};

export const fileWrites = defineWrites("files", "Tệp Drive", [
  createFolder,
  renameFolder,
  renameFile,
]);
