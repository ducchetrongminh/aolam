import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { driveFile, type driveFolder, member } from "./db/schema";
import { DriveError, DriveLost } from "./drive";
import {
  asLink,
  chainOf,
  configured,
  connectionOf,
  day,
  driveOf,
  infoOf,
  kb,
  markLost,
  notFound,
  scopeTroop,
  stateNotice,
  tep,
  warn,
} from "./drive-files";
import { allFolders } from "./drive-folders";
import { canManageInFolder, canView } from "./drive-tree";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, card, Layout, PageTitle } from "./layout";
import type { UnitEnv } from "./unit";

// Viewing a file (spec 013, ADR 0024): we check who may see it, fetch it from Drive and hand it to
// the browser with headers WE choose, so a file can never run as a page of this app.

type Ctx = Context<UnitEnv>;
export type ViewKind = "image" | "pdf" | "video" | "audio";

/** What a browser may show inline. SVG, HTML, XML and the rest are never in this list. */
const INLINE: Record<string, ViewKind> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  "image/avif": "image",
  "application/pdf": "pdf",
  "video/mp4": "video",
  "video/webm": "video",
  "audio/mpeg": "audio",
  "audio/mp4": "audio",
  "audio/ogg": "audio",
  "audio/wav": "audio",
  "audio/webm": "audio",
};

const bare = (mime: string) => mime.split(";")[0]?.trim().toLowerCase() ?? "";
export const viewKind = (mime: string): ViewKind | null => INLINE[bare(mime)] ?? null;

/** Header value for a file name: a plain ASCII fallback and the UTF-8 form for Vietnamese. */
function disposition(kind: "inline" | "attachment", name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/[";]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

/** The only headers a file response carries (besides the few we copy from Drive: see `COPY`). */
export function viewHeaders(o: {
  mime: string;
  name: string;
  download: boolean;
}): Record<string, string> {
  const kind = viewKind(o.mime);
  const inline = kind !== null && !o.download;
  return {
    "content-type": kind ? bare(o.mime) : "application/octet-stream",
    "content-disposition": disposition(inline ? "inline" : "attachment", o.name),
    "x-content-type-options": "nosniff",
    "cross-origin-resource-policy": "same-origin",
    "cache-control": "private, no-cache",
    // Whatever it is, it may not run: no sandbox only for the PDF viewer, which breaks under it.
    "content-security-policy":
      inline && kind === "pdf"
        ? "frame-ancestors 'self'"
        : "default-src 'none'; sandbox; frame-ancestors 'self'",
  };
}
const COPY = ["content-length", "content-range", "accept-ranges", "last-modified"];

export const driveView = new Hono<UnitEnv>();

type Row = {
  file: typeof driveFile.$inferSelect;
  folder: typeof driveFolder.$inferSelect;
  by: string | null;
};

/** The file if this person may see it, else null (the caller answers 404 either way). */
export async function load(c: Ctx): Promise<Row | null> {
  const id = parseId(c.req.param("id"));
  if (!id) return null;
  const u = c.var.unit;
  const r = (
    await u.tx
      .select({ file: driveFile, by: member.fullName })
      .from(driveFile)
      .leftJoin(member, eq(member.id, driveFile.uploadedBy))
      .where(eq(driveFile.id, id))
  )[0];
  if (!r) return null;
  const folder = (await allFolders(u.tx)).find((f) => f.id === r.file.folderId);
  if (!folder || !canView(u.roles, infoOf(folder, null))) return null;
  return { file: r.file, folder, by: r.by };
}

const LOST_TEXT = "Mất kết nối Drive. Người quản lý cần kết nối lại.";
const GONE_TEXT = "File không còn trên Drive.";
const plain = (c: Ctx, text: string, status: 404 | 409 | 502 | 416) => c.text(text, status);

driveView.get("/don-vi/:unit/tep/file/:id", async (c) => {
  const u = c.var.unit;
  const r = await load(c);
  if (!r) return notFound(c);
  const { file, folder } = r;
  const conn = await connectionOf(c);
  const ok = conn?.status === "ok";
  const rows = await allFolders(u.tx);
  const chain = chainOf(rows, folder);
  const kind = viewKind(file.mime);
  const src = `${tep(c)}/file/${file.id}/noi-dung`;
  const gone = file.goneAt !== null;
  const canManage = canManageInFolder(u.roles, infoOf(folder, await scopeTroop(c, folder)));
  const notice = !ok ? stateNotice(c, conn?.status ?? null, configured(c)) : null;
  return c.html(
    <Layout title={file.name} loggedIn>
      <PageTitle eyebrow="Tệp">{file.name}</PageTitle>
      <nav aria-label="Thư mục" class="mt-2 flex flex-wrap items-center gap-x-1 text-base">
        {chain.map((f, i) => (
          <>
            {i > 0 && (
              <span aria-hidden="true" class="text-stone-500">
                ›
              </span>
            )}
            <a
              href={`${tep(c)}/${f.id}`}
              class="inline-flex min-h-12 min-w-12 items-center font-semibold text-brand-700 underline"
            >
              {f.name}
            </a>
          </>
        ))}
      </nav>
      <p class="mt-2 text-base text-stone-600">
        {r.by ? `${r.by} · ` : ""}
        {day(file.uploadedAt)} · {kb(file.size)}
      </p>
      {gone ? (
        <div class={`${warn} mt-5 md:max-w-xl`}>
          <p class="font-bold">⚠ File không còn trên Drive</p>
          <p class="mt-1">
            {u.roles.isManager
              ? "Ai đó đã xóa file này trên Drive."
              : "Nhờ Ban Thường vụ gỡ khỏi danh sách."}
          </p>
          {u.roles.isManager && (
            <form method="post" action={`${tep(c)}/file/${file.id}/go`} class="mt-3">
              <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
                Gỡ khỏi danh sách
              </button>
            </form>
          )}
        </div>
      ) : notice ? (
        <div class="mt-5 md:max-w-xl">{notice}</div>
      ) : (
        <>
          <p class="mt-5 flex flex-col gap-3 md:flex-row">
            <a href={`${src}?tai=1`} class={`${btnPrimary} w-full md:w-auto`}>
              Tải về
            </a>
            {canManage && (
              <>
                <a
                  href={`${tep(c)}/file/${file.id}/doi-ten`}
                  class={`${btnSecondary} w-full md:w-auto`}
                >
                  Đổi tên
                </a>
                <a
                  href={`${tep(c)}/file/${file.id}/xoa`}
                  class={`${btnSecondary} w-full md:w-auto`}
                >
                  Xóa
                </a>
              </>
            )}
          </p>
          <div class="mt-5">
            {kind === "image" && (
              <img
                src={src}
                alt={file.name}
                class="max-h-[80vh] max-w-full rounded-xl border border-stone-200"
              />
            )}
            {kind === "pdf" && (
              <>
                <a
                  href={src}
                  target="_blank"
                  rel="noopener"
                  class={`${btnSecondary} w-full md:hidden`}
                >
                  Mở PDF
                </a>
                <iframe
                  src={src}
                  title={file.name}
                  loading="lazy"
                  class="hidden h-[80vh] w-full rounded-xl border border-stone-200 md:block"
                />
              </>
            )}
            {kind === "video" && (
              <video
                controls
                preload="metadata"
                src={src}
                class="max-h-[80vh] w-full rounded-xl bg-black"
              >
                <track kind="captions" />
              </video>
            )}
            {kind === "audio" && (
              <audio controls preload="metadata" src={src} class="w-full">
                <track kind="captions" />
              </audio>
            )}
            {kind === null && (
              <div class={`${card} md:max-w-xl`}>
                <p class="text-lg font-bold">Loại file này không xem trực tiếp được.</p>
                <p class="mt-2">Tải về để mở bằng ứng dụng trên máy.</p>
              </div>
            )}
          </div>
        </>
      )}
      <p class="mt-6">
        <a href={`${tep(c)}/${folder.id}`} class={asLink}>
          Về thư mục
        </a>
      </p>
    </Layout>,
  );
});

/** A single range only; anything else is dropped and the whole file is sent. */
const rangeOf = (c: Ctx) => {
  const r = c.req.header("range");
  return r && /^bytes=\d*-\d*$/.test(r) ? r : null;
};

driveView.get("/don-vi/:unit/tep/file/:id/noi-dung", async (c) => {
  const r = await load(c);
  if (!r) return plain(c, "Không có file này.", 404);
  if (r.file.goneAt) return plain(c, GONE_TEXT, 404);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return plain(c, LOST_TEXT, 409);
  try {
    const res = await driveOf(c, conn).download(r.file.driveId, rangeOf(c));
    const headers = new Headers(
      viewHeaders({ mime: r.file.mime, name: r.file.name, download: c.req.query("tai") === "1" }),
    );
    for (const h of COPY) {
      const v = res.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(res.body, { status: res.status === 206 ? 206 : 200, headers });
  } catch (e) {
    if (e instanceof DriveLost) {
      await markLost(c);
      return plain(c, LOST_TEXT, 409);
    }
    if (e instanceof DriveError) {
      if (e.kind === "not_found") {
        await c.var.unit.tx
          .update(driveFile)
          .set({ goneAt: new Date() })
          .where(eq(driveFile.id, r.file.id));
        return plain(c, GONE_TEXT, 404);
      }
      return plain(c, e.message, 502);
    }
    throw e;
  }
});

driveView.get("/don-vi/:unit/tep/file/:id/thu-nho", async (c) => {
  const r = await load(c);
  if (!r || r.file.goneAt || viewKind(r.file.mime) !== "image")
    return plain(c, "Không có hình.", 404);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return plain(c, LOST_TEXT, 409);
  try {
    const res = await driveOf(c, conn).thumbnail(r.file.driveId);
    if (!res) return plain(c, "Không có hình.", 404);
    const type = res.headers.get("content-type") ?? "";
    return new Response(res.body, {
      headers: {
        "content-type": /^image\/(jpeg|png|webp|gif)$/.test(type) ? type : "image/jpeg",
        "x-content-type-options": "nosniff",
        "cross-origin-resource-policy": "same-origin",
        "cache-control": "private, max-age=3600",
        "content-security-policy": "default-src 'none'; sandbox",
      },
    });
  } catch (e) {
    if (e instanceof DriveLost) {
      await markLost(c);
      return plain(c, LOST_TEXT, 409);
    }
    if (e instanceof DriveError) return plain(c, e.message, e.kind === "not_found" ? 404 : 502);
    throw e;
  }
});
