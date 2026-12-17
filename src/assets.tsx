import { and, eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { aiTouched } from "./ai-touch";
import {
  ASSET_KINDS,
  type AssetErrors,
  type AssetValues,
  filterAssets,
  groupAssets,
  kindLabel,
  parseAssetForm,
  parseQuantity,
} from "./asset-rules";
import { insertAsset, saveQuantity, updateAsset } from "./asset-write";
import { asset, member, troop } from "./db/schema";
import { parseId } from "./ids";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  linkBtn,
  lozenge,
  notice,
  noticeOk,
  PageTitle,
} from "./layout";
import { canEditAsset } from "./member-access";
import { matchesQuery } from "./member-rules";
import type { UnitEnv } from "./unit";

// Khí mãnh (spec 011, plan 011, ADR 0021). Every Huynh trưởng of the unit may view; adding,
// editing and deleting follow `canEditAsset` (managers: all; in charge of a Đoàn: that Đoàn's).
// The list shows one Thuộc về at a time (tab), grouped by Loại, sorted by name. Phone: cards;
// desktop: a table whose cells are edited in place and saved with one button.

type Ctx = Context<UnitEnv>;
export const assetRoutes = new Hono<UnitEnv>();

const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const list = (c: Ctx) => `${base(c)}/khi-manh`;
const clean = (s: unknown) => (typeof s === "string" ? s : "");

type Row = typeof asset.$inferSelect & { savedByName: string | null };
type Troop = { id: number; name: string };

const when = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
const who = (r: Row) => `Sửa lần cuối: ${r.savedByName ?? "(người đã xóa)"} · ${when(r.savedAt)}`;

async function loadTroops(c: Ctx): Promise<Troop[]> {
  return (await c.var.unit.tx.select({ id: troop.id, name: troop.name }).from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
}
async function loadAssets(c: Ctx, where?: ReturnType<typeof eq>): Promise<Row[]> {
  const rows = await c.var.unit.tx
    .select({ a: asset, by: member.fullName })
    .from(asset)
    .leftJoin(member, and(eq(member.unitId, asset.unitId), eq(member.id, asset.savedBy)))
    .where(where);
  return rows.map((r) => ({ ...r.a, savedByName: r.by }));
}

const canEditAny = (c: Ctx) => {
  const r = c.var.unit.roles;
  return r.isManager || r.troopsInCharge.length > 0;
};
/** The Thuộc về this person may write: Cả đơn vị (managers) and the Đoàn they may edit. */
const writable = (c: Ctx, troops: Troop[]) => [
  ...(canEditAsset(c.var.unit.roles, null)
    ? [{ id: null as number | null, name: "Cả đơn vị" }]
    : []),
  ...troops.filter((t) => canEditAsset(c.var.unit.roles, t.id)),
];

const Page = (p: { c: Ctx; title: string; wide?: boolean; ai?: boolean; children?: unknown }) => (
  <Layout title={p.title} loggedIn wide={p.wide}>
    <PageTitle eyebrow={p.c.var.unit.unitName} ai={p.ai}>
      {p.title}
    </PageTitle>
    {p.children as never}
  </Layout>
);
const missing = (c: Ctx) =>
  c.html(
    <Page c={c} title="Không tìm thấy">
      <p class="mt-3 mb-6 text-stone-700">Không có khí mãnh này trong đơn vị.</p>
      <a href={list(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về danh sách khí mãnh
      </a>
    </Page>,
    404,
  );
const forbidden = (c: Ctx) =>
  c.html(
    <Page c={c} title="Bạn không có quyền làm việc này">
      <p class="mt-3 text-stone-600">
        Khí mãnh của cả đơn vị do Thường vụ, Quản trị viên sửa; khí mãnh của một Đoàn do Huynh
        trưởng phụ trách Đoàn đó sửa. Hãy nhờ một trong số họ.
      </p>
      <a href={list(c)} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại
      </a>
    </Page>,
    403,
  );

const Err = (p: { children?: string }) =>
  p.children ? (
    <p role="alert" class="mt-1 text-base text-red-700">
      {p.children}
    </p>
  ) : null;

const ONE_YEAR = 60 * 60 * 24 * 365;
type TabScope = "all" | number | null;

const tabHref = (c: Ctx, tab: TabScope, q: string, dang?: "ds" | "bang") => {
  const p = new URLSearchParams();
  if (tab === "all") p.set("doan", "tong-hop");
  else if (tab !== null) p.set("doan", String(tab));
  if (q) p.set("q", q);
  if (dang) p.set("dang", dang);
  const s = p.toString();
  return s ? `${list(c)}?${s}` : list(c);
};

const ViewIcon = (p: { d: string }) => (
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

const VIEW_ICON = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
};

type Over = Map<number, { f: Record<string, string>; e: AssetErrors }>;

const ListPage = (p: {
  c: Ctx;
  troops: Troop[];
  rows: Row[];
  tab: TabScope;
  q: string;
  view: "ds" | "bang";
  saved?: number;
  over?: Over;
}) => {
  const { c, troops, rows, tab, q, view } = p;
  const roles = c.var.unit.roles;
  const troopNameById = new Map(troops.map((t) => [t.id, t.name]));
  const ownerName = (id: number | null) =>
    id === null ? "Cả đơn vị" : (troopNameById.get(id) ?? "Đoàn");
  const filteredRows =
    tab === "all"
      ? rows.filter(
          (r) =>
            !q ||
            matchesQuery(q, r.name, r.location, r.note, kindLabel(r.kind), ownerName(r.troopId)),
        )
      : filterAssets(rows, { troop: tab, q });
  const shown = groupAssets(filteredRows);
  const count = (id: TabScope) =>
    id === "all" ? rows.length : rows.filter((r) => r.troopId === id).length;
  const tabs: { id: TabScope; name: string }[] = [
    { id: null, name: "Cả đơn vị" },
    { id: "all", name: "Tổng hợp" },
    ...troops.map((t) => ({ id: t.id as TabScope, name: t.name })),
  ];
  const canAdd = writable(c, troops).length > 0;
  const editable = tab !== "all" && canEditAsset(roles, tab);
  const here = tabHref(c, tab, q);
  const addHref = `${list(c)}/them${typeof tab === "number" ? `?doan=${tab}` : ""}`;
  const errCount = p.over ? [...p.over.values()].filter((o) => Object.keys(o.e).length).length : 0;
  const toggleBtn = (label: string, key: "ds" | "bang", d: string) => (
    <a
      href={tabHref(c, tab, q, key)}
      aria-label={label}
      title={label}
      aria-current={view === key ? "true" : undefined}
      class={`inline-flex size-12 items-center justify-center ${
        view === key ? "bg-brand-700 text-white" : "bg-white text-stone-700 hover:bg-stone-50"
      }`}
    >
      <ViewIcon d={d} />
    </a>
  );
  const cardsEl = (
    <div>
      {shown.map((g) => (
        <section>
          <h2 class="mt-6 text-lg font-bold text-stone-700">
            {g.label} <span class="font-normal text-stone-500">({g.rows.length})</span>
          </h2>
          {g.rows.map((r) => (
            <Card
              c={c}
              r={r}
              editable={tab === "all" ? canEditAsset(roles, r.troopId) : editable}
              here={here}
              owner={
                tab === "all"
                  ? { label: ownerName(r.troopId), href: tabHref(c, r.troopId, "") }
                  : undefined
              }
            />
          ))}
        </section>
      ))}
    </div>
  );
  return (
    <Page c={c} title="Khí mãnh" wide={view === "bang"}>
      {p.saved !== undefined && (
        <p role="status" class={`${noticeOk} mt-4`}>
          {p.saved > 0 ? `Đã lưu ${p.saved} khí mãnh.` : "Không có gì thay đổi."}
        </p>
      )}
      <nav aria-label="Thuộc về" class="mt-4 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <a
            href={tabHref(c, t.id, q)}
            aria-current={t.id === tab ? "page" : undefined}
            class={`inline-flex min-h-12 flex-none items-center rounded-full border px-4 font-semibold whitespace-nowrap ${
              t.id === tab
                ? "border-brand-700 bg-brand-100 text-brand-800"
                : "border-stone-300 text-stone-800 hover:bg-stone-50"
            }`}
          >
            {t.name} ({count(t.id)})
          </a>
        ))}
      </nav>
      <div class="mt-3 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <form
          method="get"
          action={list(c)}
          class="flex flex-wrap items-center gap-2 md:min-w-0 md:flex-1"
        >
          {tab === "all" ? (
            <input type="hidden" name="doan" value="tong-hop" />
          ) : tab !== null ? (
            <input type="hidden" name="doan" value={tab} />
          ) : null}
          <input
            type="search"
            name="q"
            value={q}
            aria-label={tab === "all" ? "Tìm theo tên, vị trí hoặc thuộc về" : "Tìm theo tên"}
            placeholder={tab === "all" ? "Tìm theo tên, vị trí, thuộc về" : "Tìm theo tên"}
            class="min-h-12 w-full basis-full rounded-xl border border-stone-300 bg-white px-4 text-base sm:basis-48 sm:flex-1"
          />
          <button type="submit" class={`${btnSecondary} flex-none whitespace-nowrap`}>
            Tìm
          </button>
        </form>
        <div class="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Cách xem"
            class="hidden flex-none overflow-hidden rounded-xl border border-stone-300 md:inline-flex"
          >
            {toggleBtn("Dạng danh sách", "ds", VIEW_ICON.list)}
            {toggleBtn("Dạng bảng", "bang", VIEW_ICON.table)}
          </nav>
          {canAdd && (
            <a href={addHref} class={`${btnPrimary} w-full md:w-auto`}>
              Thêm khí mãnh
            </a>
          )}
        </div>
      </div>

      {errCount > 0 && (
        <p role="alert" class={`${notice} mt-4`}>
          Chưa lưu: {errCount} dòng có ô chưa đúng. Sửa các ô đỏ rồi lưu lại.
        </p>
      )}

      {shown.length === 0 ? (
        <div class="mt-8 text-center text-stone-700">
          {rows.length === 0 ? (
            <>
              <p class="font-semibold">Chưa có khí mãnh nào.</p>
              <p class="mt-1">
                {canAdd
                  ? "Ghi lại đơn vị có gì, bao nhiêu, cất ở đâu."
                  : "Thường vụ hoặc Huynh trưởng phụ trách sẽ thêm."}
              </p>
            </>
          ) : q ? (
            <>
              <p>Không có khí mãnh khớp “{q}”.</p>
              <a href={tabHref(c, tab, "")} class={`${btnSecondary} mt-3`}>
                Xóa tìm kiếm
              </a>
            </>
          ) : (
            <p>Chưa có khí mãnh nào ở đây.</p>
          )}
        </div>
      ) : (
        <>
          {tab === "all" ? (
            <p class="mt-3 text-base text-stone-600">
              Tổng hợp toàn bộ khí mãnh của Cả đơn vị và các Đoàn. Chọn mục Thuộc về để sửa hàng
              loạt hoặc bấm Sửa ở từng dòng.
            </p>
          ) : (
            !editable && (
              <p class="mt-3 text-base text-stone-600">
                Bạn chỉ xem được mục này.{" "}
                {tab === null
                  ? "Khí mãnh của cả đơn vị do Thường vụ, Quản trị viên sửa."
                  : "Khí mãnh của Đoàn do Huynh trưởng phụ trách Đoàn đó, Thường vụ hoặc Quản trị viên sửa."}
              </p>
            )
          )}
          <div class="md:hidden">{cardsEl}</div>
          <div class="hidden md:block">
            {view === "ds" ? (
              cardsEl
            ) : tab === "all" ? (
              <OverviewTable c={c} groups={shown} ownerName={ownerName} />
            ) : (
              <Sheet c={c} groups={shown} editable={editable} tab={tab} q={q} over={p.over} />
            )}
          </div>
        </>
      )}
    </Page>
  );
};

const Card = (p: {
  c: Ctx;
  r: Row;
  editable: boolean;
  here: string;
  owner?: { label: string; href: string };
}) => {
  const { c, r } = p;
  return (
    <div class="mt-2 rounded-xl border border-stone-200 p-3">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h3 class="text-lg font-bold break-words">{r.name}</h3>
          {p.owner && (
            <a
              href={p.owner.href}
              class={`${lozenge} mt-1 inline-flex min-h-12 items-center hover:bg-brand-200`}
            >
              Thuộc về: {p.owner.label}
            </a>
          )}
        </div>
        {p.editable && (
          <a href={`${list(c)}/${r.id}`} class={`${linkBtn} -mt-2 -mr-2 flex-none`}>
            Sửa
          </a>
        )}
      </div>
      {(r.location || r.note) && (
        <p class="text-stone-600">
          {[r.location && `Vị trí: ${r.location}`, r.note].filter(Boolean).join(" · ")}
        </p>
      )}
      {p.editable ? (
        <form
          method="post"
          action={`${list(c)}/${r.id}/so-luong`}
          class="mt-2 flex items-center gap-1"
        >
          <button type="submit" hidden tabindex={-1} aria-label="Lưu số lượng" />
          <button
            type="submit"
            formaction={`${list(c)}/${r.id}/so-luong?buoc=-1`}
            aria-label={`Giảm ${r.name}`}
            disabled={r.quantity === 0}
            class={`${btnSecondary} w-12 px-0 disabled:opacity-40`}
          >
            −
          </button>
          <input
            type="text"
            inputmode="numeric"
            name="so_luong"
            value={r.quantity}
            aria-label={`Số lượng ${r.name}`}
            class={`${input} mt-0 w-20 text-center`}
          />
          <button
            type="submit"
            formaction={`${list(c)}/${r.id}/so-luong?buoc=1`}
            aria-label={`Tăng ${r.name}`}
            class={`${btnSecondary} w-12 px-0`}
          >
            +
          </button>
        </form>
      ) : (
        <p class="mt-2 font-semibold">Số lượng: {r.quantity}</p>
      )}
    </div>
  );
};

const OverviewTable = (p: {
  c: Ctx;
  groups: ReturnType<typeof groupAssets<Row>>;
  ownerName: (id: number | null) => string;
}) => {
  const { c } = p;
  const roles = c.var.unit.roles;
  return (
    <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
      <table class="w-full min-w-[48rem] border-collapse text-left text-base">
        <thead>
          <tr class="border-b border-stone-200 bg-stone-50 text-base text-stone-700">
            <th class="min-w-48 px-3 py-3 font-semibold">Tên</th>
            <th class="min-w-40 px-3 py-3 font-semibold">Thuộc về</th>
            <th class="w-28 px-3 py-3 text-right font-semibold">Số lượng</th>
            <th class="min-w-36 px-3 py-3 font-semibold">Vị trí</th>
            <th class="min-w-44 px-3 py-3 font-semibold">Ghi chú</th>
            <th class="w-24 px-3 py-3 text-right font-semibold">
              <span class="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-200">
          {p.groups.flatMap((g) => [
            <tr class="bg-stone-100">
              <th colspan={6} class="px-3 py-2 text-left text-base font-bold text-stone-800">
                {g.label} <span class="font-normal text-stone-600">({g.rows.length})</span>
              </th>
            </tr>,
            ...g.rows.map((r) => {
              const rowEditable = canEditAsset(roles, r.troopId);
              return (
                <tr title={who(r)} class="hover:bg-stone-50/70">
                  <td class="px-3 py-2 font-semibold text-stone-900 break-words">{r.name}</td>
                  <td class="px-3 py-2 whitespace-nowrap">
                    <a
                      href={tabHref(c, r.troopId, "")}
                      class={`${lozenge} inline-flex min-h-12 items-center hover:bg-brand-200`}
                    >
                      {p.ownerName(r.troopId)}
                    </a>
                  </td>
                  <td class="px-3 py-2 text-right font-semibold tabular-nums">{r.quantity}</td>
                  <td class="px-3 py-2 text-stone-700 break-words">{r.location || "—"}</td>
                  <td class="px-3 py-2 text-stone-600 break-words">{r.note || "—"}</td>
                  <td class="px-3 py-2 text-right whitespace-nowrap">
                    {rowEditable && (
                      <a href={`${list(c)}/${r.id}`} class={linkBtn}>
                        Sửa
                      </a>
                    )}
                  </td>
                </tr>
              );
            }),
          ])}
        </tbody>
      </table>
    </div>
  );
};

const cell = "border border-stone-200 p-0.5 align-middle";
const cellInput =
  "block min-h-12 w-full rounded border border-transparent bg-transparent px-2 text-base focus:border-brand-700 focus:bg-brand-50";

const Sheet = (p: {
  c: Ctx;
  groups: ReturnType<typeof groupAssets<Row>>;
  editable: boolean;
  tab: number | null;
  q: string;
  over?: Over;
}) => {
  const { c } = p;
  return (
    <form method="post" action={`${list(c)}/luu`} class="mt-3">
      {p.tab !== null && <input type="hidden" name="doan" value={p.tab} />}
      <input type="hidden" name="q" value={p.q} />
      <div class="overflow-x-auto">
        <table class="w-full border-collapse border border-stone-300">
          <thead>
            <tr class="bg-stone-50 text-left text-base text-stone-600">
              <th class="min-w-48 border border-stone-200 p-2">Tên</th>
              <th class="min-w-48 border border-stone-200 p-2">Loại</th>
              <th class="border border-stone-200 p-2 text-right">Số lượng</th>
              <th class="min-w-40 border border-stone-200 p-2">Vị trí</th>
              <th class="min-w-48 border border-stone-200 p-2">Ghi chú</th>
              <th class="border border-stone-200 p-2">
                <span class="sr-only">Xóa</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {p.groups.flatMap((g) => [
              <tr class="bg-stone-100">
                <th colspan={6} scope="colgroup" class="border border-stone-200 p-2 text-left">
                  {g.label} <span class="font-normal text-stone-500">({g.rows.length})</span>
                </th>
              </tr>,
              ...g.rows.map((r) => {
                const o = p.over?.get(r.id);
                const v = (k: string, d: string) => o?.f[k] ?? d;
                const e = o?.e ?? {};
                const bad = (k: keyof AssetErrors) => (e[k] ? "border-2 border-red-600" : "");
                return (
                  <tr title={who(r)}>
                    {p.editable ? (
                      <>
                        <td class={cell}>
                          <input
                            name={`ten_${r.id}`}
                            value={v("ten", r.name)}
                            aria-label="Tên"
                            class={`${cellInput} ${bad("name")}`}
                          />
                          <Err>{e.name}</Err>
                        </td>
                        <td class={cell}>
                          <select name={`loai_${r.id}`} aria-label="Loại" class={cellInput}>
                            {ASSET_KINDS.map((k) => (
                              <option value={k.code} selected={v("loai", r.kind) === k.code}>
                                {k.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td class={cell}>
                          <input
                            name={`so_luong_${r.id}`}
                            value={v("so_luong", String(r.quantity))}
                            inputmode="numeric"
                            aria-label="Số lượng"
                            class={`${cellInput} w-24 text-right ${bad("quantity")}`}
                          />
                          <Err>{e.quantity}</Err>
                        </td>
                        <td class={cell}>
                          <input
                            name={`vi_tri_${r.id}`}
                            value={v("vi_tri", r.location ?? "")}
                            aria-label="Vị trí"
                            class={`${cellInput} ${bad("location")}`}
                          />
                          <Err>{e.location}</Err>
                        </td>
                        <td class={cell}>
                          <input
                            name={`ghi_chu_${r.id}`}
                            value={v("ghi_chu", r.note ?? "")}
                            aria-label="Ghi chú"
                            class={`${cellInput} ${bad("note")}`}
                          />
                          <Err>{e.note}</Err>
                        </td>
                      </>
                    ) : (
                      <>
                        <td class="border border-stone-200 p-2 font-semibold">{r.name}</td>
                        <td class="border border-stone-200 p-2">{kindLabel(r.kind)}</td>
                        <td class="border border-stone-200 p-2 text-right">{r.quantity}</td>
                        <td class="border border-stone-200 p-2">{r.location}</td>
                        <td class="border border-stone-200 p-2">{r.note}</td>
                      </>
                    )}
                    <td class="border border-stone-200 p-0.5">
                      {p.editable && (
                        <a href={`${list(c)}/${r.id}/xoa`} class={linkBtn}>
                          Xóa
                        </a>
                      )}
                    </td>
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      </div>
      {p.editable && (
        <div class="mt-4 flex gap-3">
          <button type="submit" class={btnPrimary}>
            Lưu
          </button>
          <a href={tabHref(c, p.tab, p.q)} class={btnSecondary}>
            Hủy thay đổi
          </a>
        </div>
      )}
    </form>
  );
};

// ---- list ----

function tabOf(troops: Troop[], v: unknown): TabScope {
  const s = clean(v);
  if (s === "tong-hop") return "all";
  const id = parseId(s);
  return id && troops.some((t) => t.id === id) ? id : null;
}

assetRoutes.get("/don-vi/:unit/khi-manh", async (c) => {
  const troops = await loadTroops(c);
  const tab = tabOf(troops, c.req.query("doan"));
  const saved = c.req.query("da-luu");
  const picked = c.req.query("dang");
  if (picked === "bang" || picked === "ds") {
    setCookie(c, "km-dang", picked, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  }
  const view = (picked ?? getCookie(c, "km-dang")) === "ds" ? "ds" : "bang";
  return c.html(
    <ListPage
      c={c}
      troops={troops}
      rows={await loadAssets(c)}
      tab={tab}
      q={clean(c.req.query("q")).slice(0, 100)}
      view={view}
      saved={saved !== undefined && /^\d{1,6}$/.test(saved) ? Number(saved) : undefined}
    />,
  );
});

// Save every changed row of the table in one go. A Thuộc về never changes here (use Sửa).
assetRoutes.post("/don-vi/:unit/khi-manh/luu", async (c) => {
  if (!canEditAny(c)) return forbidden(c);
  const body = await c.req.parseBody();
  const troops = await loadTroops(c);
  const rawTab = tabOf(troops, body.doan);
  const tab = rawTab === "all" ? null : rawTab;
  const q = clean(body.q).slice(0, 100);
  const ids = Object.keys(body)
    .map((k) => /^ten_(\d{1,9})$/.exec(k)?.[1])
    .filter((x): x is string => !!x)
    .map(Number);
  if (ids.length > 1000) return forbidden(c);
  const found = ids.length ? await loadAssets(c, inArray(asset.id, ids)) : [];
  if (found.length !== ids.length) return missing(c);
  if (found.some((r) => !canEditAsset(c.var.unit.roles, r.troopId))) return forbidden(c);
  const over: Over = new Map();
  const changes: { r: Row; v: AssetValues }[] = [];
  for (const r of found) {
    const f = {
      ten: clean(body[`ten_${r.id}`]),
      loai: clean(body[`loai_${r.id}`]),
      so_luong: clean(body[`so_luong_${r.id}`]),
      vi_tri: clean(body[`vi_tri_${r.id}`]),
      ghi_chu: clean(body[`ghi_chu_${r.id}`]),
    };
    const parsed = parseAssetForm(
      { ...f, thuoc_ve: r.troopId === null ? "" : String(r.troopId) },
      r.troopId === null ? [] : [r.troopId],
    );
    if (!parsed.ok) {
      over.set(r.id, { f, e: parsed.errors });
      continue;
    }
    const v = parsed.values;
    if (
      v.name !== r.name ||
      v.kind !== r.kind ||
      v.quantity !== r.quantity ||
      v.location !== r.location ||
      v.note !== r.note
    )
      changes.push({ r, v });
  }
  if (over.size > 0) {
    // Show what was typed for every row that was posted, not only the wrong ones.
    for (const r of found)
      if (!over.has(r.id))
        over.set(r.id, {
          f: {
            ten: clean(body[`ten_${r.id}`]),
            loai: clean(body[`loai_${r.id}`]),
            so_luong: clean(body[`so_luong_${r.id}`]),
            vi_tri: clean(body[`vi_tri_${r.id}`]),
            ghi_chu: clean(body[`ghi_chu_${r.id}`]),
          },
          e: {},
        });
    return c.html(
      <ListPage
        c={c}
        troops={troops}
        rows={await loadAssets(c)}
        tab={tab}
        q={q}
        view="bang"
        over={over}
      />,
      400,
    );
  }
  const tx = c.var.unit.tx;
  for (const { r, v } of changes)
    await tx
      .update(asset)
      .set({
        name: v.name,
        kind: v.kind,
        quantity: v.quantity,
        location: v.location,
        note: v.note,
        savedBy: c.var.unit.leader.id,
        savedAt: new Date(),
      })
      .where(eq(asset.id, r.id));
  const dest = new URL(tabHref(c, tab, q), "http://x");
  dest.searchParams.set("da-luu", String(changes.length));
  return c.redirect(`${dest.pathname}${dest.search}`, 303);
});

// ---- add / edit ----

const FormPage = (p: {
  c: Ctx;
  title: string;
  action: string;
  options: { id: number | null; name: string }[];
  f: Record<string, string>;
  e: AssetErrors;
  back: string;
  extra?: unknown;
  ai?: boolean;
}) => (
  <Page c={p.c} title={p.title} ai={p.ai}>
    <form method="post" action={p.action} novalidate>
      <Field id="ten" label="Tên" error={p.e.name}>
        <input
          id="ten"
          name="ten"
          value={p.f.ten}
          class={`${input} ${p.e.name ? "border-2 border-red-600" : ""}`}
          aria-invalid={p.e.name ? "true" : undefined}
        />
      </Field>
      <Field
        id="thuoc_ve"
        label="Thuộc về"
        error={p.e.troop}
        hint={
          p.options.some((o) => o.id === null)
            ? undefined
            : "Bạn chỉ ghi được khí mãnh của Đoàn mình phụ trách."
        }
      >
        <select id="thuoc_ve" name="thuoc_ve" class={input}>
          {p.options.map((o) => (
            <option value={o.id ?? ""} selected={p.f.thuoc_ve === String(o.id ?? "")}>
              {o.name}
            </option>
          ))}
        </select>
      </Field>
      <Field id="loai" label="Loại" error={p.e.kind}>
        <select id="loai" name="loai" class={input}>
          {ASSET_KINDS.map((k) => (
            <option value={k.code} selected={p.f.loai === k.code}>
              {k.label}
            </option>
          ))}
        </select>
      </Field>
      <Field id="so_luong" label="Số lượng" error={p.e.quantity}>
        <input
          id="so_luong"
          name="so_luong"
          value={p.f.so_luong}
          inputmode="numeric"
          class={`${input} ${p.e.quantity ? "border-2 border-red-600" : ""}`}
          aria-invalid={p.e.quantity ? "true" : undefined}
        />
      </Field>
      <Field id="vi_tri" label="Vị trí (không bắt buộc)" error={p.e.location}>
        <input id="vi_tri" name="vi_tri" value={p.f.vi_tri} class={input} />
      </Field>
      <Field
        id="ghi_chu"
        label="Ghi chú (không bắt buộc)"
        hint="Hỏng, mất thì ghi lý do ở đây. Không ghi thông tin cá nhân."
        error={p.e.note}
      >
        <textarea id="ghi_chu" name="ghi_chu" rows={3} class={`${input} py-3`}>
          {p.f.ghi_chu}
        </textarea>
      </Field>
      <div class="mt-6 flex gap-3">
        <button type="submit" class={`${btnPrimary} flex-1 md:flex-none`}>
          Lưu
        </button>
        <a href={p.back} class={`${btnSecondary} flex-1 md:flex-none`}>
          Hủy
        </a>
      </div>
    </form>
    {p.extra as never}
  </Page>
);

const fieldsOf = (body: Record<string, unknown>) => ({
  ten: clean(body.ten),
  thuoc_ve: clean(body.thuoc_ve),
  loai: clean(body.loai),
  so_luong: clean(body.so_luong),
  vi_tri: clean(body.vi_tri),
  ghi_chu: clean(body.ghi_chu),
});

assetRoutes.get("/don-vi/:unit/khi-manh/them", async (c) => {
  if (!canEditAny(c)) return forbidden(c);
  const troops = await loadTroops(c);
  const options = writable(c, troops);
  const want = tabOf(troops, c.req.query("doan"));
  const thuocVe =
    want !== "all" && options.some((o) => o.id === want) ? want : (options[0]?.id ?? null);
  return c.html(
    <FormPage
      c={c}
      title="Thêm khí mãnh"
      action={`${list(c)}/them`}
      options={options}
      f={{
        ten: "",
        thuoc_ve: String(thuocVe ?? ""),
        loai: "ritual",
        so_luong: "1",
        vi_tri: "",
        ghi_chu: "",
      }}
      e={{}}
      back={tabHref(c, thuocVe, "")}
    />,
  );
});

assetRoutes.post("/don-vi/:unit/khi-manh/them", async (c) => {
  if (!canEditAny(c)) return forbidden(c);
  const body = await c.req.parseBody();
  const troops = await loadTroops(c);
  const options = writable(c, troops);
  const parsed = parseAssetForm(
    body,
    troops.map((t) => t.id),
  );
  if (parsed.ok && !canEditAsset(c.var.unit.roles, parsed.values.troopId)) return forbidden(c);
  if (!parsed.ok)
    return c.html(
      <FormPage
        c={c}
        title="Thêm khí mãnh"
        action={`${list(c)}/them`}
        options={options}
        f={fieldsOf(body)}
        e={parsed.errors}
        back={list(c)}
      />,
      400,
    );
  const v = parsed.values;
  await insertAsset(c.var.unit.tx, c.var.unit.unitId, c.var.unit.leader.id, v);
  return c.redirect(tabHref(c, v.troopId, ""), 303);
});

async function findAsset(c: Ctx): Promise<Row | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await loadAssets(c, eq(asset.id, id)))[0];
}

assetRoutes.get("/don-vi/:unit/khi-manh/:id", async (c) => {
  if (!canEditAny(c)) return forbidden(c); // before anything is read: nothing to learn
  const r = await findAsset(c);
  if (!r) return missing(c);
  if (!canEditAsset(c.var.unit.roles, r.troopId)) return forbidden(c);
  const troops = await loadTroops(c);
  return c.html(
    <FormPage
      c={c}
      title="Sửa khí mãnh"
      ai={await aiTouched(c.var.unit.tx, "asset", r.id)}
      action={`${list(c)}/${r.id}`}
      options={writable(c, troops)}
      f={{
        ten: r.name,
        thuoc_ve: String(r.troopId ?? ""),
        loai: r.kind,
        so_luong: String(r.quantity),
        vi_tri: r.location ?? "",
        ghi_chu: r.note ?? "",
      }}
      e={{}}
      back={tabHref(c, r.troopId, "")}
      extra={
        <>
          <p class="mt-4 text-sm text-stone-500">{who(r)}</p>
          <a href={`${list(c)}/${r.id}/xoa`} class={`${linkBtn} mt-4 text-red-700`}>
            Xóa khí mãnh
          </a>
        </>
      }
    />,
  );
});

assetRoutes.post("/don-vi/:unit/khi-manh/:id", async (c) => {
  if (!canEditAny(c)) return forbidden(c); // before anything is read: nothing to learn
  const r = await findAsset(c);
  if (!r) return missing(c);
  if (!canEditAsset(c.var.unit.roles, r.troopId)) return forbidden(c);
  const body = await c.req.parseBody();
  const troops = await loadTroops(c);
  const parsed = parseAssetForm(
    body,
    troops.map((t) => t.id),
  );
  if (!parsed.ok)
    return c.html(
      <FormPage
        c={c}
        title="Sửa khí mãnh"
        action={`${list(c)}/${r.id}`}
        options={writable(c, troops)}
        f={fieldsOf(body)}
        e={parsed.errors}
        back={tabHref(c, r.troopId, "")}
      />,
      400,
    );
  const v = parsed.values;
  if (!canEditAsset(c.var.unit.roles, v.troopId)) return forbidden(c); // moving into a Thuộc về they may not write
  await updateAsset(c.var.unit.tx, r.id, c.var.unit.leader.id, v);
  return c.redirect(tabHref(c, v.troopId, ""), 303);
});

// ---- quantity in place (cards) ----

assetRoutes.post("/don-vi/:unit/khi-manh/:id/so-luong", async (c) => {
  if (!canEditAny(c)) return forbidden(c); // before anything is read: nothing to learn
  const r = await findAsset(c);
  if (!r) return missing(c);
  if (!canEditAsset(c.var.unit.roles, r.troopId)) return forbidden(c);
  const body = await c.req.parseBody();
  const step = c.req.query("buoc");
  const next =
    step === "1" || step === "-1"
      ? Math.max(0, r.quantity + Number(step))
      : parseQuantity(body.so_luong);
  if (next === undefined || next > 1_000_000) return c.redirect(tabHref(c, r.troopId, ""), 303);
  await saveQuantity(c.var.unit.tx, r.id, c.var.unit.leader.id, next);
  return c.redirect(tabHref(c, r.troopId, ""), 303);
});

// ---- delete ----

assetRoutes.get("/don-vi/:unit/khi-manh/:id/xoa", async (c) => {
  if (!canEditAny(c)) return forbidden(c); // before anything is read: nothing to learn
  const r = await findAsset(c);
  if (!r) return missing(c);
  if (!canEditAsset(c.var.unit.roles, r.troopId)) return forbidden(c);
  return c.html(
    <Page c={c} title="Xóa khí mãnh?">
      <p class="mt-4 text-stone-700">
        Xóa “{r.name}” ({r.quantity}). Xóa hẳn, không hoàn lại được.
      </p>
      <form method="post" action={`${list(c)}/${r.id}/xoa`} class="mt-6 flex gap-3">
        <button type="submit" class={`${btnDanger} flex-1 md:flex-none`}>
          Xóa
        </button>
        <a href={tabHref(c, r.troopId, "")} class={`${btnSecondary} flex-1 md:flex-none`}>
          Giữ lại
        </a>
      </form>
    </Page>,
  );
});

assetRoutes.post("/don-vi/:unit/khi-manh/:id/xoa", async (c) => {
  if (!canEditAny(c)) return forbidden(c); // before anything is read: nothing to learn
  const r = await findAsset(c);
  if (!r) return missing(c);
  if (!canEditAsset(c.var.unit.roles, r.troopId)) return forbidden(c);
  await c.var.unit.tx.delete(asset).where(eq(asset.id, r.id));
  return c.redirect(tabHref(c, r.troopId, ""), 303);
});
