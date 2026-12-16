import { and, desc, eq, isNull } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import {
  DOC_KINDS,
  DOC_STATUSES,
  type DocKind,
  type DocStatus,
  member,
  troop,
  troopDocument,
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
import { canEditAsset } from "./member-access";
import { formatDate, parseInputDate, todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";

// Sổ Văn thư theo từng Đoàn hoặc Cả đơn vị: lưu công văn đến/đi, biên bản, kế hoạch, quyết định.
// Ai trong đơn vị cũng xem được; Ban Thường vụ sửa được tất cả, Huynh trưởng Đoàn sửa được Đoàn mình.

type Ctx = Context<UnitEnv>;
export const vanThuRoutes = new Hono<UnitEnv>();

const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listPath = (c: Ctx) => `${base(c)}/van-thu`;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

const KIND_LABEL: Record<DocKind, string> = {
  incoming: "Công văn đến",
  outgoing: "Công văn đi",
  minutes: "Biên bản",
  plan: "Kế hoạch",
  decision: "Quyết định",
  other: "Khác",
};

const STATUS_LABEL: Record<DocStatus, string> = {
  draft: "Đang soạn",
  active: "Đang thực hiện",
  archived: "Đã lưu trữ",
};

const STATUS_STYLE: Record<DocStatus, string> = {
  draft: "border-amber-300 bg-amber-50 text-amber-900",
  active: "border-brand-600/40 bg-brand-50 text-brand-800",
  archived: "border-stone-300 bg-stone-100 text-stone-700",
};

const NEXT_STATUS: Record<DocStatus, DocStatus> = {
  draft: "active",
  active: "archived",
  archived: "draft",
};

const isKind = (s: string): s is DocKind => (DOC_KINDS as readonly string[]).includes(s);
const isStatus = (s: string): s is DocStatus => (DOC_STATUSES as readonly string[]).includes(s);

type TroopRow = { id: number; name: string };
type DocRow = typeof troopDocument.$inferSelect & { savedByName: string | null };

async function loadTroops(c: Ctx): Promise<TroopRow[]> {
  return (await c.var.unit.tx.select({ id: troop.id, name: troop.name }).from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
}

function resolveTab(c: Ctx, troops: TroopRow[], raw: string | undefined): number | null {
  if (raw === "don-vi") return null;
  if (raw !== undefined) {
    const id = parseId(raw);
    if (id && troops.some((t) => t.id === id)) return id;
  }
  const active = c.var.unit.activeTroop;
  if (active && troops.some((t) => t.id === active.id)) return active.id;
  return null;
}

function tabHref(c: Ctx, tab: number | null, kind?: string, q?: string): string {
  const p = new URLSearchParams();
  if (tab === null) {
    if (c.var.unit.activeTroop) p.set("doan", "don-vi");
  } else {
    p.set("doan", String(tab));
  }
  if (kind) p.set("loai", kind);
  if (q) p.set("q", q);
  const s = p.toString();
  return s ? `${listPath(c)}?${s}` : listPath(c);
}

const forbidden = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Bạn không có quyền làm việc này" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Bạn không có quyền làm việc này</PageTitle>
      <p class="mt-3 text-stone-600">
        Văn thư của cả đơn vị do Ban Thường vụ sửa; văn thư của một Đoàn do Ban Thường vụ hoặc Huynh
        trưởng phụ trách Đoàn đó sửa.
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
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có văn thư này trong đơn vị.</p>
      <a href={listPath(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về sổ văn thư
      </a>
    </Layout>,
    404,
  );

vanThuRoutes.get("/don-vi/:unit/van-thu", async (c) => {
  const u = c.var.unit;
  const troops = await loadTroops(c);
  const tab = resolveTab(c, troops, c.req.query("doan"));
  const kindFilter = clean(c.req.query("loai"));
  const activeKind = isKind(kindFilter) ? kindFilter : "";
  const q = clean(c.req.query("q")).slice(0, 100);
  const noticeMsg = c.req.query("thong-bao");

  const allDocs = (
    await u.tx
      .select({ d: troopDocument, by: member.fullName })
      .from(troopDocument)
      .leftJoin(member, and(eq(member.unitId, troopDocument.unitId), eq(member.id, troopDocument.savedBy)))
      .orderBy(desc(troopDocument.issuedOn), desc(troopDocument.id))
  ).map((r) => ({ ...r.d, savedByName: r.by })) as DocRow[];

  const countOf = (id: number | null) => allDocs.filter((d) => d.troopId === id).length;
  const qLower = q.toLocaleLowerCase("vi");
  const rows = allDocs.filter((d) => {
    if (d.troopId !== tab) return false;
    if (activeKind && d.kind !== activeKind) return false;
    if (qLower) {
      const hay = [d.code, d.title, d.correspondent, d.note].filter(Boolean).join(" ").toLocaleLowerCase("vi");
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  // When inside a Đoàn workspace, show only that Đoàn + Cả đơn vị to keep the screen focused.
  const visibleTroops = u.activeTroop
    ? troops.filter((t) => t.id === u.activeTroop?.id || t.id === tab)
    : troops;
  const tabs: { id: number | null; name: string }[] = u.activeTroop
    ? [...visibleTroops, { id: null, name: "Cả đơn vị" }]
    : [{ id: null, name: "Cả đơn vị" }, ...visibleTroops];

  const activeTroopName = tab === null ? "Cả đơn vị" : troops.find((t) => t.id === tab)?.name ?? "";
  const editable = canEditAsset(u.roles, tab);
  const addHref = `${listPath(c)}/them${tab === null ? "?doan=don-vi" : `?doan=${tab}`}`;

  return c.html(
    <Layout title="Văn thư" loggedIn wide>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>
          {tab === null ? "Văn thư · Cả đơn vị" : `Văn thư · Đoàn ${activeTroopName}`}
        </PageTitle>
        <div class="flex flex-wrap items-center gap-2">
          <a href={`${base(c)}/tep`} class={`${btnSecondary} whitespace-nowrap`}>
            Kho tệp Google Drive ›
          </a>
          {editable && (
            <a href={addHref} class={`${btnPrimary} whitespace-nowrap`}>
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

      <nav
        aria-label="Phạm vi văn thư"
        class="mt-4 flex flex-nowrap gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible"
      >
        {tabs.map((t) => (
          <a
            href={tabHref(c, t.id, activeKind, q)}
            aria-current={t.id === tab ? "page" : undefined}
            class={`inline-flex min-h-11 flex-none items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap ${
              t.id === tab
                ? "border-brand-700 bg-brand-100 text-brand-800"
                : "border-stone-300 text-stone-800 hover:bg-stone-50"
            }`}
          >
            {t.name} ({countOf(t.id)})
          </a>
        ))}
      </nav>

      <form method="get" action={listPath(c)} class="mt-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="doan" value={tab === null ? "don-vi" : String(tab)} />
        <input
          type="search"
          name="q"
          value={q}
          aria-label="Tìm theo số hiệu, trích yếu, nơi gửi nhận"
          placeholder="Tìm số hiệu, trích yếu, nơi gửi/nhận"
          class="min-h-12 min-w-52 flex-1 rounded-xl border border-stone-300 bg-white px-4 text-base"
        />
        <select
          name="loai"
          aria-label="Loại văn thư"
          class="min-h-12 w-full flex-none rounded-xl border border-stone-300 bg-white px-3 text-base sm:w-48"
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

      {!editable && (
        <p class="mt-3 text-sm text-stone-600">
          Bạn đang ở chế độ chỉ xem.{" "}
          {tab === null
            ? "Văn thư cả đơn vị do Ban Thường vụ cập nhật."
            : "Văn thư của Đoàn do Ban Thường vụ hoặc Huynh trưởng phụ trách Đoàn đó cập nhật."}
        </p>
      )}

      {rows.length === 0 ? (
        <div class="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-stone-700">
          <p class="font-semibold">
            {activeKind || q ? "Không có văn thư khớp điều kiện lọc." : "Chưa có văn thư nào."}
          </p>
          <p class="mt-1 text-base text-stone-600">
            Lưu công văn đến/đi, biên bản họp Đoàn, kế hoạch sinh hoạt hoặc quyết định tại đây.
          </p>
          {editable && !activeKind && !q && (
            <a href={addHref} class={`${btnPrimary} mt-4`}>
              Thêm văn thư đầu tiên
            </a>
          )}
        </div>
      ) : (
        <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table class="w-full min-w-[48rem] border-collapse text-left text-base">
            <thead>
              <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                <th class="w-12 px-3 py-3 font-semibold">STT</th>
                <th class="w-32 px-3 py-3 font-semibold">Số hiệu</th>
                <th class="w-32 px-3 py-3 font-semibold">Ngày</th>
                <th class="w-36 px-3 py-3 font-semibold">Loại</th>
                <th class="min-w-60 px-3 py-3 font-semibold">Trích yếu</th>
                <th class="min-w-40 px-3 py-3 font-semibold">Nơi gửi / nhận</th>
                <th class="w-40 px-3 py-3 font-semibold">Trạng thái</th>
                {editable && <th class="w-24 px-3 py-3 text-right font-semibold">Thao tác</th>}
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200">
              {rows.map((d, i) => (
                <tr class="hover:bg-stone-50/70">
                  <td class="px-3 py-3 tabular-nums text-stone-500">{i + 1}</td>
                  <td class="px-3 py-3 font-mono text-sm text-stone-700">{d.code || "—"}</td>
                  <td class="px-3 py-3 whitespace-nowrap tabular-nums">{formatDate(d.issuedOn)}</td>
                  <td class="px-3 py-3 whitespace-nowrap">
                    <span class="rounded-md bg-stone-100 px-2 py-0.5 text-sm font-medium text-stone-800">
                      {KIND_LABEL[d.kind]}
                    </span>
                  </td>
                  <td class="px-3 py-3">
                    <p class="font-semibold text-stone-900">{d.title}</p>
                    {d.note && <p class="mt-0.5 text-sm text-stone-600">{d.note}</p>}
                  </td>
                  <td class="px-3 py-3 text-stone-700">{d.correspondent || "—"}</td>
                  <td class="px-3 py-3 whitespace-nowrap">
                    {editable ? (
                      <form method="post" action={`${listPath(c)}/${d.id}/trang-thai`}>
                        <input
                          type="hidden"
                          name="next"
                          value={tabHref(c, tab, activeKind, q)}
                        />
                        <button
                          type="submit"
                          title="Bấm để đổi trạng thái"
                          class={`inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3 text-sm font-semibold ${STATUS_STYLE[d.status]}`}
                        >
                          {STATUS_LABEL[d.status]}
                        </button>
                      </form>
                    ) : (
                      <span
                        class={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-semibold ${STATUS_STYLE[d.status]}`}
                      >
                        {STATUS_LABEL[d.status]}
                      </span>
                    )}
                  </td>
                  {editable && (
                    <td class="px-3 py-3 text-right whitespace-nowrap">
                      <a
                        href={`${listPath(c)}/${d.id}/sua`}
                        class="inline-flex min-h-10 items-center rounded-lg px-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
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
});

type DocFormValues = {
  troopId: string;
  code: string;
  kind: string;
  title: string;
  issuedOn: string;
  correspondent: string;
  status: string;
  note: string;
};

type DocFormErrors = Partial<Record<keyof DocFormValues, string>>;

function parseDocForm(
  body: Record<string, unknown>,
  writableTroops: { id: number | null; name: string }[],
): { ok: true; values: {
  troopId: number | null;
  code: string | null;
  kind: DocKind;
  title: string;
  issuedOn: string;
  correspondent: string | null;
  status: DocStatus;
  note: string | null;
} } | { ok: false; values: DocFormValues; errors: DocFormErrors } {
  const v: DocFormValues = {
    troopId: clean(body.troop_id),
    code: clean(body.code).slice(0, 60),
    kind: clean(body.kind),
    title: clean(body.title).slice(0, 200),
    issuedOn: clean(body.issued_on),
    correspondent: clean(body.correspondent).slice(0, 140),
    status: clean(body.status) || "active",
    note: clean(body.note).slice(0, 500),
  };
  const errors: DocFormErrors = {};
  const parsedTroopId = v.troopId === "" || v.troopId === "don-vi" ? null : parseId(v.troopId) ?? -1;
  if (!writableTroops.some((t) => t.id === parsedTroopId)) {
    errors.troopId = "Hãy chọn phạm vi văn thư hợp lệ.";
  }
  if (!isKind(v.kind)) errors.kind = "Hãy chọn loại văn thư.";
  if (!v.title) errors.title = "Hãy nhập trích yếu văn thư.";
  const issued = parseInputDate(v.issuedOn);
  if (!issued) errors.issuedOn = "Hãy chọn ngày văn bản hợp lệ.";
  if (!isStatus(v.status)) errors.status = "Trạng thái không hợp lệ.";

  if (Object.keys(errors).length > 0) return { ok: false, values: v, errors };
  return {
    ok: true,
    values: {
      troopId: parsedTroopId,
      code: v.code || null,
      kind: v.kind as DocKind,
      title: v.title,
      issuedOn: issued as string,
      correspondent: v.correspondent || null,
      status: v.status as DocStatus,
      note: v.note || null,
    },
  };
}

function writableScopes(c: Ctx, troops: TroopRow[]) {
  return [
    ...(canEditAsset(c.var.unit.roles, null)
      ? [{ id: null as number | null, name: "Cả đơn vị" }]
      : []),
    ...troops.filter((t) => canEditAsset(c.var.unit.roles, t.id)),
  ];
}

const DocFormPage = (p: {
  c: Ctx;
  title: string;
  action: string;
  scopes: { id: number | null; name: string }[];
  v: DocFormValues;
  e: DocFormErrors;
  back: string;
  deleteAction?: string;
}) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
    <form method="post" action={p.action} class="mt-4 max-w-xl" novalidate>
      {p.scopes.length > 1 ? (
        <Field id="troop_id" label="Thuộc về" error={p.e.troopId}>
          <select id="troop_id" name="troop_id" class={input}>
            {p.scopes.map((s) => {
              const val = s.id === null ? "don-vi" : String(s.id);
              return (
                <option value={val} selected={p.v.troopId === val}>
                  {s.id === null ? s.name : `Đoàn ${s.name}`}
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
          <select id="kind" name="kind" class={input}>
            {DOC_KINDS.map((k) => (
              <option value={k} selected={p.v.kind === k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="issued_on" label="Ngày văn bản" error={p.e.issuedOn}>
          <input
            id="issued_on"
            name="issued_on"
            type="date"
            value={p.v.issuedOn}
            class={input}
          />
        </Field>
      </div>

      <div class="grid gap-x-4 md:grid-cols-2">
        <Field id="code" label="Số hiệu (không bắt buộc)" error={p.e.code}>
          <input
            id="code"
            name="code"
            value={p.v.code}
            maxlength={60}
            placeholder="VD: 05/TB-GĐPT"
            class={input}
          />
        </Field>
        <Field id="status" label="Trạng thái" error={p.e.status}>
          <select id="status" name="status" class={input}>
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
          class={input}
        />
      </Field>

      <Field id="correspondent" label="Nơi gửi / nơi nhận (không bắt buộc)" error={p.e.correspondent}>
        <input
          id="correspondent"
          name="correspondent"
          value={p.v.correspondent}
          maxlength={140}
          placeholder="VD: Ban Hướng dẫn / Phụ huynh Đoàn"
          class={input}
        />
      </Field>

      <Field id="note" label="Ghi chú (không bắt buộc)" error={p.e.note}>
        <textarea id="note" name="note" rows={3} maxlength={500} class={`${input} py-2`}>
          {p.v.note}
        </textarea>
      </Field>

      <div class="mt-6 flex flex-wrap items-center gap-3">
        <button type="submit" class={btnPrimary}>
          Lưu văn thư
        </button>
        <a href={p.back} class={btnSecondary}>
          Hủy
        </a>
      </div>
    </form>
    {p.deleteAction && (
      <form method="post" action={p.deleteAction} class="mt-6 max-w-xl border-t border-stone-200 pt-5">
        <button type="submit" class={btnDanger}>
          Xóa văn thư này
        </button>
      </form>
    )}
  </Layout>
);

vanThuRoutes.get("/don-vi/:unit/van-thu/them", async (c) => {
  const troops = await loadTroops(c);
  const scopes = writableScopes(c, troops);
  if (scopes.length === 0) return forbidden(c, listPath(c));
  const preferred = resolveTab(c, troops, c.req.query("doan"));
  const initialScope = scopes.some((s) => s.id === preferred) ? preferred : (scopes[0]?.id ?? null);
  return c.html(
    <DocFormPage
      c={c}
      title="Thêm văn thư"
      action={`${listPath(c)}/them`}
      scopes={scopes}
      v={{
        troopId: initialScope === null ? "don-vi" : String(initialScope),
        code: "",
        kind: "plan",
        title: "",
        issuedOn: todayVN(),
        correspondent: "",
        status: "active",
        note: "",
      }}
      e={{}}
      back={tabHref(c, initialScope)}
    />,
  );
});

vanThuRoutes.post("/don-vi/:unit/van-thu/them", async (c) => {
  const u = c.var.unit;
  const troops = await loadTroops(c);
  const scopes = writableScopes(c, troops);
  if (scopes.length === 0) return forbidden(c, listPath(c));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseDocForm(body, scopes);
  if (!parsed.ok) {
    return c.html(
      <DocFormPage
        c={c}
        title="Thêm văn thư"
        action={`${listPath(c)}/them`}
        scopes={scopes}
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
    savedBy: u.leader.id,
  });
  const dest = new URL(tabHref(c, parsed.values.troopId), "http://x");
  dest.searchParams.set("thong-bao", "da-luu");
  return c.redirect(`${dest.pathname}${dest.search}`, 303);
});

vanThuRoutes.get("/don-vi/:unit/van-thu/:id/sua", async (c) => {
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await c.var.unit.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditAsset(c.var.unit.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  const troops = await loadTroops(c);
  const scopes = writableScopes(c, troops);
  return c.html(
    <DocFormPage
      c={c}
      title="Sửa văn thư"
      action={`${listPath(c)}/${row.id}/sua`}
      scopes={scopes}
      v={{
        troopId: row.troopId === null ? "don-vi" : String(row.troopId),
        code: row.code ?? "",
        kind: row.kind,
        title: row.title,
        issuedOn: row.issuedOn,
        correspondent: row.correspondent ?? "",
        status: row.status,
        note: row.note ?? "",
      }}
      e={{}}
      back={tabHref(c, row.troopId)}
      deleteAction={`${listPath(c)}/${row.id}/xoa`}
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
  if (!canEditAsset(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  const troops = await loadTroops(c);
  const scopes = writableScopes(c, troops);
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = parseDocForm(body, scopes);
  if (!parsed.ok) {
    return c.html(
      <DocFormPage
        c={c}
        title="Sửa văn thư"
        action={`${listPath(c)}/${row.id}/sua`}
        scopes={scopes}
        v={parsed.values}
        e={parsed.errors}
        back={tabHref(c, row.troopId)}
        deleteAction={`${listPath(c)}/${row.id}/xoa`}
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
      savedBy: u.leader.id,
      savedAt: new Date(),
    })
    .where(eq(troopDocument.id, row.id));
  const dest = new URL(tabHref(c, parsed.values.troopId), "http://x");
  dest.searchParams.set("thong-bao", "da-luu");
  return c.redirect(`${dest.pathname}${dest.search}`, 303);
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/trang-thai", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditAsset(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  await u.tx
    .update(troopDocument)
    .set({ status: NEXT_STATUS[row.status], savedBy: u.leader.id, savedAt: new Date() })
    .where(eq(troopDocument.id, row.id));
  const body = (await c.req.parseBody()) as Record<string, unknown>;
  const next = typeof body.next === "string" && body.next.startsWith(listPath(c)) ? body.next : tabHref(c, row.troopId);
  return c.redirect(next, 303);
});

vanThuRoutes.post("/don-vi/:unit/van-thu/:id/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listPath(c));
  const id = parseId(c.req.param("id"));
  if (!id) return missing(c);
  const row = (await u.tx.select().from(troopDocument).where(eq(troopDocument.id, id)))[0];
  if (!row) return missing(c);
  if (!canEditAsset(u.roles, row.troopId)) return forbidden(c, tabHref(c, row.troopId));
  await u.tx.delete(troopDocument).where(
    and(
      eq(troopDocument.id, row.id),
      row.troopId === null ? isNull(troopDocument.troopId) : eq(troopDocument.troopId, row.troopId),
    ),
  );
  const dest = new URL(tabHref(c, row.troopId), "http://x");
  dest.searchParams.set("thong-bao", "da-xoa");
  return c.redirect(`${dest.pathname}${dest.search}`, 303);
});
