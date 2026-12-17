import { and, desc, eq, isNull } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { raw } from "hono/html";
import {
  DOC_KINDS,
  DOC_STATUSES,
  type DocKind,
  type DocStatus,
  driveFile,
  member,
  troop,
  troopDocument,
} from "./db/schema";
import { DATE_SCRIPT, DateField, inputCls } from "./doan-sinh-form";
import { DriveError, DriveLost } from "./drive";
import {
  asLink,
  chainOf,
  configured,
  connectionOf,
  driveOf,
  finishUploadIn,
  infoOf,
  markLost,
  startUploadIn,
  stateNotice,
  warn,
} from "./drive-files";
import { allFolders, ensurePath, type FolderRow } from "./drive-folders";
import { canView, folderPlan, type Target, type UnitSlot } from "./drive-tree";
import { parseId } from "./ids";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  card,
  Field,
  Layout,
  linkBtn,
  notice,
  noticeOk,
  PageTitle,
} from "./layout";
import { canEditDocument } from "./member-access";
import { formatDate, matchesQuery, parseInputDate, todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";

// Spec 022: Sổ văn thư Cả đơn vị và từng Đoàn, tích hợp gắn & tải bản scan Google Drive (spec 013).
// Mobile (< 768px) always shows vertical cards; desktop defaults to table view with a List/Table
// toggle remembered in cookie `vt-dang`.

type Ctx = Context<UnitEnv>;
export const vanThuRoutes = new Hono<UnitEnv>();

const collator = new Intl.Collator("vi");
const ONE_YEAR = 60 * 60 * 24 * 365;
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listPath = (c: Ctx) => `${base(c)}/van-thu`;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

const KIND_LABEL: Record<DocKind, string> = {
  report: "Báo cáo",
  plan: "Kế hoạch",
  notice: "Thông báo",
  incoming: "Văn thư đến",
  outgoing: "Văn thư đi",
  minutes: "Biên bản cuộc họp",
  decision: "Quyết định",
  other: "Khác",
};

const STATUS_LABEL: Record<DocStatus, string> = {
  draft: "Đang soạn",
  active: "Đang thực hiện",
  archived: "Đã lưu trữ",
};

const STATUS_STYLE: Record<DocStatus, string> = {
  draft: "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100",
  active: "border-brand-600/40 bg-brand-100 text-brand-900 hover:bg-brand-200",
  archived: "border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-200",
};

const NEXT_STATUS: Record<DocStatus, DocStatus> = {
  draft: "active",
  active: "archived",
  archived: "draft",
};

const isKind = (s: string): s is DocKind => (DOC_KINDS as readonly string[]).includes(s);
const isStatus = (s: string): s is DocStatus => (DOC_STATUSES as readonly string[]).includes(s);

const Icon = (p: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    class="size-6"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d={p.d} />
  </svg>
);

const ICON = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
};

type TroopRow = { id: number; name: string };
type DocRow = typeof troopDocument.$inferSelect & {
  savedByName: string | null;
  driveFileName: string | null;
  driveFileGone: Date | null;
};
type DriveOption = { id: number; label: string };

async function loadTroops(c: Ctx): Promise<TroopRow[]> {
  return (await c.var.unit.tx.select({ id: troop.id, name: troop.name }).from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
}

/** Map a document's scope and kind to the matching spec 013 Drive folder target. */
function driveSlotForKind(kind: DocKind | ""): UnitSlot {
  if (kind === "minutes") return "bien_ban";
  if (kind === "decision" || kind === "incoming" || kind === "outgoing" || kind === "notice") {
    return "quyet_dinh";
  }
  if (kind === "plan" || kind === "report" || kind === "other") return "tai_lieu";
  return "hanh_chinh";
}

function driveTargetFor(
  troopId: number | null,
  kind: DocKind,
  troops: TroopRow[],
): Target | undefined {
  if (troopId !== null) {
    const t = troops.find((x) => x.id === troopId);
    return t ? { kind: "troop", troop: t } : undefined;
  }
  return { kind: "unit", slot: driveSlotForKind(kind) };
}

function driveShortcutHref(c: Ctx, troopId: number | null, kind: DocKind | ""): string {
  if (troopId !== null) return `${base(c)}/tep/di/troop/${troopId}`;
  return `${base(c)}/tep/di/unit/${driveSlotForKind(kind)}`;
}

async function loadDriveOptions(c: Ctx): Promise<DriveOption[]> {
  const u = c.var.unit;
  const folders = await allFolders(u.tx);
  const folderById = new Map<number, FolderRow>(folders.map((f) => [f.id, f]));
  const files = await u.tx
    .select({ id: driveFile.id, name: driveFile.name, folderId: driveFile.folderId })
    .from(driveFile)
    .where(isNull(driveFile.goneAt))
    .orderBy(desc(driveFile.uploadedAt), desc(driveFile.id));
  const out: DriveOption[] = [];
  for (const f of files) {
    const folder = folderById.get(f.folderId);
    if (!folder || !canView(u.roles, infoOf(folder, null))) continue;
    const path = chainOf(folders, folder)
      .map((x) => x.name)
      .join(" › ");
    out.push({ id: f.id, label: path ? `${f.name} (${path})` : f.name });
  }
  return out;
}

function resolveTab(troops: TroopRow[], rawTab: string | undefined): number | null {
  if (!rawTab || rawTab === "don-vi") return null;
  const id = parseId(rawTab);
  if (id && troops.some((t) => t.id === id)) return id;
  return null;
}

function tabHref(
  c: Ctx,
  tab: number | null,
  extra?: { kind?: string; q?: string; dang?: string; notice?: string },
): string {
  const p = new URLSearchParams();
  if (tab !== null) p.set("doan", String(tab));
  if (extra?.kind) p.set("loai", extra.kind);
  if (extra?.q) p.set("q", extra.q);
  if (extra?.dang) p.set("dang", extra.dang);
  if (extra?.notice) p.set("thong-bao", extra.notice);
  const s = p.toString();
  return s ? `${listPath(c)}?${s}` : listPath(c);
}

const forbidden = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Không có quyền" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Bạn không có quyền làm việc này</PageTitle>
      <p class="mt-3 text-stone-700">
        Văn thư của Cả đơn vị do Ban Thường vụ hoặc Quản trị viên cập nhật; văn thư của một Đoàn do
        Ban Thường vụ, Quản trị viên hoặc Huynh trưởng phụ trách Đoàn đó cập nhật.
      </p>
      <a href={back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
    403,
  );

const missing = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy văn thư</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có văn thư này trong đơn vị hoặc đã bị xóa.</p>
      <a href={listPath(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về sổ văn thư
      </a>
    </Layout>,
    404,
  );

function writableScopes(c: Ctx, troops: TroopRow[]) {
  return [
    ...(canEditDocument(c.var.unit.roles, null)
      ? [{ id: null as number | null, name: "Cả đơn vị" }]
      : []),
    ...troops.filter((t) => canEditDocument(c.var.unit.roles, t.id)),
  ];
}

type DocFormValues = {
  troopId: string;
  code: string;
  kind: string;
  title: string;
  issuedOn: string;
  correspondent: string;
  status: string;
  note: string;
  driveFileId: string;
};
type DocFormErrors = Partial<Record<keyof DocFormValues, string>>;

function parseDocForm(
  body: Record<string, unknown>,
  writable: { id: number | null; name: string }[],
  validDriveIds: Set<number>,
):
  | {
      ok: true;
      values: {
        troopId: number | null;
        code: string | null;
        kind: DocKind;
        title: string;
        issuedOn: string;
        correspondent: string | null;
        status: DocStatus;
        note: string | null;
        driveFileId: number | null;
      };
    }
  | { ok: false; values: DocFormValues; errors: DocFormErrors } {
  const v: DocFormValues = {
    troopId: clean(body.troop_id),
    code: clean(body.code),
    kind: clean(body.kind),
    title: clean(body.title),
    issuedOn: clean(body.issued_on),
    correspondent: clean(body.correspondent),
    status: clean(body.status) || "active",
    note: typeof body.note === "string" ? body.note.trim() : "",
    driveFileId: clean(body.drive_file_id),
  };
  const errors: DocFormErrors = {};
  const parsedTroopId =
    v.troopId === "" || v.troopId === "don-vi" ? null : (parseId(v.troopId) ?? -1);
  if (!writable.some((t) => t.id === parsedTroopId)) {
    errors.troopId = "Hãy chọn phạm vi văn thư hợp lệ.";
  }
  if (!isKind(v.kind)) errors.kind = "Hãy chọn loại văn thư.";
  if (!v.title) errors.title = "Hãy nhập trích yếu nội dung.";
  else if (v.title.length > 200) errors.title = "Trích yếu dài tối đa 200 ký tự.";
  if (v.code.length > 60) errors.code = "Số hiệu dài tối đa 60 ký tự.";
  const issued = parseInputDate(v.issuedOn);
  if (!v.issuedOn) errors.issuedOn = "Hãy nhập ngày văn bản.";
  else if (!issued) errors.issuedOn = "Ngày văn bản chưa đúng (nhập dạng dd/mm/yyyy).";
  if (v.correspondent.length > 140) errors.correspondent = "Nơi gửi/nhận dài tối đa 140 ký tự.";
  if (!isStatus(v.status)) errors.status = "Trạng thái không hợp lệ.";
  if (v.note.length > 500) errors.note = "Ghi chú dài tối đa 500 ký tự.";

  let parsedFileId: number | null = null;
  if (v.driveFileId) {
    const fid = parseId(v.driveFileId);
    if (!fid || !validDriveIds.has(fid)) {
      errors.driveFileId = "File bản scan không còn tồn tại trong đơn vị.";
    } else {
      parsedFileId = fid;
    }
  }

  if (Object.keys(errors).length > 0 || !isKind(v.kind) || !issued || !isStatus(v.status)) {
    return { ok: false, values: v, errors };
  }
  return {
    ok: true,
    values: {
      troopId: parsedTroopId,
      code: v.code || null,
      kind: v.kind,
      title: v.title,
      issuedOn: issued,
      correspondent: v.correspondent || null,
      status: v.status,
      note: v.note || null,
      driveFileId: parsedFileId,
    },
  };
}

const StatusControl = (p: { c: Ctx; doc: DocRow; editable: boolean; next: string }) =>
  p.editable ? (
    <form method="post" action={`${listPath(p.c)}/${p.doc.id}/trang-thai`}>
      <input type="hidden" name="next" value={p.next} />
      <button
        type="submit"
        title="Bấm để chuyển trạng thái"
        class={`inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border px-4 text-center text-base font-semibold whitespace-nowrap ${STATUS_STYLE[p.doc.status]}`}
      >
        {STATUS_LABEL[p.doc.status]}
      </button>
    </form>
  ) : (
    <span
      class={`inline-flex min-h-12 items-center justify-center rounded-full border px-4 text-center text-base font-semibold whitespace-nowrap ${STATUS_STYLE[p.doc.status]}`}
    >
      {STATUS_LABEL[p.doc.status]}
    </span>
  );

const ScanCell = (p: { c: Ctx; doc: DocRow; editable: boolean; driveOk: boolean }) => {
  const { c, doc, editable, driveOk } = p;
  if (doc.driveFileId && doc.driveFileName) {
    if (doc.driveFileGone) {
      return <span class="text-base text-stone-600">File không còn trên Drive</span>;
    }
    return (
      <a
        href={`${base(c)}/tep/file/${doc.driveFileId}`}
        class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline break-words"
      >
        Xem bản scan
      </a>
    );
  }
  if (editable && driveOk) {
    return (
      <a
        href={`${listPath(c)}/${doc.id}/tai-len`}
        class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline whitespace-nowrap"
      >
        Tải bản scan
      </a>
    );
  }
  return <span class="text-base text-stone-500">—</span>;
};

const DocCards = (p: {
  c: Ctx;
  rows: DocRow[];
  editable: boolean;
  driveOk: boolean;
  here: string;
}) => (
  <ul class="mt-4 space-y-3">
    {p.rows.map((d) => (
      <li class={card}>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-md bg-stone-100 px-2.5 py-1 text-base font-semibold text-stone-800">
              {KIND_LABEL[d.kind]}
            </span>
            <span class="text-base text-stone-600 tabular-nums">{formatDate(d.issuedOn)}</span>
            {d.code && <span class="font-mono text-base text-stone-700">· {d.code}</span>}
          </div>
          {p.editable && (
            <a href={`${listPath(p.c)}/${d.id}/sua`} class={`${linkBtn} -mr-3`}>
              Sửa
            </a>
          )}
        </div>
        <h2 class="mt-2 text-lg font-bold break-words text-stone-900">{d.title}</h2>
        {d.correspondent && (
          <p class="mt-1 text-base text-stone-700">Nơi gửi / nhận: {d.correspondent}</p>
        )}
        {d.note && <p class="mt-1 text-base text-stone-600 break-words">{d.note}</p>}
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-3">
          <StatusControl c={p.c} doc={d} editable={p.editable} next={p.here} />
          <div class="flex flex-wrap items-center gap-3">
            {d.driveFileId && d.driveFileName ? (
              d.driveFileGone ? (
                <span class="text-base text-stone-600">File không còn trên Drive</span>
              ) : (
                <a
                  href={`${base(p.c)}/tep/file/${d.driveFileId}`}
                  class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline break-words"
                >
                  Xem bản scan · {d.driveFileName}
                </a>
              )
            ) : p.editable && p.driveOk ? (
              <a
                href={`${listPath(p.c)}/${d.id}/tai-len`}
                class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
              >
                Tải bản scan lên Drive
              </a>
            ) : null}
          </div>
        </div>
      </li>
    ))}
  </ul>
);

const DocTable = (p: {
  c: Ctx;
  rows: DocRow[];
  editable: boolean;
  driveOk: boolean;
  here: string;
}) => (
  <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
    <table class="w-full min-w-[52rem] border-collapse text-left text-base">
      <thead>
        <tr class="border-b border-stone-200 bg-stone-50 text-base text-stone-700">
          <th class="w-14 px-3 py-3 text-center font-semibold">STT</th>
          <th class="w-32 px-3 py-3 font-semibold">Ngày</th>
          <th class="w-36 px-3 py-3 font-semibold">Số hiệu</th>
          <th class="w-40 px-3 py-3 font-semibold">Loại</th>
          <th class="min-w-60 px-3 py-3 font-semibold">Trích yếu</th>
          <th class="min-w-40 px-3 py-3 font-semibold">Nơi gửi / nhận</th>
          <th class="w-40 px-3 py-3 font-semibold">Bản scan</th>
          <th class="w-44 px-3 py-3 font-semibold">Trạng thái</th>
          {p.editable && <th class="w-24 px-3 py-3 text-right font-semibold">Thao tác</th>}
        </tr>
      </thead>
      <tbody class="divide-y divide-stone-200">
        {p.rows.map((d, i) => (
          <tr class="hover:bg-stone-50/70">
            <td class="px-3 py-3 text-center text-stone-600 tabular-nums">{i + 1}</td>
            <td class="px-3 py-3 whitespace-nowrap tabular-nums">{formatDate(d.issuedOn)}</td>
            <td class="px-3 py-3 font-mono text-stone-800">{d.code || "—"}</td>
            <td class="px-3 py-3 whitespace-nowrap">
              <span class="rounded-md bg-stone-100 px-2.5 py-1 text-base font-medium text-stone-800">
                {KIND_LABEL[d.kind]}
              </span>
            </td>
            <td class="px-3 py-3">
              <p class="font-semibold text-stone-900 break-words">{d.title}</p>
              {d.note && <p class="mt-1 text-base text-stone-600 break-words">{d.note}</p>}
            </td>
            <td class="px-3 py-3 text-stone-700 break-words">{d.correspondent || "—"}</td>
            <td class="px-3 py-3">
              <ScanCell c={p.c} doc={d} editable={p.editable} driveOk={p.driveOk} />
            </td>
            <td class="px-3 py-3 whitespace-nowrap">
              <StatusControl c={p.c} doc={d} editable={p.editable} next={p.here} />
            </td>
            {p.editable && (
              <td class="px-3 py-3 text-right whitespace-nowrap">
                <a href={`${listPath(p.c)}/${d.id}/sua`} class={linkBtn}>
                  Sửa
                </a>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

vanThuRoutes.get("/don-vi/:unit/van-thu", async (c) => {
  const u = c.var.unit;
  const troops = await loadTroops(c);
  const tab = resolveTab(troops, c.req.query("doan"));
  const kindFilter = clean(c.req.query("loai"));
  const activeKind: DocKind | "" = isKind(kindFilter) ? kindFilter : "";
  const q = clean(c.req.query("q")).slice(0, 100);
  const noticeMsg = c.req.query("thong-bao");

  const picked = c.req.query("dang");
  if (picked === "bang" || picked === "ds") {
    setCookie(c, "vt-dang", picked, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  }
  const view = (picked ?? getCookie(c, "vt-dang")) === "ds" ? "ds" : "bang";

  const conn = await connectionOf(c);
  const driveOk = conn?.status === "ok";

  const allDocs = (
    await u.tx
      .select({
        d: troopDocument,
        by: member.fullName,
        fileName: driveFile.name,
        fileGone: driveFile.goneAt,
      })
      .from(troopDocument)
      .leftJoin(
        member,
        and(eq(member.unitId, troopDocument.unitId), eq(member.id, troopDocument.savedBy)),
      )
      .leftJoin(
        driveFile,
        and(
          eq(driveFile.unitId, troopDocument.unitId),
          eq(driveFile.id, troopDocument.driveFileId),
        ),
      )
      .orderBy(desc(troopDocument.issuedOn), desc(troopDocument.id))
  ).map((r) => ({
    ...r.d,
    savedByName: r.by,
    driveFileName: r.fileName,
    driveFileGone: r.fileGone,
  })) as DocRow[];

  const countOf = (id: number | null) => allDocs.filter((d) => d.troopId === id).length;
  const rows = allDocs.filter((d) => {
    if (d.troopId !== tab) return false;
    if (activeKind && d.kind !== activeKind) return false;
    if (
      q &&
      !matchesQuery(
        q,
        d.code,
        d.title,
        d.correspondent,
        d.note,
        d.driveFileName,
        KIND_LABEL[d.kind],
      )
    ) {
      return false;
    }
    return true;
  });

  const tabs: { id: number | null; name: string }[] = [{ id: null, name: "Cả đơn vị" }, ...troops];
  const activeTroopName =
    tab === null ? "Cả đơn vị" : (troops.find((t) => t.id === tab)?.name ?? "");
  const editable = canEditDocument(u.roles, tab);
  const here = tabHref(c, tab, { kind: activeKind, q });
  const addHref = `${listPath(c)}/them${tab === null ? "?doan=don-vi" : `?doan=${tab}`}`;
  const driveHref = driveOk ? driveShortcutHref(c, tab, activeKind) : `${base(c)}/tep`;

  const toggleBtn = (label: string, key: "ds" | "bang", d: string) => (
    <a
      href={tabHref(c, tab, { kind: activeKind, q, dang: key })}
      aria-label={label}
      title={label}
      aria-current={view === key ? "true" : undefined}
      class={`inline-flex size-12 items-center justify-center ${
        view === key ? "bg-brand-700 text-white" : "bg-white text-stone-700 hover:bg-stone-50"
      }`}
    >
      <Icon d={d} />
    </a>
  );

  return c.html(
    <Layout title="Văn thư" loggedIn wide>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>
          {tab === null ? "Văn thư · Cả đơn vị" : `Văn thư · ${activeTroopName}`}
        </PageTitle>
        <div class="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <a href={driveHref} class={`${btnSecondary} w-full sm:w-auto`}>
            {driveOk ? "Thư mục Drive ›" : "Kho tệp Drive ›"}
          </a>
          {editable && (
            <a href={addHref} class={`${btnPrimary} w-full sm:w-auto`}>
              Thêm văn thư
            </a>
          )}
        </div>
      </div>

      {noticeMsg === "da-luu" && (
        <p role="status" class={`${noticeOk} mt-4`}>
          Đã lưu văn thư.
        </p>
      )}
      {noticeMsg === "da-xoa" && (
        <p role="status" class={`${noticeOk} mt-4`}>
          Đã xóa văn thư.
        </p>
      )}

      <nav aria-label="Phạm vi văn thư" class="mt-4 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <a
            href={tabHref(c, t.id, { kind: activeKind, q })}
            aria-current={t.id === tab ? "page" : undefined}
            class={`inline-flex min-h-12 flex-none items-center justify-center rounded-full border px-4 text-center text-base font-semibold whitespace-nowrap ${
              t.id === tab
                ? "border-brand-700 bg-brand-100 text-brand-800"
                : "border-stone-300 text-stone-800 hover:bg-stone-50"
            }`}
          >
            {t.name} ({countOf(t.id)})
          </a>
        ))}
      </nav>

      <div class="mt-3 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <form
          method="get"
          action={listPath(c)}
          class="flex flex-wrap items-center gap-2 md:min-w-0 md:flex-1"
        >
          <input type="hidden" name="doan" value={tab === null ? "don-vi" : String(tab)} />
          <input
            type="search"
            name="q"
            value={q}
            aria-label="Tìm theo số hiệu, trích yếu, nơi gửi nhận"
            placeholder="Tìm số hiệu, trích yếu, nơi gửi/nhận"
            class="min-h-12 w-full basis-full rounded-xl border border-stone-300 bg-white px-4 text-base sm:basis-48 sm:flex-1"
          />
          <select
            name="loai"
            aria-label="Loại văn thư"
            class="min-h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base sm:w-auto sm:flex-none"
          >
            <option value="">Tất cả các loại</option>
            {DOC_KINDS.map((k) => (
              <option value={k} selected={activeKind === k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <button type="submit" class={`${btnSecondary} flex-none whitespace-nowrap`}>
            Lọc
          </button>
          {(activeKind || q) && (
            <a href={tabHref(c, tab)} class={`${btnSecondary} flex-none whitespace-nowrap`}>
              Xóa lọc
            </a>
          )}
        </form>
        <nav
          aria-label="Cách xem"
          class="hidden flex-none overflow-hidden rounded-xl border border-stone-300 md:inline-flex"
        >
          {toggleBtn("Dạng danh sách", "ds", ICON.list)}
          {toggleBtn("Dạng bảng", "bang", ICON.table)}
        </nav>
      </div>

      {!editable && (
        <p class="mt-3 text-base text-stone-600">
          Bạn đang ở chế độ chỉ xem.{" "}
          {tab === null
            ? "Văn thư Cả đơn vị do Ban Thường vụ hoặc Quản trị viên cập nhật."
            : "Văn thư của Đoàn do Ban Thường vụ, Quản trị viên hoặc Huynh trưởng phụ trách Đoàn đó cập nhật."}
        </p>
      )}

      {rows.length === 0 ? (
        <div class="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-stone-700">
          <p class="text-lg font-semibold">
            {activeKind || q ? "Không có văn thư khớp điều kiện lọc." : "Chưa có văn thư nào."}
          </p>
          <p class="mt-1 text-base text-stone-600">
            Lưu báo cáo, kế hoạch, công văn đến/đi, biên bản họp hoặc quyết định kèm bản scan Drive.
          </p>
          {editable && !activeKind && !q && (
            <a href={addHref} class={`${btnPrimary} mt-4 w-full sm:w-auto`}>
              Thêm văn thư đầu tiên
            </a>
          )}
        </div>
      ) : (
        <>
          <div class="md:hidden">
            <DocCards c={c} rows={rows} editable={editable} driveOk={driveOk} here={here} />
          </div>
          <div class="hidden md:block">
            {view === "ds" ? (
              <DocCards c={c} rows={rows} editable={editable} driveOk={driveOk} here={here} />
            ) : (
              <DocTable c={c} rows={rows} editable={editable} driveOk={driveOk} here={here} />
            )}
          </div>
        </>
      )}

      <a href={`${base(c)}/`} class={`${btnSecondary} mt-8 w-full md:w-auto`}>
        Về trang đơn vị
      </a>
    </Layout>,
  );
});

const DocFormPage = (p: {
  c: Ctx;
  title: string;
  action: string;
  scopes: { id: number | null; name: string }[];
  driveFiles: DriveOption[];
  driveOk: boolean;
  uploadScanHref?: string;
  v: DocFormValues;
  e: DocFormErrors;
  back: string;
  deleteHref?: string;
}) => (
  <Layout title={p.title} loggedIn>
    <a href={p.back} class={`${linkBtn} -ml-3`}>
      ‹ Sổ văn thư
    </a>
    <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
    <form method="post" action={p.action} class="mt-2 md:max-w-xl" novalidate>
      {p.scopes.length > 1 ? (
        <Field id="troop_id" label="Thuộc về" error={p.e.troopId}>
          <select id="troop_id" name="troop_id" class={inputCls(p.e.troopId)}>
            {p.scopes.map((s) => {
              const val = s.id === null ? "don-vi" : String(s.id);
              return (
                <option value={val} selected={p.v.troopId === val}>
                  {s.name}
                </option>
              );
            })}
          </select>
        </Field>
      ) : (
        <input
          type="hidden"
          name="troop_id"
          value={p.scopes[0]?.id === null ? "don-vi" : String(p.scopes[0]?.id ?? "")}
        />
      )}

      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="kind" label="Loại văn thư" error={p.e.kind}>
          <select id="kind" name="kind" class={inputCls(p.e.kind)}>
            {DOC_KINDS.map((k) => (
              <option value={k} selected={p.v.kind === k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
        <DateField id="issued_on" label="Ngày văn bản" value={p.v.issuedOn} error={p.e.issuedOn} />
      </div>

      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="code" label="Số hiệu (không bắt buộc)" error={p.e.code}>
          <input
            id="code"
            name="code"
            value={p.v.code}
            maxlength={60}
            placeholder="VD: 05/TB-GĐPT"
            class={inputCls(p.e.code)}
          />
        </Field>
        <Field id="status" label="Trạng thái" error={p.e.status}>
          <select id="status" name="status" class={inputCls(p.e.status)}>
            {DOC_STATUSES.map((s) => (
              <option value={s} selected={p.v.status === s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field id="title" label="Trích yếu nội dung" error={p.e.title}>
        <input
          id="title"
          name="title"
          value={p.v.title}
          maxlength={200}
          placeholder="VD: Kế hoạch trại tất niên Đoàn Oanh Vũ Nam"
          class={inputCls(p.e.title)}
        />
      </Field>

      <Field
        id="correspondent"
        label="Nơi gửi / nơi nhận (không bắt buộc)"
        error={p.e.correspondent}
      >
        <input
          id="correspondent"
          name="correspondent"
          value={p.v.correspondent}
          maxlength={140}
          placeholder="VD: Ban Hướng dẫn / Phụ huynh Đoàn"
          class={inputCls(p.e.correspondent)}
        />
      </Field>

      <Field
        id="drive_file_id"
        label="Bản scan trên Google Drive (không bắt buộc)"
        error={p.e.driveFileId}
      >
        {p.driveFiles.length > 0 ? (
          <select id="drive_file_id" name="drive_file_id" class={inputCls(p.e.driveFileId)}>
            <option value="">Chưa gắn bản scan</option>
            {p.driveFiles.map((f) => (
              <option value={f.id} selected={p.v.driveFileId === String(f.id)}>
                {f.label}
              </option>
            ))}
          </select>
        ) : (
          <input type="hidden" name="drive_file_id" value={p.v.driveFileId} />
        )}
        <p class="mt-2 text-base text-stone-600">
          {p.driveOk ? (
            p.uploadScanHref ? (
              <>
                Chưa có bản scan trong danh sách?{" "}
                <a href={p.uploadScanHref} class={asLink}>
                  Tải bản scan mới lên Drive ›
                </a>
              </>
            ) : (
              <>
                Lưu văn thư xong bạn có thể bấm <strong>Tải bản scan</strong> ngay trên dòng văn thư
                để đưa file lên đúng thư mục Drive.
              </>
            )
          ) : (
            <>
              Đơn vị chưa kết nối Google Drive. Bạn vẫn lưu được sổ văn thư; kết nối Drive ở{" "}
              <a href={`${base(p.c)}/tep`} class={asLink}>
                mục Tệp
              </a>{" "}
              khi cần đính kèm bản scan.
            </>
          )}
        </p>
      </Field>

      <Field id="note" label="Ghi chú (không bắt buộc)" error={p.e.note}>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxlength={500}
          class={`${inputCls(p.e.note)} py-3`}
        >
          {p.v.note}
        </textarea>
      </Field>

      <div class="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="submit" class={`${btnPrimary} w-full sm:w-auto`}>
          Lưu văn thư
        </button>
        <a href={p.back} class={`${btnSecondary} w-full sm:w-auto`}>
          Hủy
        </a>
      </div>
    </form>

    {p.deleteHref && (
      <div class="mt-8 border-t border-stone-200 pt-6 md:max-w-xl">
        <a href={p.deleteHref} class={`${btnDanger} w-full sm:w-auto`}>
          Xóa văn thư này
        </a>
      </div>
    )}
    <script>{raw(DATE_SCRIPT)}</script>
  </Layout>
);

vanThuRoutes.get("/don-vi/:unit/van-thu/them", async (c) => {
  const troops = await loadTroops(c);
  const scopes = writableScopes(c, troops);
  if (scopes.length === 0) return forbidden(c, listPath(c));
  const preferred = resolveTab(troops, c.req.query("doan"));
  const initialScope = scopes.some((s) => s.id === preferred) ? preferred : (scopes[0]?.id ?? null);
  const [conn, driveFiles] = await Promise.all([connectionOf(c), loadDriveOptions(c)]);
  return c.html(
    <DocFormPage
      c={c}
      title="Thêm văn thư"
      action={`${listPath(c)}/them`}
      scopes={scopes}
      driveFiles={driveFiles}
      driveOk={conn?.status === "ok"}
      v={{
        troopId: initialScope === null ? "don-vi" : String(initialScope),
        code: "",
        kind: "plan",
        title: "",
        issuedOn: formatDate(todayVN()),
        correspondent: "",
        status: "active",
        note: "",
        driveFileId: "",
      }}
      e={{}}
      back={tabHref(c, initialScope)}
    />,
  );
});

vanThuRoutes.post("/don-vi/:unit/van-thu/them", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const troops = await loadTroops(c);
  const scopes = writableScopes(c, troops);
  if (scopes.length === 0) return forbidden(c, listPath(c));
  const [conn, driveFiles] = await Promise.all([connectionOf(c), loadDriveOptions(c)]);
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseDocForm(body, scopes, new Set(driveFiles.map((f) => f.id)));
  if (!parsed.ok) {
    return c.html(
      <DocFormPage
        c={c}
        title="Thêm văn thư"
        action={`${listPath(c)}/them`}
        scopes={scopes}
        driveFiles={driveFiles}
        driveOk={conn?.status === "ok"}
        v={parsed.values}
        e={parsed.errors}
        back={listPath(c)}
      />,
      422,
    );
  }
  await u.tx.insert(troopDocument).values({
    unitId: u.unitId,
    troopId: parsed.values.troopId,
    code: parsed.values.code,
    kind: parsed.values.kind,
    title: parsed.values.title,
    issuedOn: parsed.values.issuedOn,
    correspondent: parsed.values.correspondent,
    status: parsed.values.status,
    note: parsed.values.note,
    driveFileId: parsed.values.driveFileId,
    savedBy: u.leader.id,
  });
  return c.redirect(tabHref(c, parsed.values.troopId, { notice: "da-luu" }), 303);
});

vanThuRoutes.get("/don-vi/:unit/van-thu/:id/sua", async (c) => {
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await c.var.unit.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditDocument(c.var.unit.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  const [troops, conn, driveFiles] = await Promise.all([
    loadTroops(c),
    connectionOf(c),
    loadDriveOptions(c),
  ]);
  const scopes = writableScopes(c, troops);
  return c.html(
    <DocFormPage
      c={c}
      title="Sửa văn thư"
      action={`${listPath(c)}/${row.id}/sua`}
      scopes={scopes}
      driveFiles={driveFiles}
      driveOk={conn?.status === "ok"}
      uploadScanHref={`${listPath(c)}/${row.id}/tai-len`}
      v={{
        troopId: row.troopId === null ? "don-vi" : String(row.troopId),
        code: row.code ?? "",
        kind: row.kind,
        title: row.title,
        issuedOn: formatDate(row.issuedOn),
        correspondent: row.correspondent ?? "",
        status: row.status,
        note: row.note ?? "",
        driveFileId: row.driveFileId ? String(row.driveFileId) : "",
      }}
      e={{}}
      back={tabHref(c, row.troopId)}
      deleteHref={`${listPath(c)}/${row.id}/xoa`}
    />,
  );
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/sua", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditDocument(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  const [troops, conn, driveFiles] = await Promise.all([
    loadTroops(c),
    connectionOf(c),
    loadDriveOptions(c),
  ]);
  const scopes = writableScopes(c, troops);
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseDocForm(body, scopes, new Set(driveFiles.map((f) => f.id)));
  if (!parsed.ok) {
    return c.html(
      <DocFormPage
        c={c}
        title="Sửa văn thư"
        action={`${listPath(c)}/${row.id}/sua`}
        scopes={scopes}
        driveFiles={driveFiles}
        driveOk={conn?.status === "ok"}
        uploadScanHref={`${listPath(c)}/${row.id}/tai-len`}
        v={parsed.values}
        e={parsed.errors}
        back={tabHref(c, row.troopId)}
        deleteHref={`${listPath(c)}/${row.id}/xoa`}
      />,
      422,
    );
  }
  await u.tx
    .update(troopDocument)
    .set({
      troopId: parsed.values.troopId,
      code: parsed.values.code,
      kind: parsed.values.kind,
      title: parsed.values.title,
      issuedOn: parsed.values.issuedOn,
      correspondent: parsed.values.correspondent,
      status: parsed.values.status,
      note: parsed.values.note,
      driveFileId: parsed.values.driveFileId,
      savedBy: u.leader.id,
      savedAt: new Date(),
    })
    .where(eq(troopDocument.id, row.id));
  return c.redirect(tabHref(c, parsed.values.troopId, { notice: "da-luu" }), 303);
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/trang-thai", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditDocument(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  await u.tx
    .update(troopDocument)
    .set({ status: NEXT_STATUS[row.status], savedBy: u.leader.id, savedAt: new Date() })
    .where(eq(troopDocument.id, row.id));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const next =
    typeof body.next === "string" && body.next.startsWith(listPath(c))
      ? body.next
      : tabHref(c, row.troopId);
  return c.redirect(next, 303);
});

vanThuRoutes.get("/don-vi/:unit/van-thu/:id/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditDocument(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  const back = tabHref(c, row.troopId);
  return c.html(
    <Layout title="Xóa văn thư" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xóa văn thư này?</PageTitle>
      <div class={`${card} mt-4 md:max-w-xl`}>
        <p class="text-lg font-bold break-words">{row.title}</p>
        <p class="mt-1 text-base text-stone-600">
          {KIND_LABEL[row.kind]} · {formatDate(row.issuedOn)}
          {row.code ? ` · ${row.code}` : ""}
        </p>
      </div>
      {row.driveFileId && (
        <p role="note" class={`${notice} mt-4 md:max-w-xl`}>
          Xóa dòng này chỉ xóa mục trong sổ văn thư; file bản scan vẫn được giữ nguyên trong mục Tệp
          trên Google Drive.
        </p>
      )}
      <form
        method="post"
        action={`${listPath(c)}/${row.id}/xoa`}
        class="mt-6 flex flex-col gap-3 sm:flex-row md:max-w-xl"
      >
        <button type="submit" class={`${btnDanger} w-full sm:w-auto`}>
          Xác nhận xóa
        </button>
        <a href={back} class={`${btnSecondary} w-full sm:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditDocument(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  await u.tx
    .delete(troopDocument)
    .where(
      and(
        eq(troopDocument.id, row.id),
        row.troopId === null
          ? isNull(troopDocument.troopId)
          : eq(troopDocument.troopId, row.troopId),
      ),
    );
  return c.redirect(tabHref(c, row.troopId, { notice: "da-xoa" }), 303);
});

// ---- Upload a scan directly to Drive and attach it to the document (reusing spec 013) ----

async function ensureDocFolder(
  c: Ctx,
  doc: typeof troopDocument.$inferSelect,
): Promise<{ folder: FolderRow; pathLabel: string } | Response> {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") {
    return c.json({ error: "Drive chưa kết nối.", code: "not_connected" }, 409);
  }
  const troops = await loadTroops(c);
  const target = driveTargetFor(doc.troopId, doc.kind, troops);
  if (!target) return c.json({ error: "Không xác định được thư mục lưu." }, 404);
  const plan = folderPlan(target);
  try {
    const folder = await ensurePath(u.tx, driveOf(c, conn), u.unitId, plan);
    return { folder, pathLabel: plan.map((s) => s.name).join(" › ") };
  } catch (e) {
    if (e instanceof DriveLost) {
      await markLost(c);
      return c.json(
        { error: "Mất kết nối Drive. Người quản lý cần kết nối lại.", code: "lost" },
        409,
      );
    }
    if (e instanceof DriveError) {
      return c.json({ error: e.message, code: e.kind }, 502);
    }
    throw e;
  }
}

vanThuRoutes.get("/don-vi/:unit/van-thu/:id/tai-len", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditDocument(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  const [conn, troops] = await Promise.all([connectionOf(c), loadTroops(c)]);
  const target = driveTargetFor(row.troopId, row.kind, troops);
  const pathLabel = target
    ? folderPlan(target)
        .map((s) => s.name)
        .join(" › ")
    : "Hành chính";
  const noticeBlock =
    conn?.status === "ok" ? null : stateNotice(c, conn?.status ?? null, configured(c));
  const back = tabHref(c, row.troopId);
  const uploadBase = `${listPath(c)}/${row.id}/tai-len`;
  return c.html(
    <Layout title="Tải bản scan văn thư" loggedIn>
      <a href={back} class={`${linkBtn} -ml-3`}>
        ‹ Sổ văn thư
      </a>
      <PageTitle eyebrow={u.unitName}>Tải bản scan văn thư</PageTitle>
      <p class="mt-2 text-lg font-semibold text-stone-800 break-words">
        {row.title}
        {row.code ? ` (${row.code})` : ""}
      </p>
      {noticeBlock ? (
        <div class="mt-5 md:max-w-xl">{noticeBlock}</div>
      ) : (
        <div
          id="du"
          class="mt-5 md:max-w-xl"
          data-start={`${uploadBase}/bat-dau`}
          data-done={`${uploadBase}/xong`}
          data-back={back}
        >
          <section data-s="pick">
            <p class="font-semibold">Lưu vào thư mục Drive</p>
            <p class="mt-1 rounded-xl border border-stone-300 bg-white px-4 py-3 break-words">
              {pathLabel}
            </p>
            <button type="button" data-act="pick" class={`${btnPrimary} mt-5 w-full md:w-auto`}>
              Chọn file scan (ảnh hoặc PDF)
            </button>
            <input id="du-file" type="file" hidden />
            <p class="mt-4 text-base text-stone-600">
              Ảnh và PDF scan được nén ngay trên máy trước khi tải lên Drive và tự gắn vào văn thư
              này.
            </p>
            <noscript>
              <p class="mt-4 text-red-700">Cần bật JavaScript để tải file lên Drive.</p>
            </noscript>
          </section>

          <section data-s="file" hidden>
            <p class="font-semibold">Lưu vào</p>
            <p class="mt-1 rounded-xl border border-stone-300 bg-white px-4 py-3 break-words">
              {pathLabel}
            </p>
            <div class={`${card} mt-4`}>
              <p class="break-words text-lg font-bold" data-f="name" />
              <p class="mt-1 text-base text-stone-600" data-f="meta" />
              <p class="mt-2">
                <button type="button" data-act="change" class={asLink}>
                  Đổi file
                </button>
              </p>
            </div>
            <fieldset class="mt-5" data-f="levels" hidden>
              <legend class="font-semibold">Chất lượng ảnh</legend>
              {(
                [
                  ["goc", "Gốc", "Giữ nguyên"],
                  ["vua", "Vừa (khuyên dùng)", "Cạnh dài 2000 px"],
                  ["nho", "Nhỏ", "Cạnh dài 1280 px"],
                ] as const
              ).map(([v, l, d]) => (
                <label class="mt-2 flex min-h-12 items-start gap-3 rounded-xl border border-stone-300 bg-white p-3">
                  <input type="radio" name="level" value={v} checked={v === "vua"} class="mt-1" />
                  <span>
                    <b>{l}</b>
                    <span class="block text-base text-stone-600" data-f={`lv-${v}`}>
                      {d}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div class="mt-5" data-f="pdf" hidden>
              <p data-f="pdf-state" aria-live="polite" />
              <p class="mt-1 text-base text-stone-600" data-f="pdf-note" />
              <p class="mt-2">
                <button type="button" data-act="keep" class={asLink} />
              </p>
            </div>
            <div class="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button type="button" data-act="cancel" class={asLink}>
                Hủy
              </button>
              <button type="button" data-act="upload" class={`${btnPrimary} w-full md:w-auto`}>
                Tải lên và gắn vào văn thư
              </button>
            </div>
          </section>

          <section data-s="busy" hidden>
            <p class="break-words text-lg font-bold" data-f="busy-name" />
            <progress class="mt-3 h-3 w-full" max="100" value="0" data-f="bar" />
            <p class="mt-2" data-f="busy-text" aria-live="polite" />
            <p class="mt-3">
              <button type="button" data-act="abort" class={asLink}>
                Hủy tải lên
              </button>
            </p>
          </section>

          <section data-s="error" hidden>
            <p class="break-words text-lg font-bold" data-f="err-name" />
            <div class={`${warn} mt-3`} role="alert">
              <p class="font-bold" data-f="err-title" />
              <p class="mt-1" data-f="err-text" />
              {u.roles.isManager && (
                <p class="mt-2" data-f="reconnect" hidden>
                  <a href={`${base(c)}/drive`} class={asLink}>
                    Kết nối lại
                  </a>
                </p>
              )}
            </div>
            <div class="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button type="button" data-act="cancel" class={asLink}>
                Hủy
              </button>
              <button type="button" data-act="retry" class={`${btnPrimary} w-full md:w-auto`}>
                Thử lại
              </button>
            </div>
          </section>

          <section data-s="done" hidden>
            <p class="text-lg font-bold">✓ Đã lưu lên Drive và gắn vào văn thư</p>
            <p class="mt-1 break-words text-stone-700">
              <span data-f="done-name" /> · {pathLabel}
            </p>
            <div class="mt-5 flex flex-col gap-3 md:flex-row">
              <a href={back} class={`${btnPrimary} w-full md:w-auto`}>
                Về sổ văn thư
              </a>
              <a href={`${listPath(c)}/${row.id}/sua`} class={`${btnSecondary} w-full md:w-auto`}>
                Mở lại văn thư
              </a>
            </div>
          </section>
          <script type="module" src="/drive-upload.js" />
        </div>
      )}
    </Layout>,
  );
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/tai-len/bat-dau", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) {
    return c.json({ error: "Bạn không có quyền tải bản scan cho văn thư này." }, 403);
  }
  const id = parseId(c.req.param("id"));
  if (!id) return c.json({ error: "Không tìm thấy văn thư." }, 404);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return c.json({ error: "Không tìm thấy văn thư." }, 404);
  if (!canEditDocument(u.roles, row.troopId)) {
    return c.json({ error: "Bạn không có quyền tải bản scan cho văn thư này." }, 403);
  }
  const ensured = await ensureDocFolder(c, row);
  if (ensured instanceof Response) return ensured;
  return startUploadIn(c, ensured.folder);
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/tai-len/xong", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) {
    return c.json({ error: "Bạn không có quyền tải bản scan cho văn thư này." }, 403);
  }
  const id = parseId(c.req.param("id"));
  if (!id) return c.json({ error: "Không tìm thấy văn thư." }, 404);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return c.json({ error: "Không tìm thấy văn thư." }, 404);
  if (!canEditDocument(u.roles, row.troopId)) {
    return c.json({ error: "Bạn không có quyền tải bản scan cho văn thư này." }, 403);
  }
  const ensured = await ensureDocFolder(c, row);
  if (ensured instanceof Response) return ensured;
  const res = await finishUploadIn(c, ensured.folder);
  if (res.status === 200) {
    const payload = (await res.clone().json()) as { driveId?: string };
    if (payload.driveId) {
      const savedFile = (
        await u.tx
          .select({ id: driveFile.id })
          .from(driveFile)
          .where(eq(driveFile.driveId, payload.driveId))
      )[0];
      if (savedFile) {
        await u.tx
          .update(troopDocument)
          .set({ driveFileId: savedFile.id, savedBy: u.leader.id, savedAt: new Date() })
          .where(eq(troopDocument.id, row.id));
      }
    }
  }
  return res;
});
