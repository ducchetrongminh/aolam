import { eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { driveFile, driveFolder } from "./db/schema";
import { DriveError, DriveLost } from "./drive";
import {
  asLink,
  chainOf,
  connectionOf,
  driveOf,
  infoOf,
  markLost,
  notFound,
  scopeTroop,
  systemChildren,
  tep,
  warn,
} from "./drive-files";
import { allFolders, type FolderRow } from "./drive-folders";
import {
  canChangeFolder,
  canManageInFolder,
  canView,
  cleanFileName,
  cleanFolderName,
  type Slot,
} from "./drive-tree";
import { load } from "./drive-view";
import { parseId } from "./ids";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  card,
  Field,
  input,
  Layout,
  PageTitle,
} from "./layout";
import type { UnitEnv } from "./unit";

// Rename and delete (spec 013, AC 11, 12, 19). The right to do it is checked before anything is read
// from the body or sent to Drive; Drive first, then the row, so a failure leaves both as they were.

type Ctx = Context<UnitEnv>;
export const driveManage = new Hono<UnitEnv>();

const FILE_MAX = 255;
const FOLDER_MAX = 200;
const key = (x: string) => x.normalize("NFC").toLocaleLowerCase("vi");

const Page = (p: { c: Ctx; eyebrow?: string; title: string; children?: unknown }) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={p.eyebrow ?? p.c.var.unit.unitName}>{p.title}</PageTitle>
    {p.children as never}
  </Layout>
);

const back = (href: string, label = "Quay lại") => (
  <a href={href} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
    {label}
  </a>
);

const denied = (c: Ctx, eyebrow: string, title: string, text: string, href: string) =>
  c.html(
    <Page c={c} eyebrow={eyebrow} title={title}>
      <div class={`${warn} mt-5 md:max-w-xl`}>
        <p class="font-bold">⚠ {title.replace(/\?$/, "")}</p>
        <p class="mt-1">{text}</p>
      </div>
      {back(href)}
    </Page>,
    403,
  );
const WHO = "Chỉ Ban Thường vụ hoặc Đoàn trưởng, Đoàn phó của Đoàn này làm được.";

/** A Drive failure on a write: nothing was changed; the person is told, or the link is marked lost. */
async function driveFailed(c: Ctx, e: unknown, href: string, onGone?: () => Promise<void>) {
  if (e instanceof DriveLost) {
    await markLost(c);
    return c.redirect(href, 303);
  }
  if (e instanceof DriveError) {
    if (e.kind === "not_found" && onGone) {
      await onGone();
      return c.redirect(href, 303);
    }
    return c.html(
      <Page c={c} title="Chưa làm được">
        <p class="mt-3 text-stone-700 md:max-w-xl">{e.message}</p>
        {back(href)}
      </Page>,
      502,
    );
  }
  throw e;
}

// ---- files

async function fileTarget(c: Ctx) {
  const r = await load(c);
  if (!r) return { res: notFound(c) } as const;
  const scope = await scopeTroop(c, r.folder);
  if (!canManageInFolder(c.var.unit.roles, infoOf(r.folder, scope)))
    return { res: null, r, ok: false } as const;
  return { res: null, r, ok: true } as const;
}
const fileUrl = (c: Ctx, id: number) => `${tep(c)}/file/${id}`;

const RenameForm = (p: {
  c: Ctx;
  eyebrow: string;
  title: string;
  label: string;
  action: string;
  cancel: string;
  max: number;
  value: string;
  error?: string;
}) => (
  <Page c={p.c} eyebrow={p.eyebrow} title={p.title}>
    <form method="post" action={p.action} class="md:max-w-xl" novalidate>
      <Field
        id="ten"
        label={p.label}
        hint={`Tối đa ${p.max} ký tự`}
        error={p.error ? `✕ ${p.error}` : undefined}
      >
        <input
          id="ten"
          name="ten"
          type="text"
          maxlength={p.max}
          value={p.value}
          autofocus
          aria-required="true"
          aria-invalid={p.error ? "true" : undefined}
          class={`${input} ${p.error ? "border-2 border-red-600" : ""}`}
        />
      </Field>
      <div class="mt-6 flex flex-wrap items-center justify-end gap-3">
        <a href={p.cancel} class={asLink}>
          Hủy
        </a>
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          {p.title}
        </button>
      </div>
    </form>
  </Page>
);

driveManage.get("/don-vi/:unit/tep/file/:id/doi-ten", async (c) => {
  const t = await fileTarget(c);
  if (t.res) return t.res;
  const { file } = t.r;
  if (!t.ok)
    return denied(c, file.name, "Bạn không đổi tên được file này", WHO, fileUrl(c, file.id));
  return c.html(
    <RenameForm
      c={c}
      eyebrow={file.name}
      title="Đổi tên file"
      label="Tên file"
      action={`${fileUrl(c, file.id)}/doi-ten`}
      cancel={fileUrl(c, file.id)}
      max={FILE_MAX}
      value={file.name}
    />,
  );
});

driveManage.post("/don-vi/:unit/tep/file/:id/doi-ten", async (c) => {
  const t = await fileTarget(c);
  if (t.res) return t.res;
  const { file } = t.r;
  const here = fileUrl(c, file.id);
  if (!t.ok) return denied(c, file.name, "Bạn không đổi tên được file này", WHO, here);
  const body = await c.req.parseBody();
  const raw = typeof body.ten === "string" ? body.ten : "";
  const again = (error: string) =>
    c.html(
      <RenameForm
        c={c}
        eyebrow={file.name}
        title="Đổi tên file"
        label="Tên file"
        action={`${here}/doi-ten`}
        cancel={here}
        max={FILE_MAX}
        value={raw.slice(0, FILE_MAX)}
        error={error}
      />,
      400,
    );
  if (!raw.trim()) return again("Nhập tên file.");
  if (raw.trim().length > FILE_MAX) return again(`Tên dài tối đa ${FILE_MAX} ký tự.`);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return driveFailed(c, new DriveLost(), here);
  const name = cleanFileName(raw);
  try {
    if (name !== file.name) await driveOf(c, conn).rename(file.driveId, name);
    await c.var.unit.tx.update(driveFile).set({ name }).where(eq(driveFile.id, file.id));
    return c.redirect(here, 303);
  } catch (e) {
    return driveFailed(c, e, here, async () => {
      await c.var.unit.tx
        .update(driveFile)
        .set({ goneAt: new Date() })
        .where(eq(driveFile.id, file.id));
    });
  }
});

const DeleteFileBody = (p: { c: Ctx; name: string; id: number; folderHref: string }) => (
  <Page c={p.c} eyebrow={p.name} title="Xóa file?">
    <div class={`${card} mt-5 md:max-w-xl`}>
      <p>
        <b>File bị xóa luôn trên Google Drive</b> và không khôi phục được từ ứng dụng.
      </p>
      <p class="mt-2 text-stone-600">Chỉ xóa file do ứng dụng tạo.</p>
      <form
        method="post"
        action={`${fileUrl(p.c, p.id)}/xoa`}
        class="mt-6 flex flex-wrap items-center gap-3"
      >
        <button type="submit" class={btnDanger}>
          Xóa file
        </button>
        <a href={fileUrl(p.c, p.id)} class={asLink}>
          Hủy
        </a>
      </form>
    </div>
  </Page>
);

driveManage.get("/don-vi/:unit/tep/file/:id/xoa", async (c) => {
  const t = await fileTarget(c);
  if (t.res) return t.res;
  const { file, folder } = t.r;
  if (!t.ok) return denied(c, file.name, "Bạn không xóa được file này", WHO, fileUrl(c, file.id));
  return c.html(
    <DeleteFileBody c={c} name={file.name} id={file.id} folderHref={`${tep(c)}/${folder.id}`} />,
  );
});

driveManage.post("/don-vi/:unit/tep/file/:id/xoa", async (c) => {
  const t = await fileTarget(c);
  if (t.res) return t.res;
  const { file, folder } = t.r;
  const here = fileUrl(c, file.id);
  if (!t.ok) return denied(c, file.name, "Bạn không xóa được file này", WHO, here);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return driveFailed(c, new DriveLost(), here);
  try {
    await driveOf(c, conn).remove(file.driveId);
    await c.var.unit.tx.delete(driveFile).where(eq(driveFile.id, file.id));
    return c.redirect(`${tep(c)}/${folder.id}`, 303);
  } catch (e) {
    return driveFailed(c, e, here);
  }
});

/** A file Drive no longer has: only the row goes, and only managers do it. */
driveManage.post("/don-vi/:unit/tep/file/:id/go", async (c) => {
  const r = await load(c);
  if (!r) return notFound(c);
  const here = fileUrl(c, r.file.id);
  if (!c.var.unit.roles.isManager)
    return denied(c, r.file.name, "Bạn không gỡ được file này", "Chỉ Ban Thường vụ gỡ được.", here);
  if (!r.file.goneAt)
    return c.html(
      <Page c={c} title="Chưa gỡ được">
        <p class="mt-3 text-stone-700 md:max-w-xl">File này vẫn còn trên Drive.</p>
        {back(here)}
      </Page>,
      409,
    );
  await c.var.unit.tx.delete(driveFile).where(eq(driveFile.id, r.file.id));
  return c.redirect(`${tep(c)}/${r.folder.id}`, 303);
});

// ---- user folders

async function folderTarget(c: Ctx) {
  const id = parseId(c.req.param("folderId"));
  const u = c.var.unit;
  const rows = await allFolders(u.tx);
  const f = id ? rows.find((r) => r.id === id) : undefined;
  if (!f || !canView(u.roles, infoOf(f, null))) return { res: notFound(c) } as const;
  const ok = canChangeFolder(u.roles, infoOf(f, await scopeTroop(c, f)));
  return { res: null, f, rows, ok } as const;
}
const folderUrl = (c: Ctx, id: number) => `${tep(c)}/${id}`;
const FOLDER_WHO =
  "Chỉ thư mục do người dùng tạo, và chỉ Ban Thường vụ hoặc Đoàn trưởng, Đoàn phó của Đoàn này làm được.";

driveManage.get("/don-vi/:unit/tep/:folderId/doi-ten", async (c) => {
  const t = await folderTarget(c);
  if (t.res) return t.res;
  const { f } = t;
  if (!t.ok)
    return denied(c, f.name, "Bạn không đổi tên được thư mục này", FOLDER_WHO, folderUrl(c, f.id));
  return c.html(
    <RenameForm
      c={c}
      eyebrow={f.name}
      title="Đổi tên thư mục"
      label="Tên thư mục"
      action={`${folderUrl(c, f.id)}/doi-ten`}
      cancel={folderUrl(c, f.id)}
      max={FOLDER_MAX}
      value={f.name}
    />,
  );
});

driveManage.post("/don-vi/:unit/tep/:folderId/doi-ten", async (c) => {
  const u = c.var.unit;
  const t = await folderTarget(c);
  if (t.res) return t.res;
  const { f, rows } = t;
  const here = folderUrl(c, f.id);
  if (!t.ok) return denied(c, f.name, "Bạn không đổi tên được thư mục này", FOLDER_WHO, here);
  const body = await c.req.parseBody();
  const raw = typeof body.ten === "string" ? body.ten : "";
  const again = (error: string) =>
    c.html(
      <RenameForm
        c={c}
        eyebrow={f.name}
        title="Đổi tên thư mục"
        label="Tên thư mục"
        action={`${here}/doi-ten`}
        cancel={here}
        max={FOLDER_MAX}
        value={raw.slice(0, FOLDER_MAX)}
        error={error}
      />,
      400,
    );
  if (!raw.trim()) return again("Nhập tên thư mục.");
  if (raw.trim().length > FOLDER_MAX) return again(`Tên dài tối đa ${FOLDER_MAX} ký tự.`);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return driveFailed(c, new DriveLost(), here);
  const name = cleanFolderName(raw);
  try {
    await u.tx.select().from(driveFolder).for("update").where(eq(driveFolder.id, f.id)); // one rename at a time
    const taken = [
      ...rows.filter((x) => x.parentId === f.parentId && x.id !== f.id).map((x) => x.name),
      ...(f.parentId
        ? await systemChildren(
            c,
            (rows.find((x) => x.id === f.parentId)?.slot ?? null) as Slot | null,
            rows.find((x) => x.id === f.parentId) ?? null,
          ).then((l) => l.map((x) => x.name))
        : []),
    ];
    if (taken.some((n) => key(n) === key(name))) return again("Đã có thư mục tên này.");
    if (name !== f.name) await driveOf(c, conn).rename(f.driveId, name);
    await u.tx.update(driveFolder).set({ name }).where(eq(driveFolder.id, f.id));
    return c.redirect(here, 303);
  } catch (e) {
    return driveFailed(c, e, here);
  }
});

/** The folder and everything below it, as ids. */
function below(rows: FolderRow[], id: number): number[] {
  const out: number[] = [];
  const queue = [id];
  while (queue.length) {
    const cur = queue.pop() as number;
    out.push(cur);
    for (const r of rows) if (r.parentId === cur) queue.push(r.id);
  }
  return out;
}

async function counts(c: Ctx, rows: FolderRow[], id: number) {
  const ids = below(rows, id);
  const files = (
    await c.var.unit.tx
      .select({ id: driveFile.id, gone: driveFile.goneAt })
      .from(driveFile)
      .where(inArray(driveFile.folderId, ids))
  ).filter((x) => !x.gone).length;
  return { files, folders: ids.length - 1 };
}
const countText = (n: { files: number; folders: number }) =>
  [n.files ? `${n.files} file` : "", n.folders ? `${n.folders} thư mục con` : ""]
    .filter(Boolean)
    .join(" và ");

const DeleteFolder = (p: {
  c: Ctx;
  f: FolderRow;
  chain: FolderRow[];
  n: { files: number; folders: number };
  error?: string;
  notice?: string;
}) => {
  const empty = p.n.files === 0 && p.n.folders === 0;
  return (
    <Page c={p.c} eyebrow={p.f.name} title="Xóa thư mục?">
      <p class="mt-2 text-base text-stone-600">{p.chain.map((x) => x.name).join(" › ")}</p>
      <div class={`${card} mt-5 md:max-w-xl`}>
        {p.notice && <p class="mb-3 font-semibold text-amber-800">{p.notice}</p>}
        {empty ? (
          <p>
            Thư mục trống. <b>Thư mục bị xóa luôn trên Google Drive.</b>
          </p>
        ) : (
          <p>
            <b>Có {countText(p.n)}.</b> Xóa là xóa luôn tất cả trên Google Drive, kể cả file bạn tự
            thêm vào thư mục này trực tiếp trên Drive. Không khôi phục được từ ứng dụng.
          </p>
        )}
        <form method="post" action={`${folderUrl(p.c, p.f.id)}/xoa`} class="mt-5">
          <input type="hidden" name="dem" value={`${p.n.files}-${p.n.folders}`} />
          {!empty && (
            <label class="flex min-h-12 items-start gap-3">
              <input type="checkbox" name="xacnhan" value="1" class="mt-1 size-5" />
              <span>Tôi hiểu, xóa luôn {countText(p.n)}</span>
            </label>
          )}
          {p.error && (
            <p role="alert" class="mt-1 text-red-700">
              ✕ {p.error}
            </p>
          )}
          <div class="mt-6 flex flex-wrap items-center gap-3">
            <button type="submit" class={btnDanger}>
              Xóa thư mục
            </button>
            <a href={folderUrl(p.c, p.f.id)} class={asLink}>
              Hủy
            </a>
          </div>
        </form>
      </div>
    </Page>
  );
};

driveManage.get("/don-vi/:unit/tep/:folderId/xoa", async (c) => {
  const t = await folderTarget(c);
  if (t.res) return t.res;
  const { f, rows } = t;
  if (!t.ok)
    return denied(c, f.name, "Bạn không xóa được thư mục này", FOLDER_WHO, folderUrl(c, f.id));
  return c.html(
    <DeleteFolder c={c} f={f} chain={chainOf(rows, f)} n={await counts(c, rows, f.id)} />,
  );
});

driveManage.post("/don-vi/:unit/tep/:folderId/xoa", async (c) => {
  const u = c.var.unit;
  const t = await folderTarget(c);
  if (t.res) return t.res;
  const { f, rows } = t;
  const here = folderUrl(c, f.id);
  if (!t.ok) return denied(c, f.name, "Bạn không xóa được thư mục này", FOLDER_WHO, here);
  const body = await c.req.parseBody();
  const n = await counts(c, rows, f.id);
  const empty = n.files === 0 && n.folders === 0;
  const shown = typeof body.dem === "string" ? body.dem : "";
  if (shown !== "" && shown !== `${n.files}-${n.folders}`)
    return c.html(
      <DeleteFolder
        c={c}
        f={f}
        chain={chainOf(rows, f)}
        n={n}
        notice="Nội dung thư mục vừa thay đổi. Kiểm tra lại."
      />,
      409,
    );
  if (!empty && body.xacnhan !== "1")
    return c.html(
      <DeleteFolder
        c={c}
        f={f}
        chain={chainOf(rows, f)}
        n={n}
        error="Đánh dấu ô xác nhận để xóa."
      />,
      400,
    );
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return driveFailed(c, new DriveLost(), here);
  try {
    await driveOf(c, conn).remove(f.driveId);
    await u.tx.delete(driveFolder).where(eq(driveFolder.id, f.id)); // rows below go with it (cascade)
    return c.redirect(f.parentId ? folderUrl(c, f.parentId) : tep(c), 303);
  } catch (e) {
    return driveFailed(c, e, here);
  }
});
