import { and, asc, desc, eq, ne } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { driveConnection, driveFile, driveFolder, member, troop } from "./db/schema";
import { DriveError, DriveLost, driveFor } from "./drive";
import { allFolders, ensurePath, type FolderRow, fileCounts } from "./drive-folders";
import { type Refresh, refreshFolder } from "./drive-refresh";
import {
  canChangeFolder,
  canCreateChild,
  canView,
  cleanFileName,
  cleanFolderName,
  type FolderInfo,
  folderPlan,
  type Slot,
  SYSTEM_TREE,
  safeMime,
  type Target,
  UNIT_SLOTS,
  type UnitSlot,
} from "./drive-tree";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, card, Field, input, Layout, PageTitle } from "./layout";
import type { UnitEnv } from "./unit";

// Browsing the unit's files as folders (spec 013, ADR 0029). Every Huynh trưởng may look; what the
// rules hide (Sao lưu) answers 404 like a folder that does not exist.

type Ctx = Context<UnitEnv>;
const collator = new Intl.Collator("vi");
export const tep = (c: Ctx) => `/don-vi/${c.var.unit.unitId}/tep`;
export const warn = "rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-800";
export const asLink =
  "inline-flex min-h-12 min-w-12 items-center rounded-xl font-semibold text-brand-700 underline";

export const driveFiles = new Hono<UnitEnv>();

/** One line of a folder list: where it goes and what it is called. */
type Entry = { href: string; name: string; count?: number; gone?: boolean };

export const infoOf = (f: FolderRow, scopeTroopId: number | null): FolderInfo => ({
  slot: f.slot as Slot | null,
  subject: f.subject,
  scopeTroopId,
  managerOnly: f.managerOnly,
});

/** The Đoàn a folder belongs to now: a Đoàn's own, or a Đoàn sinh's current Đoàn. */
export async function scopeTroop(c: Ctx, f: FolderRow): Promise<number | null> {
  if (f.subject === "troop") return f.troopId;
  if (f.subject !== "member" || f.memberId === null) return null;
  const m = (
    await c.var.unit.tx.select({ t: member.troopId }).from(member).where(eq(member.id, f.memberId))
  )[0];
  return m?.t ?? null;
}

export const kb = (n: number) =>
  n >= 1_048_576
    ? `${(n / 1_048_576).toFixed(1).replace(".", ",")} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
const hhmm = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
export const day = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);

/** Folders the app derives from the unit's own lists (Đoàn, Đoàn sinh, Huynh trưởng) or fixes by name. */
export async function systemChildren(
  c: Ctx,
  slot: Slot | null,
  f: FolderRow | null,
): Promise<Entry[]> {
  const u = c.var.unit;
  const di = `${tep(c)}/di`;
  const out: Entry[] = [];
  if (slot === null) {
    for (const s of ["hanh_chinh", "doan", "huynh_truong", "hoat_dong", "khac"] as const)
      out.push({
        href: `${di}/unit/${s}`,
        name: SYSTEM_TREE.find((n) => n.slot === s)?.name ?? s,
      });
    return out;
  }
  if (slot === "doan") {
    const rows = await u.tx.select().from(troop);
    return rows
      .sort((a, b) => collator.compare(a.name, b.name))
      .map((t) => ({ href: `${di}/troop/${t.id}`, name: t.name }));
  }
  if (slot === "doan_sinh" && f?.troopId != null) {
    const rows = await u.tx
      .select()
      .from(member)
      .where(
        and(
          eq(member.kind, "doan_sinh"),
          eq(member.troopId, f.troopId),
          ne(member.status, "transferred"),
        ),
      );
    return rows
      .sort((a, b) => collator.compare(a.fullName, b.fullName))
      .map((m) => ({ href: `${di}/member/${m.id}`, name: m.fullName }));
  }
  if (slot === "huynh_truong") {
    const rows = await u.tx
      .select()
      .from(member)
      .where(and(eq(member.kind, "huynh_truong"), eq(member.status, "active")));
    return rows
      .sort((a, b) => collator.compare(a.fullName, b.fullName))
      .map((m) => ({ href: `${di}/leader/${m.id}`, name: m.fullName }));
  }
  const fixed = SYSTEM_TREE.filter((n) => n.parent === slot && n.name !== null);
  for (const n of fixed) {
    if (n.managerOnly && !u.roles.isManager) continue;
    if (n.slot === "doan_sinh" && f?.troopId != null)
      out.push({ href: `${di}/troop/${f.troopId}/doan-sinh`, name: n.name as string });
    else if ((n.slot === "giay_to" || n.slot === "anh") && f?.memberId != null)
      out.push({ href: `${di}/member/${f.memberId}/${n.slot}`, name: n.name as string });
    else if ((UNIT_SLOTS as readonly string[]).includes(n.slot))
      out.push({ href: `${di}/unit/${n.slot}`, name: n.name as string });
  }
  return out;
}

const Crumbs = (p: { c: Ctx; chain: FolderRow[] }) => (
  <nav aria-label="Đường dẫn" class="mt-2 flex flex-wrap items-center gap-x-1 text-base">
    <a
      href={tep(p.c)}
      class="inline-flex min-h-12 min-w-12 items-center font-semibold text-brand-700 underline"
    >
      Tệp
    </a>
    {p.chain.map((f, i) => (
      <>
        <span aria-hidden="true" class="text-stone-500">
          ›
        </span>
        {i === p.chain.length - 1 ? (
          <span class="font-semibold">{f.name}</span>
        ) : (
          <a
            href={`${tep(p.c)}/${f.id}`}
            class="inline-flex min-h-12 min-w-12 items-center font-semibold text-brand-700 underline"
          >
            {f.name}
          </a>
        )}
      </>
    ))}
  </nav>
);

const FolderList = (p: { items: Entry[] }) => (
  <ul class="mt-5 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white md:max-w-2xl">
    {p.items.map((e) => (
      <li>
        <a
          href={e.href}
          class="flex min-h-14 items-center gap-3 px-4 py-3 text-lg font-semibold hover:bg-stone-50"
        >
          <span aria-hidden="true">📁</span>
          <span class={`min-w-0 flex-1 break-words ${e.gone ? "text-stone-500" : ""}`}>
            {e.name}
            {e.gone && <span class="block text-base font-normal">Không còn trên Drive</span>}
          </span>
          {e.count ? <span class="text-base font-normal text-stone-600">{e.count} tệp</span> : null}
          <span aria-hidden="true" class="text-2xl text-stone-500">
            ›
          </span>
        </a>
      </li>
    ))}
  </ul>
);

type FileRow = typeof driveFile.$inferSelect & { by: string | null };
const isImage = (f: FileRow) => /^image\/(jpeg|png|webp|gif|avif)$/i.test(f.mime);

const FileList = (p: { files: FileRow[]; href: (id: number) => string }) => (
  <>
    <ul class="mt-5 space-y-3 md:hidden">
      {p.files.map((f) => (
        <li class={`${card} ${f.goneAt ? "opacity-60" : ""}`}>
          <div class="flex items-start gap-3">
            {isImage(f) && !f.goneAt && (
              <img
                src={`${p.href(f.id)}/thu-nho`}
                alt=""
                loading="lazy"
                class="size-12 shrink-0 rounded-lg bg-stone-100 object-cover"
              />
            )}
            <a
              href={p.href(f.id)}
              class="inline-flex min-h-12 min-w-12 items-center break-words text-lg font-semibold text-brand-700 underline"
            >
              {f.name}
            </a>
          </div>
          <p class="mt-1 text-base text-stone-600">
            {kb(f.size)} · {day(f.uploadedAt)}
            {f.by ? ` · ${f.by}` : ""}
          </p>
          {f.goneAt && <p class="mt-1 text-base text-stone-700">Không còn trên Drive</p>}
        </li>
      ))}
    </ul>
    <table class="mt-5 hidden w-full text-left md:table">
      <thead>
        <tr class="border-b border-stone-300 text-sm text-stone-600">
          <th class="py-2 pr-4 font-semibold">Tên</th>
          <th class="py-2 pr-4 font-semibold">Dung lượng</th>
          <th class="py-2 pr-4 font-semibold">Người tải lên</th>
          <th class="py-2 font-semibold">Ngày</th>
        </tr>
      </thead>
      <tbody>
        {p.files.map((f) => (
          <tr class={`border-b border-stone-200 ${f.goneAt ? "opacity-60" : ""}`}>
            <td class="break-words py-3 pr-4 text-lg font-semibold">
              <a
                href={p.href(f.id)}
                class="inline-flex min-h-12 items-center text-brand-700 underline"
              >
                {f.name}
              </a>
              {f.goneAt && (
                <span class="ml-2 text-base font-normal text-stone-700">Không còn trên Drive</span>
              )}
            </td>
            <td class="py-3 pr-4">{kb(f.size)}</td>
            <td class="py-3 pr-4">{f.by ?? "—"}</td>
            <td class="py-3">{day(f.uploadedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
);

/** Why there is no tree to show, or null when Drive is connected and working. */
export function stateNotice(c: Ctx, status: "ok" | "lost" | null, configured: boolean) {
  const u = c.var.unit;
  const link = `/don-vi/${u.unitId}/drive`;
  if (!configured)
    return (
      <div class={warn}>
        <p class="font-bold">⚠ Drive chưa được cấu hình</p>
        <p class="mt-1">Báo cho người vận hành ứng dụng.</p>
      </div>
    );
  if (status === null)
    return (
      <div class={card}>
        <p class="text-lg font-bold">Chưa kết nối Drive</p>
        <p class="mt-2">
          {u.roles.isManager
            ? "Kết nối một tài khoản Google chung để lưu giấy tờ, ảnh và biên bản."
            : "Nhờ người quản lý của đơn vị kết nối Drive trước."}
        </p>
        {u.roles.isManager && (
          <a href={link} class={`${btnSecondary} mt-4 w-full md:w-auto`}>
            Đến trang Google Drive
          </a>
        )}
      </div>
    );
  if (status === "lost")
    return (
      <div class={warn}>
        <p class="font-bold">⚠ Mất kết nối Drive</p>
        <p class="mt-1">
          Chưa tải lên và chưa xem file được.{" "}
          {u.roles.isManager ? "" : "Nhờ người quản lý kết nối lại. "}
          Danh sách bên dưới là lần cuối ứng dụng ghi nhận.
        </p>
        {u.roles.isManager && (
          <a href={link} class={`${asLink} mt-2`}>
            Kết nối lại
          </a>
        )}
      </div>
    );
  return null;
}

export async function connectionOf(c: Ctx) {
  return (await c.var.unit.tx.select().from(driveConnection))[0];
}
export const driveOf = (c: Ctx, conn: NonNullable<Awaited<ReturnType<typeof connectionOf>>>) =>
  driveFor(c.var.env, {
    unitId: conn.unitId,
    keyVersion: conn.keyVersion,
    tokenEnc: conn.tokenEnc,
  });
export const configured = (c: Ctx) => {
  const e = c.var.env;
  return !!(e.DRIVE_TOKEN_KEY && e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);
};

export const notFound = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có thư mục này.</p>
      <a href={tep(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về trang Tệp
      </a>
    </Layout>,
    404,
  );

export async function markLost(c: Ctx) {
  await c.var.unit.tx.update(driveConnection).set({ status: "lost" });
}

driveFiles.get("/don-vi/:unit/tep", async (c) => {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  const status = conn?.status ?? null;
  const notice = stateNotice(c, status, configured(c));
  const items = conn ? await systemChildren(c, null, null) : [];
  return c.html(
    <Layout title="Tệp" loggedIn>
      <PageTitle eyebrow={u.unitName}>Tệp</PageTitle>
      <div class="mt-4 md:max-w-xl">{notice}</div>
      {items.length > 0 && <FolderList items={items} />}
      <a href={`/don-vi/${u.unitId}`} class={`${btnSecondary} mt-8 w-full md:w-auto`}>
        Về trang đơn vị
      </a>
    </Layout>,
  );
});

/** Where a path from the lists leads: the folder is made if it is not there yet, then we go to it. */
driveFiles.get("/don-vi/:unit/tep/di/*", async (c) => {
  const u = c.var.unit;
  const parts = c.req.path.split("/di/")[1]?.split("/") ?? [];
  const [kind, a, b] = parts;
  let target: Target | undefined;
  if (kind === "unit" && (UNIT_SLOTS as readonly string[]).includes(a ?? "")) {
    if (a === "sao_luu" && !u.roles.isManager) return notFound(c);
    target = { kind: "unit", slot: a as UnitSlot };
  } else if (kind === "troop" || kind === "member" || kind === "leader") {
    const id = parseId(a);
    if (!id) return notFound(c);
    if (kind === "troop") {
      const t = (await u.tx.select().from(troop).where(eq(troop.id, id)))[0];
      if (!t) return notFound(c);
      target = { kind: "troop", troop: t, students: b === "doan-sinh" };
    } else {
      const m = (await u.tx.select().from(member).where(eq(member.id, id)))[0];
      if (!m) return notFound(c);
      if (kind === "leader") {
        if (m.kind !== "huynh_truong") return notFound(c);
        target = { kind: "leader", leader: { id: m.id, name: m.fullName } };
      } else {
        if (m.kind !== "doan_sinh" || m.troopId === null) return notFound(c);
        const t = (await u.tx.select().from(troop).where(eq(troop.id, m.troopId)))[0];
        if (!t) return notFound(c);
        const slot = b === "giay_to" || b === "anh" ? b : undefined;
        if (b && !slot) return notFound(c);
        target = {
          kind: "member",
          member: { id: m.id, name: m.fullName },
          troop: t,
          slot,
        };
      }
    }
  }
  if (!target) return notFound(c);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return c.redirect(tep(c), 303);
  try {
    const row = await ensurePath(u.tx, driveOf(c, conn), u.unitId, folderPlan(target));
    return c.redirect(`${tep(c)}/${row.id}`, 303);
  } catch (e) {
    if (e instanceof DriveLost) {
      await markLost(c);
      return c.redirect(tep(c), 303);
    }
    if (e instanceof DriveError) {
      return c.html(
        <Layout title="Tệp" loggedIn>
          <PageTitle eyebrow={u.unitName}>Chưa mở được thư mục</PageTitle>
          <p class="mt-3 mb-6 text-stone-700">Drive chưa trả lời. Thử lại sau ít phút.</p>
          <a href={tep(c)} class={`${btnSecondary} w-full md:w-auto`}>
            Về trang Tệp
          </a>
        </Layout>,
        502,
      );
    }
    throw e;
  }
});

const MOVES_PER_OPEN = 5;

/**
 * Đoàn sinh folders follow the Đoàn sinh (ADR 0029, AC 9). The place of a member's folder comes from
 * `member.troop_id`; Drive catches up here, when someone opens the new Đoàn's list (up to 5 folders)
 * or anything inside the member's own folder. Returns true when a row moved.
 */
async function followMembers(
  c: Ctx,
  conn: NonNullable<Awaited<ReturnType<typeof connectionOf>>>,
  rows: FolderRow[],
  f: FolderRow,
) {
  const u = c.var.unit;
  const drive = driveOf(c, conn);
  const plans: Target[] = [];
  if (f.slot === "doan_sinh" && f.troopId !== null) {
    const t = (await u.tx.select().from(troop).where(eq(troop.id, f.troopId)))[0];
    if (!t) return false;
    const members = await u.tx
      .select()
      .from(member)
      .where(
        and(
          eq(member.kind, "doan_sinh"),
          eq(member.troopId, t.id),
          ne(member.status, "transferred"),
        ),
      );
    for (const m of members) {
      const mine = rows.find((r) => r.slot === "member" && r.memberId === m.id);
      if (mine && mine.parentId !== f.id && plans.length < MOVES_PER_OPEN)
        plans.push({ kind: "member", member: { id: m.id, name: m.fullName }, troop: t });
    }
  } else if (f.subject === "member" && f.memberId !== null) {
    const m = (await u.tx.select().from(member).where(eq(member.id, f.memberId)))[0];
    const t = m?.troopId
      ? (await u.tx.select().from(troop).where(eq(troop.id, m.troopId)))[0]
      : undefined;
    const mine = rows.find((r) => r.slot === "member" && r.memberId === f.memberId);
    const there = mine && rows.find((r) => r.id === mine.parentId);
    if (m && t && mine && there?.troopId !== t.id)
      plans.push({ kind: "member", member: { id: m.id, name: m.fullName }, troop: t });
  }
  if (plans.length === 0) return false;
  try {
    for (const p of plans) await ensurePath(u.tx, drive, u.unitId, folderPlan(p));
  } catch (e) {
    if (e instanceof DriveLost) await markLost(c);
    else throw e;
  }
  return true;
}

driveFiles.get("/don-vi/:unit/tep/:folderId", async (c) => {
  const u = c.var.unit;
  const id = parseId(c.req.param("folderId"));
  if (!id) return notFound(c);
  let rows = await allFolders(u.tx);
  const found = rows.find((r) => r.id === id);
  if (!found) return notFound(c);
  if (!canView(u.roles, infoOf(found, null))) return notFound(c);
  let conn = await connectionOf(c);
  let refresh: Refresh = "skipped";
  if (conn?.status === "ok" && (await followMembers(c, conn, rows, found))) {
    rows = await allFolders(u.tx);
  }
  if (conn?.status === "ok") {
    refresh = await refreshFolder(u.tx, driveOf(c, conn), found);
    if (refresh === "lost") {
      await markLost(c);
      conn = { ...conn, status: "lost" };
    } else if (refresh === "done") rows = await allFolders(u.tx);
  }
  const f = rows.find((r) => r.id === id) ?? found;
  const chain: FolderRow[] = [];
  for (let x: FolderRow | undefined = f; x; x = rows.find((r) => r.id === x?.parentId)) {
    chain.unshift(x);
    if (chain.length > 20) break;
  }
  const counts = await fileCounts(u.tx);
  const real = rows
    .filter((r) => r.parentId === f.id && r.slot === null && canView(u.roles, infoOf(r, null)))
    .sort((a, b) => collator.compare(a.name, b.name))
    .map(
      (r): Entry => ({
        href: `${tep(c)}/${r.id}`,
        name: r.name,
        count: counts.get(r.id),
        gone: r.goneAt !== null,
      }),
    );
  const items = [...(await systemChildren(c, f.slot as Slot | null, f)), ...real];
  const files: FileRow[] = (
    await u.tx
      .select({ f: driveFile, by: member.fullName })
      .from(driveFile)
      .leftJoin(member, eq(member.id, driveFile.uploadedBy))
      .where(eq(driveFile.folderId, f.id))
      .orderBy(desc(driveFile.uploadedAt), asc(driveFile.id))
  ).map((r) => ({ ...r.f, by: r.by }));
  const notice = stateNotice(c, conn?.status ?? null, configured(c));
  const empty = items.length === 0 && files.length === 0;
  const canAdd = conn?.status === "ok" && canCreateChild(infoOf(f, null));
  const canChange =
    conn?.status === "ok" && canChangeFolder(u.roles, infoOf(f, await scopeTroop(c, f)));
  return c.html(
    <Layout title={f.name} loggedIn>
      <PageTitle eyebrow={u.unitName}>{f.name}</PageTitle>
      <Crumbs c={c} chain={chain} />
      {canAdd && (
        <p class="mt-4 flex flex-col gap-3 md:flex-row">
          <a href={`${tep(c)}/${f.id}/tai-len`} class={`${btnPrimary} w-full md:w-auto`}>
            Tải lên
          </a>
          <a href={`${tep(c)}/${f.id}/thu-muc`} class={`${btnSecondary} w-full md:w-auto`}>
            Tạo thư mục
          </a>
        </p>
      )}
      {canChange && (
        <p class="mt-3 flex flex-wrap items-center gap-x-5">
          <a href={`${tep(c)}/${f.id}/doi-ten`} class={asLink}>
            Đổi tên
          </a>
          <a href={`${tep(c)}/${f.id}/xoa`} class={asLink}>
            Xóa thư mục
          </a>
        </p>
      )}
      {notice && <div class="mt-4 md:max-w-xl">{notice}</div>}
      {items.length > 0 && <FolderList items={items} />}
      {files.length > 0 && <FileList files={files} href={(id) => `${tep(c)}/file/${id}`} />}
      {refresh === "failed" && (
        <p class="mt-4 text-base text-stone-700">
          Không cập nhật được từ Drive lúc này, đang hiện danh sách cũ.
        </p>
      )}
      {refresh !== "failed" && conn?.status === "ok" && f.refreshedAt && (
        <p class="mt-4 text-base text-stone-500">Cập nhật từ Drive lúc {hhmm(f.refreshedAt)}</p>
      )}
      {empty && (
        <div class={`${card} mt-5 md:max-w-xl`}>
          <p class="text-lg font-bold">Thư mục trống</p>
          <p class="mt-2">Chưa có tệp nào ở đây.</p>
        </div>
      )}
    </Layout>,
  );
});

const NAME_MAX = 200;

async function folderForNew(c: Ctx) {
  const id = parseId(c.req.param("folderId"));
  const u = c.var.unit;
  const f = id ? (await allFolders(u.tx)).find((r) => r.id === id) : undefined;
  if (!f || !canView(u.roles, infoOf(f, null))) return { err: notFound(c) } as const;
  if (!canCreateChild(infoOf(f, null)))
    return {
      err: c.html(
        <Layout title="Không tạo được" loggedIn>
          <PageTitle eyebrow={u.unitName}>Không tạo được thư mục</PageTitle>
          <p class="mt-3 mb-6 text-stone-700">
            Thư mục này do ứng dụng tự lập, không thêm thư mục con được.
          </p>
          <a href={`${tep(c)}/${f.id}`} class={`${btnSecondary} w-full md:w-auto`}>
            Về thư mục
          </a>
        </Layout>,
        403,
      ),
    } as const;
  return { f } as const;
}

const NewFolderForm = (p: {
  c: Ctx;
  f: FolderRow;
  chain: FolderRow[];
  value: string;
  error?: string;
}) => (
  <Layout title="Tạo thư mục" loggedIn>
    <PageTitle eyebrow={p.c.var.unit.unitName}>Tạo thư mục</PageTitle>
    <p class="mt-2 text-base text-stone-600">Trong: {p.chain.map((x) => x.name).join(" › ")}</p>
    <form method="post" action={`${tep(p.c)}/${p.f.id}/thu-muc`} class="md:max-w-xl" novalidate>
      <Field
        id="ten"
        label="Tên thư mục"
        hint={`Tối đa ${NAME_MAX} ký tự`}
        error={p.error ? `✕ ${p.error}` : undefined}
      >
        <input
          id="ten"
          name="ten"
          type="text"
          maxlength={NAME_MAX}
          value={p.value}
          autofocus
          aria-required="true"
          aria-invalid={p.error ? "true" : undefined}
          class={`${input} ${p.error ? "border-2 border-red-600" : ""}`}
        />
      </Field>
      <div class="mt-6 flex flex-wrap items-center justify-end gap-3">
        <a href={`${tep(p.c)}/${p.f.id}`} class={asLink}>
          Hủy
        </a>
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Tạo thư mục
        </button>
      </div>
    </form>
  </Layout>
);

export function chainOf(rows: FolderRow[], f: FolderRow): FolderRow[] {
  const chain: FolderRow[] = [];
  for (
    let x: FolderRow | undefined = f;
    x && chain.length < 20;
    x = rows.find((r) => r.id === x?.parentId)
  )
    chain.unshift(x);
  return chain;
}

driveFiles.get("/don-vi/:unit/tep/:folderId/thu-muc", async (c) => {
  const r = await folderForNew(c);
  if ("err" in r) return r.err;
  const rows = await allFolders(c.var.unit.tx);
  return c.html(<NewFolderForm c={c} f={r.f} chain={chainOf(rows, r.f)} value="" />);
});

driveFiles.post("/don-vi/:unit/tep/:folderId/thu-muc", async (c) => {
  const u = c.var.unit;
  const r = await folderForNew(c);
  if ("err" in r) return r.err;
  const parent = r.f;
  const conn = await connectionOf(c);
  if (conn?.status !== "ok")
    return c.html(
      <Layout title="Tạo thư mục" loggedIn>
        <PageTitle eyebrow={u.unitName}>Chưa tạo được thư mục</PageTitle>
        <p class="mt-3 mb-6 text-stone-700">Drive chưa kết nối. Xem trang Tệp để biết thêm.</p>
        <a href={`${tep(c)}/${parent.id}`} class={`${btnSecondary} w-full md:w-auto`}>
          Về thư mục
        </a>
      </Layout>,
      409,
    );
  const body = await c.req.parseBody();
  const raw = typeof body.ten === "string" ? body.ten : "";
  const again = async (error: string) =>
    c.html(
      <NewFolderForm
        c={c}
        f={parent}
        chain={chainOf(await allFolders(u.tx), parent)}
        value={raw.slice(0, NAME_MAX)}
        error={error}
      />,
      400,
    );
  const name = cleanFolderName(raw);
  if (!raw.trim()) return again("Nhập tên thư mục.");
  if (raw.trim().length > NAME_MAX) return again(`Tên dài tối đa ${NAME_MAX} ký tự.`);
  const key = (x: string) => x.normalize("NFC").toLocaleLowerCase("vi");
  const drive = driveOf(c, conn);
  try {
    // One at a time per unit: the check for a twin and the insert must not interleave.
    await u.tx.select().from(driveConnection).for("update");
    const rows = await allFolders(u.tx);
    const taken = [
      ...rows.filter((x) => x.parentId === parent.id).map((x) => x.name),
      ...(await systemChildren(c, parent.slot as Slot | null, parent)).map((x) => x.name),
    ];
    if (taken.some((t) => key(t) === key(name))) return again("Đã có thư mục tên này.");
    const driveId = await drive.ensureFolder(name, parent.driveId);
    await u.tx.insert(driveFolder).values({
      unitId: u.unitId,
      parentId: parent.id,
      subject: parent.subject,
      troopId: parent.troopId,
      memberId: parent.memberId,
      slot: null,
      name,
      driveId,
      driveParentId: parent.driveId,
      managerOnly: parent.managerOnly,
      createdBy: u.leader.id,
    });
    return c.redirect(`${tep(c)}/${parent.id}`, 303);
  } catch (e) {
    if (e instanceof DriveLost) {
      await markLost(c);
      return c.redirect(`${tep(c)}/${parent.id}`, 303);
    }
    if (e instanceof DriveError)
      return c.html(
        <Layout title="Tạo thư mục" loggedIn>
          <PageTitle eyebrow={u.unitName}>Chưa tạo được thư mục</PageTitle>
          <p class="mt-3 mb-6 text-stone-700">Drive chưa trả lời. Thử lại sau ít phút.</p>
          <a href={`${tep(c)}/${parent.id}`} class={`${btnSecondary} w-full md:w-auto`}>
            Về thư mục
          </a>
        </Layout>,
        502,
      );
    throw e;
  }
});

// ---- Upload (spec 013, ADR 0024): the browser sends the bytes to Google; we start the session and
// record the result. Nothing here ever receives file content.

type UploadTarget = { f: FolderRow } | { status: 403 | 404 };

async function uploadTarget(c: Ctx): Promise<UploadTarget> {
  const id = parseId(c.req.param("folderId"));
  const u = c.var.unit;
  const f = id ? (await allFolders(u.tx)).find((r) => r.id === id) : undefined;
  if (!f || !canView(u.roles, infoOf(f, null))) return { status: 404 };
  if (!canCreateChild(infoOf(f, null))) return { status: 403 };
  return { f };
}

const bad = (c: Ctx, error: string, status: 400 | 403 | 404 | 409 | 502, code?: string) =>
  c.json({ error, ...(code ? { code } : {}) }, status);

const DriveLostText = "Mất kết nối Drive. Người quản lý cần kết nối lại.";

driveFiles.get("/don-vi/:unit/tep/:folderId/tai-len", async (c) => {
  const u = c.var.unit;
  const t = await uploadTarget(c);
  if ("status" in t) return t.status === 404 ? notFound(c) : cannotHere(c, "Không tải lên được");
  const conn = await connectionOf(c);
  const rows = await allFolders(u.tx);
  const path = chainOf(rows, t.f)
    .map((x) => x.name)
    .join(" › ");
  const notice = conn?.status === "ok" ? null : stateNotice(c, conn?.status ?? null, configured(c));
  const back = `${tep(c)}/${t.f.id}`;
  return c.html(
    <Layout title="Tải lên" loggedIn>
      <PageTitle eyebrow="Tệp">Tải lên</PageTitle>
      {notice ? (
        <div class="mt-5 md:max-w-xl">{notice}</div>
      ) : (
        <div
          id="du"
          class="mt-5 md:max-w-xl"
          data-start={`${back}/bat-dau`}
          data-done={`${back}/xong`}
          data-back={back}
        >
          <section data-s="pick">
            <p class="font-semibold">Lưu vào</p>
            <p class="mt-1 rounded-xl border border-stone-300 bg-white px-4 py-3 break-words">
              {path}
            </p>
            <button type="button" data-act="pick" class={`${btnPrimary} mt-5 w-full md:w-auto`}>
              📁 Chọn file
            </button>
            <input id="du-file" type="file" hidden />
            <p class="mt-4 text-base text-stone-600">
              Ảnh và PDF scan được nén ngay trên máy trước khi tải lên. PDF chữ và file khác giữ
              nguyên.
            </p>
            <noscript>
              <p class="mt-4 text-red-700">Cần bật JavaScript để tải lên.</p>
            </noscript>
          </section>

          <section data-s="file" hidden>
            <p class="font-semibold">Lưu vào</p>
            <p class="mt-1 rounded-xl border border-stone-300 bg-white px-4 py-3 break-words">
              {path}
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
                Tải lên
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
                  <a href={`/don-vi/${u.unitId}/drive`} class={asLink}>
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
            <p class="text-lg font-bold">✓ Đã lưu lên Drive</p>
            <p class="mt-1 break-words text-stone-700">
              <span data-f="done-name" /> · {path}
            </p>
            <div class="mt-5 flex flex-col gap-3 md:flex-row">
              <button type="button" data-act="more" class={`${btnPrimary} w-full md:w-auto`}>
                Tải thêm file
              </button>
              <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
                Về thư mục
              </a>
            </div>
          </section>
          <script type="module" src="/drive-upload.js" />
        </div>
      )}
    </Layout>,
  );
});

function cannotHere(c: Ctx, title: string) {
  return c.html(
    <Layout title={title} loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>{title}</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">
        Thư mục này do ứng dụng tự lập, không tải lên được. Vào thư mục con rồi tải lên.
      </p>
      <a href={tep(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về trang Tệp
      </a>
    </Layout>,
    403,
  );
}

/** Google lets this origin upload to the session we start, so it must be ours. */
const ownOrigin = (c: Ctx) => {
  const o = c.req.header("origin");
  return o && o === new URL(c.req.url).origin ? o : null;
};

async function readJson(c: Ctx): Promise<Record<string, unknown> | null> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A Drive failure as the browser gets it: 409 with a code when the connection is gone. */
export async function driveFailure(c: Ctx, e: unknown) {
  if (e instanceof DriveLost) {
    await markLost(c);
    return bad(c, DriveLostText, 409, "lost");
  }
  if (e instanceof DriveError) return bad(c, e.message, 502, e.kind);
  throw e;
}

type Conn = NonNullable<Awaited<ReturnType<typeof connectionOf>>>;

/**
 * Starts the browser's resumable upload into `f`. The caller has already decided the person may.
 * `fixed`: the name and type are ours (the backup), not the browser's.
 */
export async function startUploadIn(
  c: Ctx,
  f: FolderRow,
  fixed?: { name: string; mime: string },
): Promise<Response> {
  const origin = ownOrigin(c);
  if (!origin) return bad(c, "Yêu cầu không hợp lệ.", 400);
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return bad(c, "Drive chưa kết nối.", 409, "not_connected");
  const b = await readJson(c);
  if (!b) return bad(c, "Yêu cầu không hợp lệ.", 400);
  if (!fixed && (typeof b.name !== "string" || !b.name.trim()))
    return bad(c, "Thiếu tên file.", 400);
  if (typeof b.size !== "number" || !Number.isSafeInteger(b.size) || b.size < 1)
    return bad(c, "File trống, không tải lên được.", 400);
  try {
    const sessionUrl = await driveOf(c, conn as Conn).startUpload({
      name: fixed ? fixed.name : cleanFileName(b.name as string),
      mime: fixed ? fixed.mime : safeMime(b.mime),
      size: b.size,
      parent: f.driveId,
      origin,
    });
    return c.json({ sessionUrl });
  } catch (e) {
    return driveFailure(c, e);
  }
}

/** Records what the browser says it finished, from what Drive says is there. Twice is once. */
export async function finishUploadIn(c: Ctx, f: FolderRow): Promise<Response> {
  const u = c.var.unit;
  const conn = await connectionOf(c);
  if (conn?.status !== "ok") return bad(c, "Drive chưa kết nối.", 409, "not_connected");
  const b = await readJson(c);
  if (!b || typeof b.driveId !== "string" || !b.driveId || b.driveId.length > 200)
    return bad(c, "Yêu cầu không hợp lệ.", 400);
  try {
    const meta = await driveOf(c, conn as Conn).verifyFile(b.driveId, f.driveId);
    if (!meta) return bad(c, "Drive chưa nhận đủ file. Thử tải lên lại.", 400);
    await u.tx
      .insert(driveFile)
      .values({
        unitId: u.unitId,
        folderId: f.id,
        driveId: meta.id,
        name: cleanFileName(meta.name),
        mime: safeMime(meta.mimeType),
        size: meta.size,
        uploadedBy: u.leader.id,
      })
      .onConflictDoNothing();
    return c.json({ ok: true, name: cleanFileName(meta.name), driveId: meta.id });
  } catch (e) {
    return driveFailure(c, e);
  }
}

const refuse = (c: Ctx, status: 403 | 404) =>
  bad(c, status === 404 ? "Không có thư mục này." : "Thư mục này không tải lên được.", status);

driveFiles.post("/don-vi/:unit/tep/:folderId/bat-dau", async (c) => {
  const t = await uploadTarget(c);
  return "status" in t ? refuse(c, t.status) : startUploadIn(c, t.f);
});

driveFiles.post("/don-vi/:unit/tep/:folderId/xong", async (c) => {
  const t = await uploadTarget(c);
  return "status" in t ? refuse(c, t.status) : finishUploadIn(c, t.f);
});
