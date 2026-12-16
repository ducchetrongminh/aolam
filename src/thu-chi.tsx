import { and, asc, desc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import {
  FINANCE_CATEGORIES,
  FINANCE_ENTRY_KINDS,
  type FinanceCategory,
  type FinanceEntryKind,
  financeBook,
  financeEntry,
  member,
} from "./db/schema";
import { parseId } from "./ids";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  noticeOk,
  PageTitle,
} from "./layout";
import { canManageFinance } from "./member-access";
import { formatDate, parseInputDate, todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";

// Phân hệ Thu chi:
// - Tất cả các chức vụ (mọi Huynh trưởng trong đơn vị) đều được XEM để minh bạch tài chính.
// - Chỉ Thủ quỹ được thêm/sửa/xóa khoản thu chi, cập nhật số dư đầu kỳ, và mở thêm sổ/trang thu chi sự kiện.

type Ctx = Context<UnitEnv>;
export const thuChiRoutes = new Hono<UnitEnv>();

const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listPath = (c: Ctx) => `${base(c)}/thu-chi`;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

const CATEGORY_LABEL: Record<FinanceCategory, string> = {
  dues: "Đoàn phí / Quỹ định kỳ",
  donation: "Cúng dường / Đóng góp",
  sponsor: "Tài trợ",
  activity: "Tổ chức sinh hoạt / Sự kiện",
  asset: "Mua sắm khí mãnh",
  food: "Ẩm thực / Hậu cần",
  other: "Khác",
};

const isEntryKind = (s: string): s is FinanceEntryKind =>
  (FINANCE_ENTRY_KINDS as readonly string[]).includes(s);
const isCategory = (s: string): s is FinanceCategory =>
  (FINANCE_CATEGORIES as readonly string[]).includes(s);

export const formatVnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(n)} đ`;

function parseMoney(raw: string, allowZeroOrNeg = false): number | undefined {
  const digits = raw.replace(/[.\s,đ₫]/gi, "");
  if (!/^-?\d{1,10}$/.test(digits)) return undefined;
  const n = Number(digits);
  if (!Number.isSafeInteger(n)) return undefined;
  if (!allowZeroOrNeg && n <= 0) return undefined;
  if (Math.abs(n) > 2_000_000_000) return undefined;
  return n;
}

const forbidden = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Bạn không có quyền làm việc này" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Bạn không có quyền làm việc này</PageTitle>
      <p class="mt-3 text-stone-600">
        Mục Thu chi chỉ do Thủ quỹ của đơn vị cập nhật. Các chức vụ khác được xem toàn bộ số liệu.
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
type EntryRow = typeof financeEntry.$inferSelect & { savedByName: string | null };

/** Ensure the unit always has its 1 main fund book ("Quỹ chung đơn vị") ready. */
async function loadBooks(c: Ctx): Promise<BookRow[]> {
  const u = c.var.unit;
  let books = await u.tx
    .select()
    .from(financeBook)
    .orderBy(asc(financeBook.createdAt), asc(financeBook.id));
  if (!books.some((b) => b.kind === "main")) {
    await u.tx
      .insert(financeBook)
      .values({
        unitId: u.unitId,
        title: "Quỹ chung đơn vị",
        kind: "main",
        openingBalance: 0,
        note: "Sổ quỹ chính theo dõi thu chi thường xuyên và số dư hiện còn của đơn vị.",
        createdBy: u.leader.id,
      })
      .onConflictDoNothing();
    books = await u.tx
      .select()
      .from(financeBook)
      .orderBy(asc(financeBook.createdAt), asc(financeBook.id));
  }
  return books.sort((a, b) =>
    a.kind === "main" ? -1 : b.kind === "main" ? 1 : b.id - a.id,
  );
}

async function renderBookPage(c: Ctx, bookId?: number) {
  const u = c.var.unit;
  const books = await loadBooks(c);
  const activeBook = (bookId ? books.find((b) => b.id === bookId) : undefined) ?? books[0];
  if (!activeBook) return missing(c, "sổ thu chi");

  const kindFilter = clean(c.req.query("loai"));
  const activeKind = isEntryKind(kindFilter) ? kindFilter : "";
  const q = clean(c.req.query("q")).slice(0, 100);
  const noticeMsg = c.req.query("thong-bao");

  const allEntries = (
    await u.tx
      .select({ e: financeEntry, by: member.fullName })
      .from(financeEntry)
      .leftJoin(member, and(eq(member.unitId, financeEntry.unitId), eq(member.id, financeEntry.savedBy)))
      .where(eq(financeEntry.bookId, activeBook.id))
      .orderBy(desc(financeEntry.entryOn), desc(financeEntry.id))
  ).map((r) => ({ ...r.e, savedByName: r.by })) as EntryRow[];

  const totalIncome = allEntries
    .filter((e) => e.kind === "income")
    .reduce((s, e) => s + e.amount, 0);
  const totalExpense = allEntries
    .filter((e) => e.kind === "expense")
    .reduce((s, e) => s + e.amount, 0);
  const currentBalance = activeBook.openingBalance + totalIncome - totalExpense;

  const qLower = q.toLocaleLowerCase("vi");
  const shown = allEntries.filter((e) => {
    if (activeKind && e.kind !== activeKind) return false;
    if (qLower) {
      const hay = [e.description, e.counterparty, e.note, CATEGORY_LABEL[e.category]]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("vi");
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const editable = canManageFinance(u.roles);
  const bookHref = (id: number) => `${listPath(c)}/${id}`;

  return c.html(
    <Layout title={`Thu chi · ${activeBook.title}`} loggedIn wide>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>
          {activeBook.kind === "main"
            ? "Thu chi · Quỹ hiện còn"
            : `Thu chi sự kiện · ${activeBook.title}`}
        </PageTitle>
        {editable && (
          <div class="flex flex-wrap items-center gap-2">
            <a href={`${listPath(c)}/su-kien/moi`} class={`${btnSecondary} whitespace-nowrap`}>
              + Mở trang thu chi sự kiện
            </a>
            <a
              href={`${bookHref(activeBook.id)}/them`}
              class={`${btnPrimary} whitespace-nowrap`}
            >
              + Ghi thu / chi
            </a>
          </div>
        )}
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

      {/* Book tabs: Quỹ chung hiện còn + các trang sự kiện */}
      <nav aria-label="Sổ thu chi" class="mt-4 flex flex-wrap items-center gap-2">
        {books.map((b) => (
          <a
            href={b.kind === "main" ? listPath(c) : bookHref(b.id)}
            aria-current={b.id === activeBook.id ? "page" : undefined}
            class={`inline-flex min-h-10 flex-none items-center justify-center gap-1.5 rounded-full border px-3.5 text-center text-sm font-semibold whitespace-nowrap ${
              b.id === activeBook.id
                ? "border-brand-700 bg-brand-100 text-brand-800"
                : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
            }`}
          >
            <span>{b.kind === "main" ? "Quỹ hiện còn" : b.title}</span>
          </a>
        ))}
      </nav>

      {/* Summary stat cards */}
      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div class="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Số dư đầu kỳ</p>
          <p class="mt-1 text-xl font-bold tabular-nums text-stone-800">
            {formatVnd(activeBook.openingBalance)}
          </p>
        </div>
        <div class="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Tổng thu</p>
          <p class="mt-1 text-xl font-bold tabular-nums text-brand-700">
            +{formatVnd(totalIncome)}
          </p>
        </div>
        <div class="rounded-2xl border border-stone-200 bg-white px-4 py-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-stone-500">Tổng chi</p>
          <p class="mt-1 text-xl font-bold tabular-nums text-red-700">
            −{formatVnd(totalExpense)}
          </p>
        </div>
        <div class="rounded-2xl border border-brand-200 bg-brand-50/70 px-4 py-3">
          <p class="text-xs font-semibold uppercase tracking-wide text-brand-800">
            {activeBook.kind === "main" ? "Hiện còn" : "Còn lại / Chênh lệch"}
          </p>
          <p
            class={`mt-1 text-xl font-bold tabular-nums ${
              currentBalance < 0 ? "text-red-700" : "text-brand-800"
            }`}
          >
            {formatVnd(currentBalance)}
          </p>
        </div>
      </div>

      {activeBook.note && <p class="mt-3 text-sm text-stone-600">{activeBook.note}</p>}

      {editable && (
        <div class="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <a
            href={`${bookHref(activeBook.id)}/sua`}
            class="inline-flex min-h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-3 text-center font-semibold text-stone-700 hover:bg-stone-50"
          >
            {activeBook.kind === "main" ? "Sửa số dư đầu kỳ / ghi chú" : "Sửa thông tin trang sự kiện"}
          </a>
        </div>
      )}

      {!editable && (
        <p class="mt-3 text-sm text-stone-600">
          Mọi Huynh trưởng đều xem được sổ Thu chi để minh bạch tài chính. Chỉ Thủ quỹ mới có quyền
          thêm, sửa hoặc mở trang sự kiện mới.
        </p>
      )}

      <form
        method="get"
        action={activeBook.kind === "main" ? listPath(c) : bookHref(activeBook.id)}
        class="mt-4 flex flex-wrap items-center gap-2"
      >
        <input
          type="search"
          name="q"
          value={q}
          aria-label="Tìm nội dung thu chi hoặc người nộp nhận"
          placeholder="Tìm nội dung, người nộp/nhận, ghi chú..."
          class="min-h-10 min-w-52 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 text-base"
        />
        <select
          name="loai"
          aria-label="Loại thu chi"
          class="min-h-10 w-full flex-none rounded-xl border border-stone-300 bg-white px-3 text-sm sm:w-40"
        >
          <option value="">Tất cả Thu & Chi</option>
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
          <a
            href={activeBook.kind === "main" ? listPath(c) : bookHref(activeBook.id)}
            class={`${btnSecondary} flex-none whitespace-nowrap`}
          >
            Xóa lọc
          </a>
        )}
      </form>

      {shown.length === 0 ? (
        <div class="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-stone-700">
          <p class="font-semibold">
            {activeKind || q
              ? "Không có khoản thu chi nào khớp điều kiện lọc."
              : "Chưa có khoản thu chi nào trong sổ này."}
          </p>
          {editable && !activeKind && !q && (
            <a href={`${bookHref(activeBook.id)}/them`} class={`${btnPrimary} mt-4`}>
              + Ghi khoản thu / chi đầu tiên
            </a>
          )}
        </div>
      ) : (
        <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table class="w-full min-w-[48rem] border-collapse text-left text-base">
            <thead>
              <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                <th class="w-12 px-3 py-3 text-center font-semibold">STT</th>
                <th class="w-28 px-3 py-3 font-semibold">Ngày</th>
                <th class="w-24 px-3 py-3 font-semibold">Loại</th>
                <th class="min-w-56 px-3 py-3 font-semibold">Nội dung</th>
                <th class="w-44 px-3 py-3 font-semibold">Hạng mục</th>
                <th class="w-40 px-3 py-3 font-semibold">Người nộp / nhận</th>
                <th class="w-36 px-3 py-3 text-right font-semibold">Số tiền</th>
                {editable && <th class="w-20 px-3 py-3 text-right font-semibold">Thao tác</th>}
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200">
              {shown.map((e, i) => (
                <tr class="hover:bg-stone-50/70">
                  <td class="px-3 py-2.5 text-center tabular-nums text-stone-500">{i + 1}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">{formatDate(e.entryOn)}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap">
                    <span
                      class={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-center text-xs font-semibold ${
                        e.kind === "income"
                          ? "bg-brand-100 text-brand-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {e.kind === "income" ? "Thu" : "Chi"}
                    </span>
                  </td>
                  <td class="px-3 py-2.5">
                    <p class="font-semibold text-stone-900">{e.description}</p>
                    {e.note && <p class="mt-0.5 text-xs text-stone-600">{e.note}</p>}
                  </td>
                  <td class="px-3 py-2.5 text-sm text-stone-700">{CATEGORY_LABEL[e.category]}</td>
                  <td class="px-3 py-2.5 text-sm text-stone-700">{e.counterparty || "—"}</td>
                  <td
                    class={`px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums ${
                      e.kind === "income" ? "text-brand-700" : "text-red-700"
                    }`}
                  >
                    {e.kind === "income" ? "+" : "−"}
                    {formatVnd(e.amount)}
                  </td>
                  {editable && (
                    <td class="px-3 py-2.5 text-right whitespace-nowrap">
                      <a
                        href={`${listPath(c)}/muc/${e.id}/sua`}
                        class="inline-flex min-h-10 items-center justify-center rounded-lg px-2.5 text-center text-sm font-semibold text-brand-700 hover:bg-brand-50"
                      >
                        Sửa
                      </a>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>,
  );
}

thuChiRoutes.get("/don-vi/:unit/thu-chi", (c) => renderBookPage(c));

// ---- Create / Edit Event Book (Thủ quỹ only) ----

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
  deleteAction?: string;
}) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
    <form method="post" action={p.action} class="mt-4 max-w-xl" novalidate>
      {!p.isMain ? (
        <Field id="title" label="Tên trang thu chi sự kiện" error={p.e.title}>
          <input
            id="title"
            name="title"
            value={p.v.title}
            maxlength={120}
            placeholder="VD: Trại hè 2026, Đại lễ Phật đản, Chu niên đơn vị..."
            class={input}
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
          class={input}
        />
      </Field>
      <Field id="note" label="Ghi chú (không bắt buộc)" error={p.e.note}>
        <textarea id="note" name="note" rows={3} maxlength={400} class={`${input} py-2`}>
          {p.v.note}
        </textarea>
      </Field>
      <div class="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" class={btnPrimary}>
          Lưu
        </button>
        <a href={p.back} class={btnSecondary}>
          Hủy
        </a>
      </div>
    </form>
    {p.deleteAction && (
      <form
        method="post"
        action={p.deleteAction}
        class="mt-6 max-w-xl border-t border-stone-200 pt-5"
      >
        <button type="submit" class={btnDanger}>
          Xóa trang sự kiện này
        </button>
      </form>
    )}
  </Layout>
);

thuChiRoutes.get("/don-vi/:unit/thu-chi/su-kien/moi", (c) => {
  if (!canManageFinance(c.var.unit.roles)) return forbidden(c, listPath(c));
  return c.html(
    <BookFormPage
      c={c}
      title="Mở trang thu chi sự kiện"
      action={`${listPath(c)}/su-kien/moi`}
      v={{ title: "", openingBalance: "0", note: "" }}
      e={{}}
      back={listPath(c)}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/su-kien/moi", async (c) => {
  const u = c.var.unit;
  if (!canManageFinance(u.roles)) return forbidden(c, listPath(c));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const v: BookFormVals = {
    title: clean(body.title).slice(0, 120),
    openingBalance: clean(body.opening_balance) || "0",
    note: clean(body.note).slice(0, 400),
  };
  const e: BookFormErrs = {};
  if (!v.title) e.title = "Hãy nhập tên sự kiện (ví dụ: Trại hè, Phật đản...).";
  const bal = parseMoney(v.openingBalance, true);
  if (bal === undefined) e.openingBalance = "Số tiền không hợp lệ.";
  if (Object.keys(e).length > 0) {
    return c.html(
      <BookFormPage
        c={c}
        title="Mở trang thu chi sự kiện"
        action={`${listPath(c)}/su-kien/moi`}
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
      kind: "event",
      openingBalance: bal as number,
      note: v.note || null,
      createdBy: u.leader.id,
    })
    .returning({ id: financeBook.id });
  return c.redirect(`${listPath(c)}/${made?.id ?? ""}?thong-bao=da-luu`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId", async (c) => {
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  return renderBookPage(c, id);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/sua", async (c) => {
  if (!canManageFinance(c.var.unit.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await c.var.unit.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  return c.html(
    <BookFormPage
      c={c}
      title={book.kind === "main" ? "Sửa số dư đầu kỳ quỹ chính" : `Sửa sự kiện · ${book.title}`}
      action={`${listPath(c)}/${book.id}/sua`}
      isMain={book.kind === "main"}
      v={{
        title: book.title,
        openingBalance: String(book.openingBalance),
        note: book.note ?? "",
      }}
      e={{}}
      back={book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`}
      deleteAction={book.kind === "event" ? `${listPath(c)}/${book.id}/xoa` : undefined}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/sua", async (c) => {
  const u = c.var.unit;
  if (!canManageFinance(u.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const v: BookFormVals = {
    title: book.kind === "main" ? book.title : clean(body.title).slice(0, 120),
    openingBalance: clean(body.opening_balance) || "0",
    note: clean(body.note).slice(0, 400),
  };
  const e: BookFormErrs = {};
  if (!v.title) e.title = "Hãy nhập tên sự kiện.";
  const bal = parseMoney(v.openingBalance, true);
  if (bal === undefined) e.openingBalance = "Số tiền không hợp lệ.";
  if (Object.keys(e).length > 0) {
    return c.html(
      <BookFormPage
        c={c}
        title={book.kind === "main" ? "Sửa số dư đầu kỳ quỹ chính" : `Sửa sự kiện · ${book.title}`}
        action={`${listPath(c)}/${book.id}/sua`}
        isMain={book.kind === "main"}
        v={v}
        e={e}
        back={book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`}
        deleteAction={book.kind === "event" ? `${listPath(c)}/${book.id}/xoa` : undefined}
      />,
      422,
    );
  }
  await u.tx
    .update(financeBook)
    .set({ title: v.title, openingBalance: bal as number, note: v.note || null })
    .where(eq(financeBook.id, book.id));
  const dest = book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`;
  return c.redirect(`${dest}?thong-bao=da-luu`, 303);
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/xoa", async (c) => {
  const u = c.var.unit;
  if (!canManageFinance(u.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book || book.kind === "main") return forbidden(c, listPath(c));
  await u.tx.delete(financeBook).where(eq(financeBook.id, book.id));
  return c.redirect(`${listPath(c)}?thong-bao=da-xoa`, 303);
});

// ---- Add / Edit / Delete Finance Entry (Thủ quỹ only) ----

type EntryVals = {
  entryOn: string;
  kind: string;
  amount: string;
  description: string;
  category: string;
  counterparty: string;
  note: string;
};
type EntryErrs = Partial<Record<keyof EntryVals, string>>;

function parseEntryForm(body: Record<string, unknown>) {
  const v: EntryVals = {
    entryOn: clean(body.entry_on),
    kind: clean(body.kind),
    amount: clean(body.amount),
    description: clean(body.description).slice(0, 200),
    category: clean(body.category) || "other",
    counterparty: clean(body.counterparty).slice(0, 120),
    note: clean(body.note).slice(0, 400),
  };
  const e: EntryErrs = {};
  const entryOn = parseInputDate(v.entryOn);
  if (!entryOn) e.entryOn = "Hãy chọn ngày hợp lệ.";
  if (!isEntryKind(v.kind)) e.kind = "Hãy chọn Thu hoặc Chi.";
  const amount = parseMoney(v.amount, false);
  if (amount === undefined) e.amount = "Hãy nhập số tiền lớn hơn 0.";
  if (!v.description) e.description = "Hãy nhập nội dung thu chi.";
  if (!isCategory(v.category)) e.category = "Hạng mục không hợp lệ.";
  if (Object.keys(e).length > 0) return { ok: false as const, v, e };
  return {
    ok: true as const,
    values: {
      entryOn: entryOn as string,
      kind: v.kind as FinanceEntryKind,
      amount: amount as number,
      description: v.description,
      category: v.category as FinanceCategory,
      counterparty: v.counterparty || null,
      note: v.note || null,
    },
  };
}

const EntryFormPage = (p: {
  c: Ctx;
  bookTitle: string;
  title: string;
  action: string;
  v: EntryVals;
  e: EntryErrs;
  back: string;
  deleteAction?: string;
}) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={`${p.c.var.unit.unitName} · ${p.bookTitle}`}>{p.title}</PageTitle>
    <form method="post" action={p.action} class="mt-4 max-w-xl" novalidate>
      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="kind" label="Loại" error={p.e.kind}>
          <select id="kind" name="kind" class={input}>
            <option value="income" selected={p.v.kind === "income"}>
              Khoản Thu (+)
            </option>
            <option value="expense" selected={p.v.kind === "expense"}>
              Khoản Chi (−)
            </option>
          </select>
        </Field>
        <Field id="entry_on" label="Ngày" error={p.e.entryOn}>
          <input id="entry_on" name="entry_on" type="date" value={p.v.entryOn} class={input} />
        </Field>
      </div>
      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="amount" label="Số tiền (VNĐ)" error={p.e.amount}>
          <input
            id="amount"
            name="amount"
            inputmode="numeric"
            value={p.v.amount}
            placeholder="VD: 500000"
            class={input}
          />
        </Field>
        <Field id="category" label="Hạng mục" error={p.e.category}>
          <select id="category" name="category" class={input}>
            {FINANCE_CATEGORIES.map((cat) => (
              <option value={cat} selected={p.v.category === cat}>
                {CATEGORY_LABEL[cat]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field id="description" label="Nội dung" error={p.e.description}>
        <input
          id="description"
          name="description"
          value={p.v.description}
          maxlength={200}
          placeholder="VD: Thu đoàn phí tháng 12 / Mua nước uống sinh hoạt"
          class={input}
        />
      </Field>
      <Field id="counterparty" label="Người nộp / Người nhận (không bắt buộc)" error={p.e.counterparty}>
        <input
          id="counterparty"
          name="counterparty"
          value={p.v.counterparty}
          maxlength={120}
          class={input}
        />
      </Field>
      <Field id="note" label="Ghi chú (không bắt buộc)" error={p.e.note}>
        <textarea id="note" name="note" rows={3} maxlength={400} class={`${input} py-2`}>
          {p.v.note}
        </textarea>
      </Field>
      <div class="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" class={btnPrimary}>
          Lưu khoản thu chi
        </button>
        <a href={p.back} class={btnSecondary}>
          Hủy
        </a>
      </div>
    </form>
    {p.deleteAction && (
      <form
        method="post"
        action={p.deleteAction}
        class="mt-6 max-w-xl border-t border-stone-200 pt-5"
      >
        <button type="submit" class={btnDanger}>
          Xóa khoản này
        </button>
      </form>
    )}
  </Layout>
);

thuChiRoutes.get("/don-vi/:unit/thu-chi/:bookId/them", async (c) => {
  if (!canManageFinance(c.var.unit.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await c.var.unit.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  return c.html(
    <EntryFormPage
      c={c}
      bookTitle={book.title}
      title="Ghi khoản thu / chi"
      action={`${listPath(c)}/${book.id}/them`}
      v={{
        entryOn: todayVN(),
        kind: "income",
        amount: "",
        description: "",
        category: "dues",
        counterparty: "",
        note: "",
      }}
      e={{}}
      back={book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/:bookId/them", async (c) => {
  const u = c.var.unit;
  if (!canManageFinance(u.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("bookId"));
  if (!id) return missing(c, "sổ thu chi");
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, id)))[0];
  if (!book) return missing(c, "sổ thu chi");
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseEntryForm(body);
  const back = book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`;
  if (!parsed.ok) {
    return c.html(
      <EntryFormPage
        c={c}
        bookTitle={book.title}
        title="Ghi khoản thu / chi"
        action={`${listPath(c)}/${book.id}/them`}
        v={parsed.v}
        e={parsed.e}
        back={back}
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
  return c.redirect(`${back}?thong-bao=da-luu`, 303);
});

thuChiRoutes.get("/don-vi/:unit/thu-chi/muc/:id/sua", async (c) => {
  if (!canManageFinance(c.var.unit.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const entry = (await c.var.unit.tx.select().from(financeEntry).where(eq(financeEntry.id, id)))[0];
  if (!entry) return missing(c);
  const book = (
    await c.var.unit.tx.select().from(financeBook).where(eq(financeBook.id, entry.bookId))
  )[0];
  if (!book) return missing(c);
  const back = book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`;
  return c.html(
    <EntryFormPage
      c={c}
      bookTitle={book.title}
      title="Sửa khoản thu / chi"
      action={`${listPath(c)}/muc/${entry.id}/sua`}
      v={{
        entryOn: entry.entryOn,
        kind: entry.kind,
        amount: String(entry.amount),
        description: entry.description,
        category: entry.category,
        counterparty: entry.counterparty ?? "",
        note: entry.note ?? "",
      }}
      e={{}}
      back={back}
      deleteAction={`${listPath(c)}/muc/${entry.id}/xoa`}
    />,
  );
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/muc/:id/sua", async (c) => {
  const u = c.var.unit;
  if (!canManageFinance(u.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const entry = (await u.tx.select().from(financeEntry).where(eq(financeEntry.id, id)))[0];
  if (!entry) return missing(c);
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, entry.bookId)))[0];
  if (!book) return missing(c);
  const back = book.kind === "main" ? listPath(c) : `${listPath(c)}/${book.id}`;
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseEntryForm(body);
  if (!parsed.ok) {
    return c.html(
      <EntryFormPage
        c={c}
        bookTitle={book.title}
        title="Sửa khoản thu / chi"
        action={`${listPath(c)}/muc/${entry.id}/sua`}
        v={parsed.v}
        e={parsed.e}
        back={back}
        deleteAction={`${listPath(c)}/muc/${entry.id}/xoa`}
      />,
      422,
    );
  }
  await u.tx
    .update(financeEntry)
    .set({ ...parsed.values, savedBy: u.leader.id, savedAt: new Date() })
    .where(eq(financeEntry.id, entry.id));
  return c.redirect(`${back}?thong-bao=da-luu`, 303);
});

thuChiRoutes.post("/don-vi/:unit/thu-chi/muc/:id/xoa", async (c) => {
  const u = c.var.unit;
  if (!canManageFinance(u.roles)) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const entry = (await u.tx.select().from(financeEntry).where(eq(financeEntry.id, id)))[0];
  if (!entry) return missing(c);
  const book = (await u.tx.select().from(financeBook).where(eq(financeBook.id, entry.bookId)))[0];
  await u.tx.delete(financeEntry).where(eq(financeEntry.id, entry.id));
  const back = book?.kind === "event" ? `${listPath(c)}/${book.id}` : listPath(c);
  return c.redirect(`${back}?thong-bao=da-xoa`, 303);
});
