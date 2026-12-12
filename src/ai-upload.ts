// `preview_upload` and `confirm_upload` (spec 017 T11, ADR 0035): a small file as base64 inside the tool
// call, sent by the Worker to Drive in one request. The preview binds folder, name, size and type; the
// bytes travel once, in the confirm. No tool reads file content back. Audit: group, tool, one file.
import { z } from "zod";
import { actorOf, driveOfCtx, NO_FOLDER, NOT_CONNECTED, visibleFolder } from "./ai-files";
import { savePreview, sha, takePreview } from "./ai-preview";
import { done, REVIEW_AGAIN, refuse, type Tool, type ToolCtx, type ToolResult } from "./ai-types";
import { infoOf, insertUploadedFile } from "./drive-actions";
import { canCreateChild, cleanFileName, safeMime } from "./drive-tree";

/**
 * Largest file an AI may upload, in bytes. ADR 0035: set by a measured spike. Decoding the base64 of
 * 100 KB costs 3–5 ms of CPU on a cold Node isolate, 500 KB and 1 MB cost 20 ms or more when cold, and
 * the free Workers plan allows 10 ms for the whole request. So 100 KB, until the PO measures on the
 * real plan (the runbook says how).
 */
export const AI_UPLOAD_MAX = 100 * 1024;
const KIND = "change_files_upload";
const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

const base = {
  folder_id: z.number().int().min(1).max(2_147_483_647).describe("Thư mục đích, id từ list_files"),
  name: z.string().min(1).max(300).describe("Tên tệp, kèm đuôi"),
  size_bytes: z
    .number()
    .int()
    .min(1)
    .max(100_000_000)
    .describe("Số byte của tệp (trước khi mã hóa base64)"),
  mime: z.string().max(100).optional().describe("Loại tệp, ví dụ application/pdf"),
};
const key = (a: { folder_id: number; name: string; size_bytes: number; mime?: string }) => ({
  folder_id: a.folder_id,
  name: cleanFileName(a.name),
  size_bytes: a.size_bytes,
  mime: safeMime(a.mime),
});

/** Checks the target and the size; shared by preview and confirm. Returns the folder or a refusal. */
async function target(ctx: ToolCtx, a: { folder_id: number; size_bytes: number }) {
  const hit = await visibleFolder(ctx, a.folder_id);
  if (!hit) return { err: refuse(NO_FOLDER) } as const;
  if (!canCreateChild(infoOf(hit.f, null)))
    return {
      err: refuse("Thư mục này không tải lên được (do ứng dụng tự lập hoặc là Sao lưu)."),
    } as const;
  if (a.size_bytes > AI_UPLOAD_MAX)
    return {
      err: refuse(
        `Tệp lớn hơn ${kb(AI_UPLOAD_MAX)}, AI không tải lên được. Hãy tải lên trên web: /don-vi/${ctx.unitId}/tep/${a.folder_id}/tai-len`,
      ),
    } as const;
  const d = await driveOfCtx(ctx);
  if (!d) return { err: refuse(NOT_CONNECTED) } as const;
  return { f: hit.f, rows: hit.rows, d } as const;
}

const previewIn = z.object(base).strict();
export const previewUpload: Tool<typeof previewIn> = {
  name: "preview_upload",
  group: "files",
  level: "write",
  description:
    `Xem trước việc tải một tệp nhỏ (tối đa ${kb(AI_UPLOAD_MAX)}) lên Drive của đơn vị. Không gửi gì. ` +
    "Trả về preview_id; sau khi người dùng đồng ý, gọi confirm_upload với đúng folder_id, name, size_bytes, mime, " +
    "kèm content_base64 (nội dung tệp mã hóa base64). Tệp không được nén.",
  schema: previewIn,
  write: false,
  run: async (ctx, a): Promise<ToolResult> => {
    const t = await target(ctx, a);
    if ("err" in t) return t.err as ToolResult;
    const k = key(a);
    const id = await savePreview(ctx, KIND, await sha(k), await sha(t.f));
    return done({
      preview_id: id,
      valid_for_minutes: 60,
      upload: {
        folder: t.f.name,
        name: k.name,
        size: kb(k.size_bytes),
        type: k.mime,
        compressed: "không nén",
      },
      next: "Cho người dùng xem, hỏi họ có đồng ý không, rồi gọi confirm_upload kèm content_base64.",
    });
  },
};

const confirmIn = z
  .object({ ...base, preview_id: z.string().min(1).max(64), content_base64: z.string().min(1) })
  .strict();
export const confirmUpload: Tool<typeof confirmIn> = {
  name: "confirm_upload",
  group: "files",
  level: "write",
  description:
    "Tải tệp lên sau khi người dùng đã đồng ý. Gửi lại đúng tham số của preview_upload, thêm preview_id và " +
    "content_base64. Số byte giải mã phải bằng size_bytes. Dùng được một lần.",
  schema: confirmIn,
  write: true,
  run: async (ctx, a): Promise<ToolResult> => {
    const { preview_id, content_base64, ...rest } = a;
    // Too long to be the declared size: refuse before decoding anything.
    if (content_base64.length > Math.ceil((AI_UPLOAD_MAX * 4) / 3) + 8)
      return refuse(`Nội dung lớn hơn ${kb(AI_UPLOAD_MAX)}, AI không tải lên được.`);
    const k = key(rest);
    const stored = await takePreview(ctx, preview_id, KIND, await sha(k));
    if (!stored) return refuse(REVIEW_AGAIN);
    const t = await target(ctx, k);
    if ("err" in t) return t.err as ToolResult;
    if ((await sha(t.f)) !== stored) return refuse(REVIEW_AGAIN);
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      const bin = atob(content_base64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch {
      return refuse("content_base64 không phải base64 hợp lệ.");
    }
    if (bytes.length !== k.size_bytes)
      return refuse(
        `Số byte giải mã (${bytes.length}) khác size_bytes (${k.size_bytes}). Hãy xem trước lại.`,
      );
    const driveId = await t.d.drive.uploadBytes({
      name: k.name,
      mime: k.mime,
      parent: t.f.driveId,
      bytes,
    });
    const meta = await t.d.drive.verifyFile(driveId, t.f.driveId);
    if (!meta) return refuse("Drive chưa nhận đủ tệp. Hãy xem trước rồi tải lại.");
    await insertUploadedFile(actorOf(ctx), t.f, meta);
    return {
      ...done({ uploaded: true, name: k.name, size: kb(k.size_bytes) }, 1),
      action: "upload",
    };
  },
};
