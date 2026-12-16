import { and, desc, eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { raw } from "hono/html";
import { activityLimit, ProfileActivities, profileActivities } from "./activity-profile";
import { aiTouched } from "./ai-touch";
import { BRANCH_LABEL } from "./create-unit";
import { driveConnection, member, rollCall, squad, troop } from "./db/schema";
import { parseId } from "./ids";
import {
  btnOutline,
  btnPrimary,
  btnSecondary,
  Layout,
  linkBtn,
  lozenge,
  notice,
  PageTitle,
} from "./layout";
import { isLevel, type LevelCode, levelLabel, levelOrder, levelsOf } from "./levels";
import { canAddMember, canDeleteMember, canEditMember, canTransfer } from "./member-access";
import {
  ageOf,
  ageWarning,
  compareNames,
  fold,
  formatDate,
  genderWarning,
  matchesQuery,
  needsVowReminder,
  STATUS_LABEL,
  todayVN,
} from "./member-rules";
import { doanSinhEntries, EntryList, ProfileRows } from "./record-view";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";
import { dayLabel } from "./week";

type Ctx = Context<UnitEnv>;
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const collator = new Intl.Collator("vi");

export const doanSinh = new Hono<UnitEnv>();

export type DoanSinh = typeof member.$inferSelect;
type Troop = typeof troop.$inferSelect;

/** "Thiếu Nữ", "Nam Oanh Vũ", "Thanh Chung" (NQ III.15.4.e): ngành with gender. */
export function branchWithGender(branch: Troop["branch"], gender: string): string {
  const g = gender === "nam" ? "Nam" : gender === "nu" ? "Nữ" : "Chung";
  return branch === "dong" ? `${g} Oanh Vũ` : `${BRANCH_LABEL[branch]} ${g}`;
}

const GENDER_WORD = { nam: "Nam", nu: "Nữ" } as const;

async function findDoanSinh(c: Ctx): Promise<DoanSinh | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (
    await c.var.unit.tx
      .select()
      .from(member)
      .where(and(eq(member.id, id), eq(member.kind, "doan_sinh")))
  )[0];
}

const notFound = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có Đoàn sinh này trong đơn vị.</p>
      <a href={`${base(c)}/doan-sinh`} class={`${btnSecondary} w-full md:w-auto`}>
        Về danh sách Đoàn sinh
      </a>
    </Layout>,
    404,
  );

const RESTING = ["inactive", "transferred"] as const;

// ---- List: grouped list or table, same filters (PO, 08/12/2026) ----

type Row = DoanSinh;
type Ref = {
  troops: Map<number, Troop>;
  squads: Map<number, typeof squad.$inferSelect>;
  today: string;
};

// Columns of the table view; the person chooses which to show. `sort` returns a comparable value.
const COLUMNS: {
  key: string;
  label: string;
  cell: (m: Row, r: Ref) => string;
  sort: (m: Row, r: Ref) => string | number;
}[] = [
  {
    key: "dharma",
    label: "Pháp danh",
    cell: (m) => m.dharmaName ?? "",
    sort: (m) => fold(m.dharmaName ?? ""),
  },
  {
    key: "ngay-sinh",
    label: "Ngày sinh",
    cell: (m) => (m.birthDate ? formatDate(m.birthDate) : ""),
    sort: (m) => m.birthDate ?? "~",
  },
  {
    key: "tuoi",
    label: "Tuổi",
    cell: (m, r) => (m.birthDate ? String(ageOf(m.birthDate, r.today)) : ""),
    sort: (m) => m.birthDate ?? "",
  },
  {
    key: "gioi-tinh",
    label: "Giới tính",
    cell: (m) => (m.gender ? GENDER_WORD[m.gender] : ""),
    sort: (m) => m.gender ?? "",
  },
  {
    key: "doan",
    label: "Đoàn",
    cell: (m, r) => r.troops.get(m.troopId ?? 0)?.name ?? "",
    sort: (m, r) => fold(r.troops.get(m.troopId ?? 0)?.name ?? ""),
  },
  {
    key: "nhom",
    label: "Đội/Chúng/Đàn",
    cell: (m, r) => {
      const g = r.squads.get(m.squadId ?? 0);
      return g
        ? `${SQUAD_LABEL[g.kind]} ${g.name}${m.squadRole === "leader" ? " (trưởng)" : m.squadRole === "assistant" ? " (phó)" : ""}`
        : "";
    },
    sort: (m, r) => fold(r.squads.get(m.squadId ?? 0)?.name ?? "~"),
  },
  {
    key: "bac",
    label: "Bậc đang học",
    cell: (m) => (m.currentLevel ? levelLabel(m.currentLevel) : ""),
    sort: (m) => (m.currentLevel ? levelOrder(m.currentLevel) : 99),
  },
  {
    key: "gia-nhap",
    label: "Ngày gia nhập",
    cell: (m) => (m.joinedOn ? formatDate(m.joinedOn) : ""),
    sort: (m) => m.joinedOn ?? "~",
  },
  {
    key: "phat-nguyen",
    label: "Ngày phát nguyện",
    cell: (m) => (m.vowOn ? formatDate(m.vowOn) : ""),
    sort: (m) => m.vowOn ?? "~",
  },
  {
    key: "phu-huynh",
    label: "Phụ huynh",
    cell: (m) => m.guardianName ?? "",
    sort: (m) => fold(m.guardianName ?? ""),
  },
  {
    key: "dien-thoai",
    label: "Điện thoại phụ huynh",
    cell: (m) => m.guardianPhone ?? "",
    sort: (m) => m.guardianPhone ?? "",
  },
];
const DEFAULT_COLUMNS = [
  "dharma",
  "ngay-sinh",
  "tuoi",
  "gioi-tinh",
  "doan",
  "nhom",
  "bac",
  "dien-thoai",
];
// Closes the Lọc and Cột panels on a click outside, on Escape, or when the other one opens.
const POPOVER_SCRIPT = `
const pops = [...document.querySelectorAll("details[data-popover]")];
const close = (except) => { for (const d of pops) if (d !== except) d.open = false; };
document.addEventListener("click", (e) => {
  const inside = pops.find((d) => d.contains(e.target));
  close(inside);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(null); });`;
const ONE_YEAR = 60 * 60 * 24 * 365;

doanSinh.get("/don-vi/:unit/doan-sinh", async (c) => {
  const u = c.var.unit;
  const q = (c.req.query("q") ?? "").slice(0, 100);
  const resting = c.req.query("trang-thai") === "da-nghi";
  const today = todayVN();
  const troops = (await u.tx.select().from(troop)).sort((a, b) => collator.compare(a.name, b.name));
  const filter = troops.find((t) => t.id === parseId(c.req.query("doan")))?.id;
  const gender = ["nam", "nu"].includes(c.req.query("gt") ?? "")
    ? (c.req.query("gt") as "nam" | "nu")
    : "";
  const level = isLevel(c.req.query("bac")) ? (c.req.query("bac") as LevelCode) : "";
  // The choice of view and columns is kept in cookies, set when the person picks them.
  const picked = c.req.query("dang");
  if (picked === "bang" || picked === "ds")
    setCookie(c, "ds-dang", picked, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  const view = (picked ?? getCookie(c, "ds-dang")) === "ds" ? "ds" : "bang";
  const askedCols = c.req.queries("cot");
  if (askedCols)
    setCookie(c, "ds-cot", askedCols.join(","), {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  const colKeys = (askedCols ?? getCookie(c, "ds-cot")?.split(",") ?? DEFAULT_COLUMNS).filter((k) =>
    COLUMNS.some((col) => col.key === k),
  );
  const cols = COLUMNS.filter((col) => colKeys.includes(col.key));
  const sortKey = c.req.query("sx") ?? "ten";
  const desc = c.req.query("h") === "giam";

  const squads = await u.tx.select().from(squad);
  const all = await u.tx
    .select()
    .from(member)
    .where(
      and(
        eq(member.kind, "doan_sinh"),
        resting ? inArray(member.status, [...RESTING]) : eq(member.status, "active"),
      ),
    );
  const shown = all.filter(
    (m) =>
      (!filter || m.troopId === filter) &&
      (!gender || m.gender === gender) &&
      (!level || m.currentLevel === level) &&
      matchesQuery(q, m.fullName, m.dharmaName),
  );
  const ref: Ref = {
    troops: new Map(troops.map((t) => [t.id, t])),
    squads: new Map(squads.map((s) => [s.id, s])),
    today,
  };
  const hrefBase = `${base(c)}/doan-sinh`;
  const keep = {
    q,
    doan: filter ? String(filter) : "",
    gt: gender,
    bac: level,
    "trang-thai": resting ? "da-nghi" : "",
  };
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...keep, ...extra })) if (v) p.set(k, v);
    const text = p.toString();
    return text ? `?${text}` : "";
  };
  const field = "block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base";
  const activeFilters = [filter, gender, level, resting ? "x" : ""].filter(Boolean).length;
  const iconBtn =
    "relative inline-flex size-12 flex-none cursor-pointer list-none items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden";
  const panel =
    "absolute inset-x-0 top-full z-30 mt-2 rounded-xl border border-stone-200 bg-white p-4 shadow-lg";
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
  const toggle = (label: string, key: "ds" | "bang", d: string) => (
    <a
      href={qs({ dang: key })}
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
  const ICON = {
    filter: "M3 5h18l-7 8v6l-4 2v-8z",
    columns: "M4 4h16v16H4zM9.5 4v16M14.5 4v16",
    list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
    table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
  };

  let body: unknown;
  if (shown.length === 0) {
    body = (
      <div class="mt-6">
        <p class="text-lg font-semibold">
          {q || filter || gender || level
            ? "Không có Đoàn sinh nào khớp."
            : resting
              ? "Chưa có Đoàn sinh nào nghỉ hoặc chuyển đi."
              : "Chưa có Đoàn sinh nào."}
        </p>
      </div>
    );
  } else {
    let tableEl: unknown;
    if (view === "bang") {
      const sortBy = sortKey === "ten" ? undefined : COLUMNS.find((col) => col.key === sortKey);
      const rows = [...shown].sort(
        (a, b) =>
          (() => {
            if (!sortBy) return compareNames(a.fullName, b.fullName);
            const x = sortBy.sort(a, ref);
            const y = sortBy.sort(b, ref);
            return (x < y ? -1 : x > y ? 1 : 0) || compareNames(a.fullName, b.fullName);
          })() * (desc ? -1 : 1),
      );
      const head = (key: string, label: string, sticky = false) => (
        <th
          scope="col"
          class={`border-b border-stone-300 bg-stone-50 p-0 text-left text-base font-semibold ${
            sticky ? "sticky left-0 z-20 border-r border-stone-200" : ""
          }`}
        >
          <a
            href={qs({ sx: key, h: sortKey === key && !desc ? "giam" : "" })}
            class="flex min-h-12 items-center gap-1 whitespace-nowrap px-3 hover:bg-stone-100"
          >
            {label}
            {sortKey === key && <span aria-hidden="true">{desc ? "↓" : "↑"}</span>}
          </a>
        </th>
      );
      tableEl = (
        <section
          tabindex={0}
          aria-labelledby="doan-sinh-table-caption"
          class="mt-4 max-h-[80vh] overflow-auto rounded-2xl border border-stone-200 bg-white shadow-sm"
        >
          <table class="w-full min-w-max border-separate border-spacing-0 text-left text-base">
            <caption
              id="doan-sinh-table-caption"
              class="caption-top border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-left text-sm font-semibold text-stone-600"
            >
              {rows.length} Đoàn sinh
            </caption>
            <thead class="sticky top-0 z-10 bg-stone-50">
              <tr>
                <th
                  scope="col"
                  class="w-12 border-b border-stone-300 bg-stone-50 px-3 py-3 text-center text-base font-semibold text-stone-600"
                >
                  STT
                </th>
                {head("ten", "Họ và tên", true)}
                {cols.map((col) => head(col.key, col.label))}
              </tr>
            </thead>
            <tbody>
              {rows.map((m, idx) => (
                <tr class="group hover:bg-stone-50">
                  <td class="border-b border-stone-200 px-3 py-2 text-center text-stone-500 tabular-nums">
                    {idx + 1}
                  </td>
                  <th
                    scope="row"
                    class="sticky left-0 z-[1] border-r border-b border-stone-200 bg-white p-0 text-left font-semibold group-hover:bg-stone-50"
                  >
                    <a
                      href={`${hrefBase}/${m.id}`}
                      class="flex min-h-12 items-center whitespace-nowrap px-3 py-2 text-brand-800 underline"
                    >
                      {m.fullName}
                    </a>
                    {resting && (
                      <span class="block px-3 pb-2 text-stone-600">{STATUS_LABEL[m.status]}</span>
                    )}
                    {!resting && needsVowReminder(m, today) && (
                      <span class="mb-2 ml-3 inline-block whitespace-nowrap rounded-md bg-amber-100 px-2 py-0.5 text-sm font-semibold text-amber-900">
                        Đủ 3 tháng, chưa phát nguyện
                      </span>
                    )}
                  </th>
                  {cols.map((col) => {
                    const text = col.cell(m, ref);
                    return (
                      <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap">
                        {col.key === "dien-thoai" && text ? (
                          <a
                            href={`tel:${text.replace(/[^\d+]/g, "")}`}
                            class="inline-flex min-h-12 items-center text-brand-700 underline"
                          >
                            {text}
                          </a>
                        ) : col.key === "bac" && text ? (
                          <span class={lozenge}>{text}</span>
                        ) : col.key === "nhom" && !text ? (
                          <span class="text-stone-400">Chưa xếp</span>
                        ) : (
                          text || <span class="text-stone-400">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      );
    }
    const groups = troops
      .map((t) => {
        const inTroop = shown.filter((m) => m.troopId === t.id);
        const parts = squads
          .filter((s) => s.troopId === t.id)
          .sort((a, b) => collator.compare(a.name, b.name))
          .map((s) => ({
            key: String(s.id),
            title: `${SQUAD_LABEL[s.kind]} ${s.name}`,
            rows: inTroop.filter((m) => m.squadId === s.id),
          }))
          .concat([{ key: "none", title: "Chưa xếp", rows: inTroop.filter((m) => !m.squadId) }])
          .filter((p) => p.rows.length > 0);
        return { t, n: inTroop.length, parts };
      })
      .filter((g) => g.n > 0);
    const listEl = groups.map((g) => (
      <section class="mt-8">
        <h2 class="text-xl font-bold">
          {g.t.name} <span class="font-normal text-stone-500">· {g.n}</span>
        </h2>
        {g.parts.map((p) => (
          <div class="mt-3">
            <h3 class="text-base font-semibold text-stone-600">
              {p.title} · {p.rows.length}
            </h3>
            <ul>
              {p.rows
                .sort((a, b) => compareNames(a.fullName, b.fullName))
                .map((m) => (
                  <li class="border-b border-stone-200">
                    <a
                      href={`${hrefBase}/${m.id}`}
                      class="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-1 py-3 hover:bg-stone-50"
                    >
                      <span class="min-w-0 basis-full md:basis-0 md:flex-1">
                        <span class="block break-words text-lg font-semibold">{m.fullName}</span>
                        {m.dharmaName && (
                          <span class="block break-words text-base text-stone-600">
                            {m.dharmaName}
                          </span>
                        )}
                      </span>
                      {resting && <span class={lozenge}>{STATUS_LABEL[m.status]}</span>}
                      {!resting && needsVowReminder(m, today) && (
                        <span class="rounded-md bg-amber-100 px-2.5 py-1 text-base font-semibold text-amber-900">
                          Đủ 3 tháng, chưa phát nguyện
                        </span>
                      )}
                      {m.currentLevel && <span class={lozenge}>{levelLabel(m.currentLevel)}</span>}
                      <span aria-hidden="true" class="text-2xl text-stone-500">
                        ›
                      </span>
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
    ));
    body = view === "bang" ? tableEl : listEl;
  }

  return c.html(
    <Layout title={resting ? "Đã nghỉ / chuyển đi" : "Đoàn sinh"} loggedIn wide={view === "bang"}>
      <div class="flex items-end justify-between gap-4">
        <PageTitle eyebrow={u.unitName}>
          {resting
            ? "Đã nghỉ / chuyển đi"
            : filter && ref.troops.get(filter)
              ? `Đoàn sinh · ${ref.troops.get(filter)?.name}`
              : "Đoàn sinh"}
        </PageTitle>
        {canAddMember(u.roles) && !resting && (
          <a href={`${hrefBase}/them${filter ? `?doan=${filter}` : ""}`} class={`${btnPrimary} flex-none`}>
            Thêm
          </a>
        )}
      </div>
      <div class="relative mt-4 flex items-center gap-2">
        <form method="get" action={hrefBase} class="contents">
          <input type="hidden" name="dang" value={view} />
          {view === "bang" && sortKey !== "ten" && (
            <input type="hidden" name="sx" value={sortKey} />
          )}
          {view === "bang" && desc && <input type="hidden" name="h" value="giam" />}
          <div class="relative min-w-0 flex-1">
            <input
              type="search"
              name="q"
              value={q}
              aria-label="Tìm theo tên hoặc pháp danh"
              placeholder="Tìm tên, pháp danh"
              maxlength={100}
              class="block min-h-12 w-full rounded-xl border border-stone-300 bg-white py-0 pr-14 pl-4 text-base"
            />
            <button
              type="submit"
              aria-label="Tìm"
              class="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-stone-600 hover:text-stone-900"
            >
              <svg
                viewBox="0 0 24 24"
                class="size-6"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>
          </div>
          <details data-popover>
            <summary class={iconBtn} aria-label="Lọc" title="Lọc">
              <Icon d={ICON.filter} />
              {activeFilters > 0 && (
                <span class="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">
                  {activeFilters}
                </span>
              )}
            </summary>
            <div class={`${panel} grid gap-3 md:grid-cols-2`}>
              {troops.length > 1 && (
                <select name="doan" aria-label="Đoàn" class={field}>
                  <option value="">Tất cả các Đoàn</option>
                  {troops.map((t) => (
                    <option value={t.id} selected={t.id === filter}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
              <select name="gt" aria-label="Giới tính" class={field}>
                <option value="">Nam và nữ</option>
                <option value="nam" selected={gender === "nam"}>
                  Nam
                </option>
                <option value="nu" selected={gender === "nu"}>
                  Nữ
                </option>
              </select>
              <select name="bac" aria-label="Bậc đang học" class={field}>
                <option value="">Mọi bậc</option>
                {(["dong", "thieu", "thanh"] as const).map((b) => (
                  <optgroup label={`Ngành ${BRANCH_LABEL[b]}`}>
                    {levelsOf(b).map((l) => (
                      <option value={l.code} selected={level === l.code}>
                        {l.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <select name="trang-thai" aria-label="Trạng thái" class={field}>
                <option value="">Đang sinh hoạt</option>
                <option value="da-nghi" selected={resting}>
                  Đã nghỉ / chuyển đi
                </option>
              </select>
              <button type="submit" class={`${btnPrimary} md:col-span-2 md:w-fit`}>
                Áp dụng
              </button>
            </div>
          </details>
          {view === "bang" && (
            <details data-popover>
              <summary class={iconBtn} aria-label="Chọn cột" title="Chọn cột">
                <Icon d={ICON.columns} />
              </summary>
              <div class={panel}>
                <input type="hidden" name="cot" value="" />
                <div class="grid gap-x-6 sm:grid-cols-2 md:grid-cols-3">
                  {COLUMNS.map((col) => (
                    <label class="flex min-h-12 items-center gap-3">
                      <input
                        type="checkbox"
                        name="cot"
                        value={col.key}
                        checked={colKeys.includes(col.key)}
                        class="size-5"
                      />
                      {col.label}
                    </label>
                  ))}
                </div>
                <button type="submit" class={`${btnPrimary} mt-3 md:w-fit`}>
                  Áp dụng
                </button>
              </div>
            </details>
          )}
        </form>
        <div class="inline-flex flex-none overflow-hidden rounded-xl border border-stone-300">
          {toggle("Xem dạng bảng", "bang", ICON.table)}
          {toggle("Xem dạng danh sách", "ds", ICON.list)}
        </div>
      </div>
      {body as never}
      <script>{raw(POPOVER_SCRIPT)}</script>
    </Layout>,
  );
});

// ---- Detail ----

const Row = (p: { label: string; children: unknown }) => (
  <div class="border-b border-stone-200 py-3 md:grid md:grid-cols-[14rem_1fr] md:items-center md:gap-4">
    <dt class="text-base text-stone-600">{p.label}</dt>
    <dd class="text-lg font-semibold">{p.children as never}</dd>
  </div>
);

const ROLL_WORD = { present: "Có mặt", excused: "Vắng có phép", unexcused: "Vắng không phép" };

doanSinh.get("/don-vi/:unit/doan-sinh/:id", async (c) => {
  const m = await findDoanSinh(c);
  if (!m) return notFound(c);
  const tx = c.var.unit.tx;
  const today = todayVN();
  const t = m.troopId
    ? (await tx.select().from(troop).where(eq(troop.id, m.troopId)))[0]
    : undefined;
  const s = m.squadId
    ? (await tx.select().from(squad).where(eq(squad.id, m.squadId)))[0]
    : undefined;
  const gender = m.gender as "nam" | "nu";
  const age = m.birthDate ? ageOf(m.birthDate, today) : undefined;
  const warnings = [
    t && age !== undefined ? ageWarning(t.branch, age) : undefined,
    t && m.gender ? genderWarning(t.gender, gender) : undefined,
  ].filter((w): w is string => !!w);
  const entries = doanSinhEntries(m);
  const back = `${base(c)}/doan-sinh${m.status === "active" ? "" : "?trang-thai=da-nghi"}`;
  const self = `${base(c)}/doan-sinh/${m.id}`;
  const canEdit = canEditMember(c.var.unit.roles, m.troopId);
  // The last 12 roll calls, about 3 months (spec 007, `NQ IV.20.3`).
  const marks = await tx
    .select({ on: rollCall.meetingOn, status: rollCall.status, troop: troop.name })
    .from(rollCall)
    .innerJoin(troop, and(eq(troop.unitId, rollCall.unitId), eq(troop.id, rollCall.troopId)))
    .where(eq(rollCall.memberId, m.id))
    .orderBy(desc(rollCall.weekStart))
    .limit(12);
  const tally = (st: string) => marks.filter((r) => r.status === st).length;
  const activities = await profileActivities(tx, m.id, activityLimit(c));
  const driveOk =
    (await tx.select({ s: driveConnection.status }).from(driveConnection))[0]?.s === "ok";
  return c.html(
    <Layout title={m.fullName} loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName} ai={await aiTouched(tx, "member", m.id)}>
        {m.fullName}
      </PageTitle>
      <p class="mt-2 flex flex-wrap gap-2">
        {m.status !== "active" && <span class={lozenge}>{STATUS_LABEL[m.status]}</span>}
        <span class={lozenge}>{m.vowOn ? "Chính thức" : "Chưa phát nguyện"}</span>
      </p>
      {needsVowReminder(m, today) && (
        <p role="status" class={`${notice} mt-4`}>
          Đủ 3 tháng, chưa phát nguyện.
        </p>
      )}
      {warnings.map((w) => (
        <p role="status" class={`${notice} mt-4`}>
          {w}
        </p>
      ))}
      <dl class="mt-6 border-t border-stone-200">
        {m.dharmaName && <Row label="Pháp danh">{m.dharmaName}</Row>}
        <Row label="Ngày sinh">
          {m.birthDate ? formatDate(m.birthDate) : ""} ({age} tuổi)
        </Row>
        <Row label="Giới tính">{GENDER_WORD[gender]}</Row>
        {t && (
          <Row label="Đoàn">
            {t.name} · {branchWithGender(t.branch, m.gender ?? "")}
          </Row>
        )}
        {s && (
          <Row label={SQUAD_LABEL[s.kind]}>
            {s.name}
            {m.squadRole && (
              <span class="font-normal text-stone-600">
                {" "}
                · {m.squadRole === "leader" ? "trưởng" : "phó"}
              </span>
            )}
          </Row>
        )}
        {m.currentLevel && <Row label="Bậc đang học">{levelLabel(m.currentLevel)}</Row>}
        {m.joinedOn && <Row label="Ngày gia nhập">{formatDate(m.joinedOn)}</Row>}
        {m.vowOn && <Row label="Ngày phát nguyện">{formatDate(m.vowOn)}</Row>}
        <ProfileRows m={m} parents />
        {m.guardianName && <Row label="Phụ huynh">{m.guardianName}</Row>}
        {m.guardianPhone && (
          <Row label="Điện thoại phụ huynh">
            <a
              href={`tel:${m.guardianPhone.replace(/[^\d+]/g, "")}`}
              class="inline-flex min-h-12 items-center text-brand-700 underline"
            >
              {m.guardianPhone}
            </a>
          </Row>
        )}
      </dl>
      {(canEdit || entries.length > 0) && (
        <section class="mt-8">
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-xl font-bold">Quá trình tu học</h2>
            {canEdit && (
              <a href={`${self}/tu-hoc`} class={linkBtn}>
                Sửa
              </a>
            )}
          </div>
          {entries.length === 0 ? (
            <p class="mt-2 text-stone-600">Chưa ghi bậc hoặc trại nào.</p>
          ) : (
            <EntryList entries={entries} />
          )}
        </section>
      )}
      {m.troopId && driveOk && (
        <section class="mt-8">
          <h2 class="text-xl font-bold">Tệp</h2>
          <a href={`${base(c)}/tep/di/member/${m.id}`} class={`${linkBtn} mt-1`}>
            Giấy tờ và ảnh
          </a>
        </section>
      )}
      <section class="mt-8">
        <h2 class="text-xl font-bold">Điểm danh</h2>
        {marks.length === 0 ? (
          <p class="mt-2 text-stone-600">Chưa có điểm danh.</p>
        ) : (
          <>
            <p class="mt-2 text-stone-700">
              {marks.length} buổi gần nhất: {tally("present")} có mặt · {tally("excused")} vắng có
              phép · {tally("unexcused")} vắng không phép
            </p>
            <ul class="mt-2">
              {marks.map((r) => (
                <li class="flex min-h-12 items-center justify-between gap-3 border-b border-stone-200 py-2">
                  <span>
                    {dayLabel(r.on)} · {r.troop}
                  </span>
                  <span class="shrink-0 font-semibold">{ROLL_WORD[r.status]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <ProfileActivities data={activities} unitId={c.var.unit.unitId} here={self} />
      <div class="mt-8 flex flex-col gap-3 md:flex-row md:flex-wrap">
        {canEdit && (
          <a href={`${self}/sua`} class={`${btnPrimary} w-full md:w-auto`}>
            Sửa hồ sơ
          </a>
        )}
        {m.status === "active" && canTransfer(c.var.unit.roles) && (
          <a href={`${self}/chuyen-doan`} class={`${btnSecondary} w-full md:w-auto`}>
            Chuyển Đoàn
          </a>
        )}
        <a href={`${self}/xuat-ho-so`} class={`${btnOutline} w-full md:w-auto`}>
          Xuất hồ sơ
        </a>
        <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
          Quay lại
        </a>
      </div>
      {(canEdit || canDeleteMember(c.var.unit.roles, m.troopId)) && (
        <section class="mt-10 border-t border-stone-200 pt-6">
          <h2 class="text-xl font-bold">Trạng thái</h2>
          {canEdit && (
            <form
              method="post"
              action={`${self}/trang-thai`}
              class="mt-3 flex flex-col gap-3 md:flex-row"
            >
              {m.status === "active" ? (
                <>
                  <button
                    type="submit"
                    name="trang-thai"
                    value="nghi"
                    class={`${btnOutline} w-full md:w-auto`}
                  >
                    Đánh dấu đã nghỉ
                  </button>
                  <button
                    type="submit"
                    name="trang-thai"
                    value="chuyen-di"
                    class={`${btnOutline} w-full md:w-auto`}
                  >
                    Đánh dấu đã chuyển đi
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  name="trang-thai"
                  value="sinh-hoat"
                  class={`${btnOutline} w-full md:w-auto`}
                >
                  Đưa lại sinh hoạt
                </button>
              )}
            </form>
          )}
          {canDeleteMember(c.var.unit.roles, m.troopId) && (
            <a href={`${self}/xoa`} class={`${linkBtn} mt-2 -ml-3 text-red-700`}>
              Xóa hẳn
            </a>
          )}
        </section>
      )}
    </Layout>,
  );
});
