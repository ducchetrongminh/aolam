import { and, asc, desc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { raw } from "hono/html";
import {
  FINANCE_CATEGORIES,
  FINANCE_ENTRY_KINDS,
  type FinanceCategory,
  type FinanceEntryKind,
  financeBook,
  financeEntry,
  member,
} from "./db/schema";
import { DATE_SCRIPT, DateField, inputCls } from "./doan-sinh-form";
import { connectionOf } from "./drive-files";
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
import { formatDate, matchesQuery, parseInputDate, todayVN } from "./member-rules";
import type { UnitContext, UnitEnv } from "./unit";

// Spec 023: Sổ thu chi gọn nhẹ cho Thủ quỹ.
// Mọi Huynh trưởng trong đơn vị đều xem được; chỉ Thủ quỹ hoặc Quản trị viên được ghi.
// GET never mutates DB; the main book row is created lazily on the first POST.

type Ctx = Context<UnitEnv>;
export const thuChiRoutes = new Hono<UnitEnv>();

const ONE_YEAR = 60 * 60 * 24 * 365;
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listPath = (c: Ctx) => `${base(c)}/thu-chi`;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

const CATEGORY_LABEL: Record<FinanceCategory, string> = {
  dues: "Đoàn phí / Quỹ định kỳ",
  donation: "Cúng dường / Đóng góp",
  sponsor: "Tài trợ",
  activity: "Tổ chức sinh hoạt / Hoạt động",
  asset: "Mua sắm khí mãnh",
  food: "Ẩm thực / Hậu cần",
  other: "Khác",
};

const isEntryKind = (s: string): s is FinanceEntryKind =>
  (FINANCE_ENTRY_KINDS as readonly string[]).includes(s);
const isCategory = (s: string): s is FinanceCategory =>
  (FINANCE_CATEGORIES as readonly string[]).includes(s);

export const formatVnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(n)} đ`;

function parseMoney(rawVal: string, allowZeroOrNeg = false): number | undefined {
  const digits = rawVal.replace(/[.\s,đ₫]/gi, "");
  if (!/^-?\d{1,10}$/.test(digits)) return undefined;
  const n = Number(digits);
  if (!Number.isSafeInteger(n)) return undefined;
  if (!allowZeroOrNeg && n <= 0) return undefined;
  if (Math.abs(n) > 2_000_000_000) return undefined;
  return n;
}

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

const forbidden = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Không có quyền" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Bạn không có quyền làm việc này</PageTitle>
      <p class="mt-3 text-stone-700">
        Sổ Thu chi do Thủ quỹ hoặc Quản trị viên cập nhật. Các Huynh trưởng khác được xem toàn bộ số
        liệu.
      </p>
      <a href={back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
    403,
  );

const missing = (c: Ctx, what = "mục thu chi") =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có {what} này trong đơn vị.</p>
      <a href={listPath(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về trang Thu chi
      </a>
    </Layout>,
    404,
  );

type BookRow = typeof financeBook.$inferSelect;
type ViewBook = {
  id: number | null; // null = virtual main book not yet persisted
  title: string;
  kind: "main" | "activity";
  openingBalance: number;
  note: string | null;
};
type EntryRow = typeof financeEntry.$inferSelect & { savedByName: string | null };

const DEFAULT_MAIN_NOTE =
  "Sổ quỹ chính theo dõi thu chi thường xuyên và số dư hiện còn của đơn vị.";

async function listBooksReadOnly(u: UnitContext): Promise<BookRow[]> {
  const rows = await u.tx
    .select()
    .from(financeBook)
    .orderBy(asc(financeBook.createdAt), asc(financeBook.id));
  return rows.sort((a, b) => (a.kind === "main" ? -1 : b.kind === "main" ? 1 : b.id - a.id));
}

/** Lazily persist the single `main` fund book of the unit (called ONLY inside POST handlers). */
async function ensureMainBook(u: UnitContext): Promise<BookRow> {
  const existing = (await u.tx.select().from(financeBook).where(eq(financeBook.kind, "main")))[0];
  if (existing) return existing;
  await u.tx
    .insert(financeBook)
    .values({
      unitId: u.unitId,
      title: "Quỹ chung đơn vị",
      kind: "main",
      openingBalance: 0,
      note: DEFAULT_MAIN_NOTE,
      createdBy: u.leader.id,
    })
    .onConflictDoNothing();
  return (await u.tx.select().from(financeBook).where(eq(financeBook.kind, "main")))[0] as BookRow;
}

function bookUrl(c: Ctx, b: { id: number | null; kind: "main" | "activity" }): string {
  return b.kind === "main" || b.id === null ? listPath(c) : `${listPath(c)}/${b.id}`;
}

function bookActionBase(c: Ctx, b: { id: number | null; kind: "main" | "activity" }): string {
  return b.id === null ? `${listPath(c)}/quy-chinh` : `${listPath(c)}/${b.id}`;
}

function bookQueryHref(
  baseHref: string,
  extra?: { kind?: string; q?: string; dang?: string; notice?: string },
): string {
  const p = new URLSearchParams();
  if (extra?.kind) p.set("loai", extra.kind);
  if (extra?.q) p.set("q", extra.q);
  if (extra?.dang) p.set("dang", extra.dang);
  if (extra?.notice) p.set("thong-bao", extra.notice);
  const s = p.toString();
  return s ? `${baseHref}?${s}` : baseHref;
}

const EntryCards = (p: { c: Ctx; bookId: number; rows: EntryRow[]; editable: boolean }) => (
  <ul class="mt-4 space-y-3">
    {p.rows.map((e) => (
      <li class={card}>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class={`inline-flex items-center rounded-full px-3 py-1 text-base font-semibold ${
                e.kind === "income" ? "bg-brand-100 text-brand-900" : "bg-red-100 text-red-900"
              }`}
            >
              {e.kind === "income" ? "Thu" : "Chi"}
            </span>
            <span class="text-base text-stone-600 tabular-nums">{formatDate(e.entryOn)}</span>
          </div>
          {p.editable && (
            <a href={`${listPath(p.c)}/${p.bookId}/khoan/${e.id}/sua`} class={`${linkBtn} -mr-3`}>
              Sửa
            </a>
          )}
        </div>
        <p
          class={`mt-2 text-xl font-bold tabular-nums ${
            e.kind === "income" ? "text-brand-800" : "text-red-700"
          }`}
        >
          {e.kind === "income" ? "+" : "−"}
          {formatVnd(e.amount)}
        </p>
        <h2 class="mt-1 text-lg font-bold break-words text-stone-900">{e.description}</h2>
        <p class="mt-1 text-base text-stone-700">{CATEGORY_LABEL[e.category]}</p>
        {e.counterparty && (
          <p class="mt-1 text-base text-stone-700">Người nộp / nhận: {e.counterparty}</p>
        )}
        {e.note && <p class="mt-1 text-base text-stone-600 break-words">{e.note}</p>}
      </li>
    ))}
  </ul>
);

const EntryTable = (p: { c: Ctx; bookId: number; rows: EntryRow[]; editable: boolean }) => (
  <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
    <table class="w-full min-w-[50rem] border-collapse text-left text-base">
      <thead>
        <tr class="border-b border-stone-200 bg-stone-50 text-base text-stone-700">
          <th class="w-14 px-3 py-3 text-center font-semibold">STT</th>
          <th class="w-32 px-3 py-3 font-semibold">Ngày</th>
          <th class="w-24 px-3 py-3 font-semibold">Loại</th>
          <th class="min-w-56 px-3 py-3 font-semibold">Nội dung</th>
          <th class="w-48 px-3 py-3 font-semibold">Hạng mục</th>
          <th class="w-44 px-3 py-3 font-semibold">Người nộp / nhận</th>
          <th class="w-40 px-3 py-3 text-right font-semibold">Số tiền</th>
          {p.editable && <th class="w-24 px-3 py-3 text-right font-semibold">Thao tác</th>}
        </tr>
      </thead>
      <tbody class="divide-y divide-stone-200">
        {p.rows.map((e, i) => (
          <tr class="hover:bg-stone-50/70">
            <td class="px-3 py-3 text-center text-stone-600 tabular-nums">{i + 1}</td>
            <td class="px-3 py-3 whitespace-nowrap tabular-nums">{formatDate(e.entryOn)}</td>
            <td class="px-3 py-3 whitespace-nowrap">
              <span
                class={`inline-flex items-center justify-center rounded-full px-3 py-1 text-base font-semibold ${
                  e.kind === "income" ? "bg-brand-100 text-brand-900" : "bg-red-100 text-red-900"
                }`}
              >
                {e.kind === "income" ? "Thu" : "Chi"}
              </span>
            </td>
            <td class="px-3 py-3">
              <p class="font-semibold text-stone-900 break-words">{e.description}</p>
              {e.note && <p class="mt-1 text-base text-stone-600 break-words">{e.note}</p>}
            </td>
            <td class="px-3 py-3 text-stone-700">{CATEGORY_LABEL[e.category]}</td>
            <td class="px-3 py-3 text-stone-700 break-words">{e.counterparty || "—"}</td>
            <td
              class={`px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums ${
                e.kind === "income" ? "text-brand-800" : "text-red-700"
              }`}
            >
              {e.kind === "income" ? "+" : "−"}
              {formatVnd(e.amount)}
            </td>
            {p.editable && (
              <td class="px-3 py-3 text-right whitespace-nowrap">
                <a href={`${listPath(p.c)}/${p.bookId}/khoan/${e.id}/sua`} class={linkBtn}>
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

async function renderBookPage(c: Ctx, requestedBookId?: number) {
  const u = c.var.unit;
  const savedBooks = await listBooksReadOnly(u);
  const mainSaved = savedBooks.find((b) => b.kind === "main");
  const activityBooks = savedBooks.filter((b) => b.kind === "activity");

  let activeBook: ViewBook | undefined;
  if (requestedBookId !== undefined) {
    const found = savedBooks.find((b) => b.id === requestedBookId);
    if (!found) return missing(c, "sổ thu chi");
    activeBook = found;
  } else if (mainSaved) {
    activeBook = mainSaved;
  } else {
    activeBook = {
      id: null,
      title: "Quỹ chung đơn vị",
      kind: "main",
      openingBalance: 0,
      note: DEFAULT_MAIN_NOTE,
    };
  }

  const kindFilter = clean(c.req.query("loai"));
  const activeKind: FinanceEntryKind | "" = isEntryKind(kindFilter) ? kindFilter : "";
  const q = clean(c.req.query("q")).slice(0, 100);
  const noticeMsg = c.req.query("thong-bao");

  const picked = c.req.query("dang");
  if (picked === "bang" || picked === "ds") {
    setCookie(c, "tc-dang", picked, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  }
  const view = (picked ?? getCookie(c, "tc-dang")) === "ds" ? "ds" : "bang";

  const conn = await connectionOf(c);
  const driveOk = conn?.status === "ok";

  const allEntries: EntryRow[] =
    activeBook.id === null
      ? []
      : ((
          await u.tx
            .select({ e: financeEntry, by: member.fullName })
            .from(financeEntry)
            .leftJoin(
              member,
              and(eq(member.unitId, financeEntry.unitId), eq(member.id, financeEntry.savedBy)),
            )
            .where(eq(financeEntry.bookId, activeBook.id))
            .orderBy(desc(financeEntry.entryOn), desc(financeEntry.id))
        ).map((r) => ({ ...r.e, savedByName: r.by })) as EntryRow[]);

  const totalIncome = allEntries
    .filter((e) => e.kind === "income")
    .reduce((s, e) => s + e.amount, 0);
  const totalExpense = allEntries
    .filter((e) => e.kind === "expense")
    .reduce((s, e) => s + e.amount, 0);
  const currentBalance = activeBook.openingBalance + totalIncome - totalExpense;

  const shown = allEntries.filter((e) => {
    if (activeKind && e.kind !== activeKind) return false;
    if (q && !matchesQuery(q, e.description, e.counterparty, e.note, CATEGORY_LABEL[e.category])) {
      return false;
    }
    return true;
  });

  const editable = u.canManageFinance;
  const pageHref = bookUrl(c, activeBook);
  const actionBase = bookActionBase(c, activeBook);
  const driveHref = driveOk ? `${base(c)}/tep/di/unit/tai_chinh` : `${base(c)}/tep`;

  const navBooks: ViewBook[] = [
    mainSaved ?? {
      id: null,
      title: "Quỹ chung đơn vị",
      kind: "main",
      openingBalance: 0,
      note: DEFAULT_MAIN_NOTE,
    },
    ...activityBooks,
  ];

  const toggleBtn = (label: string, key: "ds" | "bang", d: string) => (
    <a
      href={bookQueryHref(pageHref, { kind: activeKind, q, dang: key })}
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
    <Layout title={`Thu chi · ${activeBook.title}`} loggedIn wide>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>
          {activeBook.kind === "main"
            ? "Thu chi · Quỹ hiện còn"
            : `Thu chi hoạt động · ${activeBook.title}`}
        </PageTitle>
        <div class="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <a href={driveHref} class={`${btnSecondary} w-full sm:w-auto`}>
            {driveOk ? "Thư mục Tài chính Drive ›" : "Kho tệp Drive ›"}
          </a>
          {editable && (
            <>
              <a href={`${listPath(c)}/so/moi`} class={`${btnSecondary} w-full sm:w-auto`}>
                Mở sổ theo hoạt động
              </a>
              <a href={`${actionBase}/them`} class={`${btnPrimary} w-full sm:w-auto`}>
                Ghi thu / chi
              </a>
            </>
          )}
        </div>
      </div>

      {noticeMsg === "da-luu" && (
        <p role="status" class={`${noticeOk} mt-4`}>
          Đã lưu thông tin thu chi.
        </p>
      )}
      {noticeMsg === "da-xoa" && (
        <p role="status" class={`${noticeOk} mt-4`}>
          Đã xóa mục thu chi.
        </p>
      )}

      <nav aria-label="Sổ thu chi" class="mt-4 flex gap-2 overflow-x-auto pb-1">
        {navBooks.map((b) => {
          const isCurrent = b.kind === "main" ? activeBook.kind === "main" : b.id === activeBook.id;
          return (
            <a
              href={bookUrl(c, b)}
              aria-current={isCurrent ? "page" : undefined}
              class={`inline-flex min-h-12 flex-none items-center justify-center rounded-full border px-4 text-center text-base font-semibold whitespace-nowrap ${
                isCurrent
                  ? "border-brand-700 bg-brand-100 text-brand-800"
                  : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
              }`}
            >
              {b.kind === "main" ? "Quỹ hiện còn" : b.title}
            </a>
          );
        })}
      </nav>

      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div class="rounded-2xl border border-stone-200 bg-white p-4">
          <p class="text-base font-semibold text-stone-600">
            {activeBook.kind === "main" ? "Số dư đầu kỳ" : "Ứng ban đầu"}
          </p>
          <p class="mt-1 text-lg font-bold break-words text-stone-900 tabular-nums sm:text-xl">
            {formatVnd(activeBook.openingBalance)}
          </p>
        </div>
        <div class="rounded-2xl border border-stone-200 bg-white p-4">
          <p class="text-base font-semibold text-stone-600">Tổng thu</p>
          <p class="mt-1 text-lg font-bold break-words text-brand-800 tabular-nums sm:text-xl">
            +{formatVnd(totalIncome)}
          </p>
        </div>
        <div class="rounded-2xl border border-stone-200 bg-white p-4">
          <p class="text-base font-semibold text-stone-600">Tổng chi</p>
          <p class="mt-1 text-lg font-bold break-words text-red-700 tabular-nums sm:text-xl">
            −{formatVnd(totalExpense)}
          </p>
        </div>
        <div class="rounded-2xl border border-brand-200 bg-brand-50 p-4">
          <p class="text-base font-semibold text-brand-900">
            {activeBook.kind === "main" ? "Hiện còn" : "Còn lại"}
          </p>
          <p
            class={`mt-1 text-lg font-bold break-words tabular-nums sm:text-xl ${
              currentBalance < 0 ? "text-red-700" : "text-brand-900"
            }`}
          >
            {formatVnd(currentBalance)}
          </p>
        </div>
      </div>

      {activeBook.note && <p class="mt-3 text-base text-stone-600">{activeBook.note}</p>}

      {editable ? (
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <a href={`${actionBase}/sua`} class={btnSecondary}>
            {activeBook.kind === "main"
              ? "Sửa số dư đầu kỳ / ghi chú"
              : "Sửa thông tin sổ hoạt động"}
          </a>
        </div>
      ) : (
        <p class="mt-3 text-base text-stone-600">
          Mọi Huynh trưởng đều xem được sổ Thu chi để minh bạch tài chính. Chỉ Thủ quỹ hoặc Quản trị
          viên mới có quyền thêm, sửa hoặc mở sổ hoạt động mới.
        </p>
      )}

      <div class="mt-4 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <form
          method="get"
          action={pageHref}
          class="flex flex-wrap items-center gap-2 md:min-w-0 md:flex-1"
        >
          <input
            type="search"
            name="q"
            value={q}
            aria-label="Tìm nội dung thu chi hoặc người nộp nhận"
            placeholder="Tìm nội dung, người nộp/nhận, ghi chú"
            class="min-h-12 w-full basis-full rounded-xl border border-stone-300 bg-white px-4 text-base sm:basis-48 sm:flex-1"
          />
          <select
            name="loai"
            aria-label="Loại thu chi"
            class="min-h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base sm:w-auto sm:flex-none"
          >
            <option value="">Tất cả Thu &amp; Chi</option>
            <option value="income" selected={activeKind === "income"}>
              Chỉ khoản Thu
            </option>
            <option value="expense" selected={activeKind === "expense"}>
              Chỉ khoản Chi
            </option>
          </select>
          <button type="submit" class={`${btnSecondary} flex-none whitespace-nowrap`}>
            Lọc
          </button>
          {(activeKind || q) && (
            <a href={pageHref} class={`${btnSecondary} flex-none whitespace-nowrap`}>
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

      {shown.length === 0 ? (
        <div class="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-stone-700">
          <p class="text-lg font-semibold">
            {activeKind || q
              ? "Không có khoản thu chi nào khớp điều kiện lọc."
              : "Chưa có khoản thu chi nào trong sổ này."}
          </p>
          <p class="mt-1 text-base text-stone-600">
            Nếu đơn vị quen dùng Excel/Google Sheets, bạn có thể lưu bảng tính trong thư mục Tài
            chính trên Drive.
          </p>
          {editable && !activeKind && !q && (
            <a href={`${actionBase}/them`} class={`${btnPrimary} mt-4 w-full sm:w-auto`}>
              Ghi khoản thu / chi đầu tiên
            </a>
          )}
        </div>
      ) : (
        activeBook.id !== null && (
          <>
            <div class="md:hidden">
              <EntryCards c={c} bookId={activeBook.id} rows={shown} editable={editable} />
            </div>
            <div class="hidden md:block">
              {view === "ds" ? (
                <EntryCards c={c} bookId={activeBook.id} rows={shown} editable={editable} />
              ) : (
                <EntryTable c={c} bookId={activeBook.id} rows={shown} editable={editable} />
              )}
            </div>
          </>
        )
      )}

      <a href={`${base(c)}/`} class={`${btnSecondary} mt-8 w-full md:w-auto`}>
        Về trang đơn vị
      </a>
    </Layout>,
  );
}

// ---- Book forms (main & activity) ----

type BookFormVals = { title: string; openingBalance: string; note: string };
type BookFormErrs = Partial<Record<keyof BookFormVals, string>>;

const BookFormPage = (p: {
  c: Ctx;
  title: string;
  action: string;
  isMain?: boolean;
  v: BookFormVals;
  e: BookFormErrs;
  back: string;
  deleteHref?: string;
}) => (
  <Layout title={p.title} loggedIn>
    <a href={p.back} class={`${linkBtn} -ml-3`}>
      ‹ Sổ thu chi
    </a>
    <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
    <form method="post" action={p.action} class="mt-2 md:max-w-xl" novalidate>
      {!p.isMain ? (
        <Field id="title" label="Tên sổ thu chi hoạt động" error={p.e.title}>
          <input
            id="title"
            name="title"
            value={p.v.title}
            maxlength={120}
            placeholder="VD: Trại hè 2026, Đại lễ Phật đản, Chu niên đơn vị"
            class={inputCls(p.e.title)}
          />
        </Field>
      ) : (
        <input type="hidden" name="title" value={p.v.title} />
      )}
      <Field
        id="opening_balance"
        label={p.isMain ? "Số dư đầu kỳ hiện có (VNĐ)" : "Kinh phí ứng ban đầu (VNĐ, nếu có)"}
        error={p.e.openingBalance}
      >
        <input
          id="opening_balance"
          name="opening_balance"
          inputmode="numeric"
          value={p.v.openingBalance}
          placeholder="0"
          class={inputCls(p.e.openingBalance)}
        />
      </Field>
      <Field id="note" label="Ghi chú (không bắt buộc)" error={p.e.note}>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxlength={400}
          class={`${inputCls(p.e.note)} py-3`}
        >
          {p.v.note}
        </textarea>
      </Field>
      <div class="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="submit" class={`${btnPrimary} w-full sm:w-auto`}>
          Lưu
        </button>
        <a href={p.back} class={`${btnSecondary} w-full sm:w-auto`}>
          Hủy
        </a>
      </div>
    </form>
    {p.deleteHref && (
      <div class="mt-8 border-t border-stone-200 pt-6 md:max-w-xl">
        <a href={p.deleteHref} class={`${btnDanger} w-full sm:w-auto`}>
          Xóa sổ hoạt động này
        </a>
      </div>
    )}
  </Layout>
);

// ---- Entry form ----

type EntryFormVals = {
  entryOn: string;
  kind: string;
  amount: string;
  description: string;
  category: string;
  counterparty: string;
  note: string;
};
type EntryFormErrs = Partial<Record<keyof EntryFormVals, string>>;

function parseEntryForm(body: Record<string, unknown>):
  | {
      ok: true;
      values: {
        entryOn: string;
        kind: FinanceEntryKind;
        amount: number;
        description: string;
        category: FinanceCategory;
        counterparty: string | null;
        note: string | null;
      };
    }
  | { ok: false; values: EntryFormVals; errors: EntryFormErrs } {
  const v: EntryFormVals = {
    entryOn: clean(body.entry_on),
    kind: clean(body.kind),
    amount: clean(body.amount),
    description: clean(body.description),
    category: clean(body.category) || "other",
    counterparty: clean(body.counterparty),
    note: typeof body.note === "string" ? body.note.trim() : "",
  };
  const errors: EntryFormErrs = {};
  const entryOn = parseInputDate(v.entryOn);
  if (!v.entryOn) errors.entryOn = "Hãy nhập ngày thu / chi.";
  else if (!entryOn) errors.entryOn = "Ngày chưa đúng (nhập dạng dd/mm/yyyy).";
  if (!isEntryKind(v.kind)) errors.kind = "Hãy chọn Thu hoặc Chi.";
  const amount = parseMoney(v.amount, false);
  if (amount === undefined) errors.amount = "Hãy nhập số tiền nguyên dương hợp lệ (VNĐ).";
  if (!v.description) errors.description = "Hãy nhập nội dung khoản thu / chi.";
  else if (v.description.length > 200) errors.description = "Nội dung dài tối đa 200 ký tự.";
  if (!isCategory(v.category)) errors.category = "Hạng mục không hợp lệ.";
  if (v.counterparty.length > 120) errors.counterparty = "Tên người nộp/nhận dài tối đa 120 ký tự.";
  if (v.note.length > 400) errors.note = "Ghi chú dài tối đa 400 ký tự.";

  if (
    Object.keys(errors).length > 0 ||
    !entryOn ||
    !isEntryKind(v.kind) ||
    amount === undefined ||
    !isCategory(v.category)
  ) {
    return { ok: false, values: v, errors };
  }
  return {
    ok: true,
    values: {
      entryOn,
      kind: v.kind,
      amount,
      description: v.description,
      category: v.category,
      counterparty: v.counterparty || null,
      note: v.note || null,
    },
  };
}

const EntryFormPage = (p: {
  c: Ctx;
  title: string;
  bookTitle: string;
  action: string;
  v: EntryFormVals;
  e: EntryFormErrs;
  back: string;
  deleteHref?: string;
}) => (
  <Layout title={p.title} loggedIn>
    <a href={p.back} class={`${linkBtn} -ml-3`}>
      ‹ {p.bookTitle}
    </a>
    <PageTitle eyebrow={`${p.c.var.unit.unitName} · ${p.bookTitle}`}>{p.title}</PageTitle>
    <form method="post" action={p.action} class="mt-2 md:max-w-xl" novalidate>
      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="kind" label="Loại khoản" error={p.e.kind}>
          <select id="kind" name="kind" class={inputCls(p.e.kind)}>
            <option value="income" selected={p.v.kind === "income"}>
              Thu (+)
            </option>
            <option value="expense" selected={p.v.kind === "expense"}>
              Chi (−)
            </option>
          </select>
        </Field>
        <DateField id="entry_on" label="Ngày" value={p.v.entryOn} error={p.e.entryOn} />
      </div>

      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="amount" label="Số tiền (VNĐ)" error={p.e.amount}>
          <input
            id="amount"
            name="amount"
            inputmode="numeric"
            value={p.v.amount}
            placeholder="VD: 500000"
            class={inputCls(p.e.amount)}
          />
        </Field>
        <Field id="category" label="Hạng mục" error={p.e.category}>
          <select id="category" name="category" class={inputCls(p.e.category)}>
            {FINANCE_CATEGORIES.map((k) => (
              <option value={k} selected={p.v.category === k}>
                {CATEGORY_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field id="description" label="Nội dung thu / chi" error={p.e.description}>
        <input
          id="description"
          name="description"
          value={p.v.description}
          maxlength={200}
          placeholder="VD: Mua nước uống và bạt trại"
          class={inputCls(p.e.description)}
        />
      </Field>

      <Field
        id="counterparty"
        label="Người nộp / người nhận (không bắt buộc)"
        error={p.e.counterparty}
      >
        <input
          id="counterparty"
          name="counterparty"
          value={p.v.counterparty}
          maxlength={120}
          placeholder="VD: Ban Bảo trợ / Huynh trưởng phụ trách hậu cần"
          class={inputCls(p.e.counterparty)}
        />
      </Field>

      <Field id="note" label="Ghi chú (không bắt buộc)" error={p.e.note}>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxlength={400}
          class={`${inputCls(p.e.note)} py-3`}
        >
          {p.v.note}
        </textarea>
      </Field>

      <div class="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="submit" class={`${btnPrimary} w-full sm:w-auto`}>
          Lưu khoản thu chi
        </button>
        <a href={p.back} class={`${btnSecondary} w-full sm:w-auto`}>
          Hủy
        </a>
      </div>
    </form>
    {p.deleteHref && (
      <div class="mt-8 border-t border-stone-200 pt-6 md:max-w-xl">
        <a href={p.deleteHref} class={`${btnDanger} w-full sm:w-auto`}>
          Xóa khoản này
        </a>
      </div>
    )}
    <script>{raw(DATE_SCRIPT)}</script>
  </Layout>
);

// ---- Routes ----

thuChiRoutes.get("/don-vi/:unit/thu-chi", (c) => renderBookPage(c));

thuChiRoutes.get("/don-vi/:unit/thu-chi/so/moi", (c) => {
  if (!c.var.unit.canManageFinance) return forbidden(c, listPath(c));
  return c.html(
    <BookFormPage
      c={c}
      title="Mở sổ thu chi theo hoạt động"
      action={`${listPath(c)}/so/moi`}
      v={{ title: "", openingBalance: "0", note: "" }}
      e={{}}
      back={listPath(c)}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/so/moi", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const v: BookFormVals = {
    title: clean(body.title),
    openingBalance: clean(body.opening_balance) || "0",
    note: typeof body.note === "string" ? body.note.trim() : "",
  };
  const e: BookFormErrs = {};
  if (!v.title) e.title = "Hãy nhập tên sổ hoạt động (VD: Trại hè, Đại lễ Phật đản).";
  else if (v.title.length > 120) e.title = "Tên sổ dài tối đa 120 ký tự.";
  const bal = parseMoney(v.openingBalance, true);
  if (bal === undefined) e.openingBalance = "Số tiền không hợp lệ.";
  if (v.note.length > 400) e.note = "Ghi chú dài tối đa 400 ký tự.";
  if (Object.keys(e).length > 0 || bal === undefined) {
    return c.html(
      <BookFormPage
        c={c}
        title="Mở sổ thu chi theo hoạt động"
        action={`${listPath(c)}/so/moi`}
        v={v}
        e={e}
        back={listPath(c)}
      />,
      422,
    );
  }
  const [made] = await u.tx
    .insert(financeBook)
    .values({
      unitId: u.unitId,
      title: v.title,
      kind: "activity",
      openingBalance: bal,
      note: v.note || null,
      createdBy: u.leader.id,
    })
    .returning({ id: financeBook.id });
  return c.redirect(`${listPath(c)}/${made?.id ?? ""}?thong-bao=da-luu`, 303);
});

// Virtual main-book routes (used when the unit hasn't written anything to main book yet)
thuChiRoutes.get("/don-vi/:unit/thu-chi/quy-chinh/sua", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const mainBook = (await u.tx.select().from(financeBook).where(eq(financeBook.kind, "main")))[0];
  return c.html(
    <BookFormPage
      c={c}
      title="Sửa số dư đầu kỳ quỹ chính"
      action={`${listPath(c)}/quy-chinh/sua`}
      isMain
      v={{
        title: mainBook?.title ?? "Quỹ chung đơn vị",
        openingBalance: String(mainBook?.openingBalance ?? 0),
        note: mainBook?.note ?? DEFAULT_MAIN_NOTE,
      }}
      e={{}}
      back={listPath(c)}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/quy-chinh/sua", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const v: BookFormVals = {
    title: "Quỹ chung đơn vị",
    openingBalance: clean(body.opening_balance) || "0",
    note: typeof body.note === "string" ? body.note.trim() : "",
  };
  const e: BookFormErrs = {};
  const bal = parseMoney(v.openingBalance, true);
  if (bal === undefined) e.openingBalance = "Số tiền không hợp lệ.";
  if (v.note.length > 400) e.note = "Ghi chú dài tối đa 400 ký tự.";
  if (Object.keys(e).length > 0 || bal === undefined) {
    return c.html(
      <BookFormPage
        c={c}
        title="Sửa số dư đầu kỳ quỹ chính"
        action={`${listPath(c)}/quy-chinh/sua`}
        isMain
        v={v}
        e={e}
        back={listPath(c)}
      />,
      422,
    );
  }
  const book = await ensureMainBook(u);
  await u.tx
    .update(financeBook)
    .set({ openingBalance: bal, note: v.note || null })
    .where(eq(financeBook.id, book.id));
  return c.redirect(`${listPath(c)}?thong-bao=da-luu`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/quy-chinh/them", (c) => {
  if (!c.var.unit.canManageFinance) return forbidden(c, listPath(c));
  return c.html(
    <EntryFormPage
      c={c}
      title="Ghi khoản thu / chi"
      bookTitle="Quỹ chung đơn vị"
      action={`${listPath(c)}/quy-chinh/them`}
      v={{
        entryOn: formatDate(todayVN()),
        kind: "income",
        amount: "",
        description: "",
        category: "dues",
        counterparty: "",
        note: "",
      }}
      e={{}}
      back={listPath(c)}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/quy-chinh/them", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseEntryForm(body);
  if (!parsed.ok) {
    return c.html(
      <EntryFormPage
        c={c}
        title="Ghi khoản thu / chi"
        bookTitle="Quỹ chung đơn vị"
        action={`${listPath(c)}/quy-chinh/them`}
        v={parsed.values}
        e={parsed.errors}
        back={listPath(c)}
      />,
      422,
    );
  }
  const book = await ensureMainBook(u);
  await u.tx.insert(financeEntry).values({
    unitId: u.unitId,
    bookId: book.id,
    ...parsed.values,
    savedBy: u.leader.id,
  });
  return c.redirect(`${listPath(c)}?thong-bao=da-luu`, 303);
});

// Persisted book routes
thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId", async (c) => {
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  return renderBookPage(c, id);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/sua", async (c) => {
  if (!c.var.unit.canManageFinance) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await c.var.unit.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  return c.html(
    <BookFormPage
      c={c}
      title={book.kind === "main" ? "Sửa số dư đầu kỳ quỹ chính" : `Sửa sổ · ${book.title}`}
      action={`${listPath(c)}/${book.id}/sua`}
      isMain={book.kind === "main"}
      v={{
        title: book.title,
        openingBalance: String(book.openingBalance),
        note: book.note ?? "",
      }}
      e={{}}
      back={bookUrl(c, book)}
      deleteHref={book.kind === "activity" ? `${listPath(c)}/${book.id}/xoa` : undefined}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/sua", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const v: BookFormVals = {
    title: book.kind === "main" ? book.title : clean(body.title),
    openingBalance: clean(body.opening_balance) || "0",
    note: typeof body.note === "string" ? body.note.trim() : "",
  };
  const e: BookFormErrs = {};
  if (book.kind !== "main") {
    if (!v.title) e.title = "Hãy nhập tên sổ hoạt động.";
    else if (v.title.length > 120) e.title = "Tên sổ dài tối đa 120 ký tự.";
  }
  const bal = parseMoney(v.openingBalance, true);
  if (bal === undefined) e.openingBalance = "Số tiền không hợp lệ.";
  if (v.note.length > 400) e.note = "Ghi chú dài tối đa 400 ký tự.";
  if (Object.keys(e).length > 0 || bal === undefined) {
    return c.html(
      <BookFormPage
        c={c}
        title={book.kind === "main" ? "Sửa số dư đầu kỳ quỹ chính" : `Sửa sổ · ${book.title}`}
        action={`${listPath(c)}/${book.id}/sua`}
        isMain={book.kind === "main"}
        v={v}
        e={e}
        back={bookUrl(c, book)}
        deleteHref={book.kind === "activity" ? `${listPath(c)}/${book.id}/xoa` : undefined}
      />,
      422,
    );
  }
  await u.tx
    .update(financeBook)
    .set({ title: v.title, openingBalance: bal, note: v.note || null })
    .where(eq(financeBook.id, book.id));
  return c.redirect(`${bookUrl(c, book)}?thong-bao=da-luu`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  if (book.kind === "main") {
    return c.html(
      <Layout title="Không thể xóa quỹ chung" loggedIn>
        <PageTitle eyebrow={u.unitName}>Không thể xóa sổ quỹ chung</PageTitle>
        <p class="mt-3 text-stone-700">
          Sổ Quỹ chung đơn vị luôn được giữ lại. Bạn chỉ có thể xóa các sổ thu chi theo hoạt động.
        </p>
        <a href={listPath(c)} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
          Về trang Thu chi
        </a>
      </Layout>,
      409,
    );
  }
  const entryCount = (
    await u.tx.select({ id: financeEntry.id }).from(financeEntry).where(eq(financeEntry.bookId, id))
  ).length;
  return c.html(
    <Layout title="Xóa sổ hoạt động" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xóa sổ hoạt động này?</PageTitle>
      <div class={`${card} mt-4 md:max-w-xl`}>
        <p class="text-lg font-bold break-words">{book.title}</p>
        <p class="mt-1 text-base text-stone-600">
          Ứng ban đầu: {formatVnd(book.openingBalance)} · {entryCount} khoản thu chi
        </p>
      </div>
      {entryCount > 0 && (
        <p role="note" class={`${notice} mt-4 md:max-w-xl`}>
          Xóa sổ này sẽ xóa luôn {entryCount} khoản thu chi bên trong. Không hoàn lại được.
        </p>
      )}
      <form
        method="post"
        action={`${listPath(c)}/${book.id}/xoa`}
        class="mt-6 flex flex-col gap-3 sm:flex-row md:max-w-xl"
      >
        <button type="submit" class={`${btnDanger} w-full sm:w-auto`}>
          Xác nhận xóa sổ
        </button>
        <a href={bookUrl(c, book)} class={`${btnSecondary} w-full sm:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  if (book.kind === "main") return c.text("Không thể xóa sổ quỹ chung.", 409);
  await u.tx.delete(financeBook).where(eq(financeBook.id, book.id));
  return c.redirect(`${listPath(c)}?thong-bao=da-xoa`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/them", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  return c.html(
    <EntryFormPage
      c={c}
      title="Ghi khoản thu / chi"
      bookTitle={book.title}
      action={`${listPath(c)}/${book.id}/them`}
      v={{
        entryOn: formatDate(todayVN()),
        kind: "income",
        amount: "",
        description: "",
        category: book.kind === "main" ? "dues" : "activity",
        counterparty: "",
        note: "",
      }}
      e={{}}
      back={bookUrl(c, book)}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/them", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseEntryForm(body);
  if (!parsed.ok) {
    return c.html(
      <EntryFormPage
        c={c}
        title="Ghi khoản thu / chi"
        bookTitle={book.title}
        action={`${listPath(c)}/${book.id}/them`}
        v={parsed.values}
        e={parsed.errors}
        back={bookUrl(c, book)}
      />,
      422,
    );
  }
  await u.tx.insert(financeEntry).values({
    unitId: u.unitId,
    bookId: book.id,
    ...parsed.values,
    savedBy: u.leader.id,
  });
  return c.redirect(`${bookUrl(c, book)}?thong-bao=da-luu`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/khoan/:entryId/sua", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const bookId = parseId(c.req.param("bookId"));
  const entryId = parseId(c.req.param("entryId"));
  if (!bookId || !entryId) return missing(c);
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, bookId)))[0];
  const entry = (
    await u.tx
      .select()
      .from(financeEntry)
      .where(and(eq(financeEntry.id, entryId), eq(financeEntry.bookId, bookId)))
  )[0];
  if (!book || !entry) return missing(c);
  return c.html(
    <EntryFormPage
      c={c}
      title="Sửa khoản thu / chi"
      bookTitle={book.title}
      action={`${listPath(c)}/${book.id}/khoan/${entry.id}/sua`}
      v={{
        entryOn: formatDate(entry.entryOn),
        kind: entry.kind,
        amount: String(entry.amount),
        description: entry.description,
        category: entry.category,
        counterparty: entry.counterparty ?? "",
        note: entry.note ?? "",
      }}
      e={{}}
      back={bookUrl(c, book)}
      deleteHref={`${listPath(c)}/${book.id}/khoan/${entry.id}/xoa`}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/khoan/:entryId/sua", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const bookId = parseId(c.req.param("bookId"));
  const entryId = parseId(c.req.param("entryId"));
  if (!bookId || !entryId) return missing(c);
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, bookId)))[0];
  const entry = (
    await u.tx
      .select()
      .from(financeEntry)
      .where(and(eq(financeEntry.id, entryId), eq(financeEntry.bookId, bookId)))
  )[0];
  if (!book || !entry) return missing(c);
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseEntryForm(body);
  if (!parsed.ok) {
    return c.html(
      <EntryFormPage
        c={c}
        title="Sửa khoản thu / chi"
        bookTitle={book.title}
        action={`${listPath(c)}/${book.id}/khoan/${entry.id}/sua`}
        v={parsed.values}
        e={parsed.errors}
        back={bookUrl(c, book)}
        deleteHref={`${listPath(c)}/${book.id}/khoan/${entry.id}/xoa`}
      />,
      422,
    );
  }
  await u.tx
    .update(financeEntry)
    .set({ ...parsed.values, savedBy: u.leader.id, savedAt: new Date() })
    .where(and(eq(financeEntry.id, entry.id), eq(financeEntry.bookId, book.id)));
  return c.redirect(`${bookUrl(c, book)}?thong-bao=da-luu`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/khoan/:entryId/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const bookId = parseId(c.req.param("bookId"));
  const entryId = parseId(c.req.param("entryId"));
  if (!bookId || !entryId) return missing(c);
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, bookId)))[0];
  const entry = (
    await u.tx
      .select()
      .from(financeEntry)
      .where(and(eq(financeEntry.id, entryId), eq(financeEntry.bookId, bookId)))
  )[0];
  if (!book || !entry) return missing(c);
  return c.html(
    <Layout title="Xóa khoản thu chi" loggedIn>
      <PageTitle eyebrow={`${u.unitName} · ${book.title}`}>Xóa khoản thu chi này?</PageTitle>
      <div class={`${card} mt-4 md:max-w-xl`}>
        <p class="text-lg font-bold break-words">{entry.description}</p>
        <p class="mt-1 text-base text-stone-700">
          {entry.kind === "income" ? "Thu +" : "Chi −"}
          {formatVnd(entry.amount)} · {formatDate(entry.entryOn)}
        </p>
      </div>
      <form
        method="post"
        action={`${listPath(c)}/${book.id}/khoan/${entry.id}/xoa`}
        class="mt-6 flex flex-col gap-3 sm:flex-row md:max-w-xl"
      >
        <button type="submit" class={`${btnDanger} w-full sm:w-auto`}>
          Xác nhận xóa
        </button>
        <a href={bookUrl(c, book)} class={`${btnSecondary} w-full sm:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/khoan/:entryId/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.canManageFinance) return forbidden(c, listPath(c));
  const bookId = parseId(c.req.param("bookId"));
  const entryId = parseId(c.req.param("entryId"));
  if (!bookId || !entryId) return missing(c);
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, bookId)))[0];
  if (!book) return missing(c);
  await u.tx
    .delete(financeEntry)
    .where(and(eq(financeEntry.id, entryId), eq(financeEntry.bookId, book.id)));
  return c.redirect(`${bookUrl(c, book)}?thong-bao=da-xoa`, 303);
});
