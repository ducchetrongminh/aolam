import { sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Tx } from "./db/client";
import { member, squad, troop } from "./db/schema";
import { FILE_ERROR_TEXT, FileError, readTable } from "./import-file";
import {
  classify,
  fingerprint,
  type Header,
  IMPORT_COLUMNS,
  longDate,
  type ParsedRow,
  type Preview,
  type PreviewRow,
  parseRows,
  type UnitData,
} from "./import-rows";
import { importTemplate } from "./import-template";
import { managersOnly } from "./invite";
import {
  btnOutline,
  btnPrimary,
  btnSecondary,
  Layout,
  notice,
  noticeOk,
  PageTitle,
} from "./layout";
import { CAMPS, campOnCol, LEVELS, type LevelCode, levelOnCol } from "./levels";
import { todayVN } from "./member-rules";
import { fillRegisterNo } from "./register-no";
import type { UnitEnv } from "./unit";
import { type Cell, MAX_FILE_BYTES, type Row } from "./xlsx";

// Spec 003: import Đoàn sinh from the template file. Task T3: the start page, the template, and
// upload → preview. Nothing of an import is stored (ADR 0012, amendment): the preview page carries
// the template-column cells and the preview's fingerprint in its confirm form (T4).

type Ctx = Context<UnitEnv>;
const collator = new Intl.Collator("vi");
const start = (c: Ctx) => `/don-vi/${c.var.unit.unitId}/nhap-doan-sinh`;

export const importRoutes = new Hono<UnitEnv>();
importRoutes.use("/don-vi/:unit/nhap-doan-sinh", managersOnly);
importRoutes.use("/don-vi/:unit/nhap-doan-sinh/*", managersOnly);

/** The unit's Đoàn, Đội/Chúng/Đàn and Đoàn sinh (any status), as `classify` needs them. */
export async function unitData(tx: Tx): Promise<UnitData> {
  // One after another: a transaction is one connection (pg refuses overlapping queries from v9).
  const troops = await tx
    .select({ id: troop.id, name: troop.name, branch: troop.branch, gender: troop.gender })
    .from(troop);
  const squads = await tx
    .select({ id: squad.id, troopId: squad.troopId, name: squad.name, kind: squad.kind })
    .from(squad);
  const members = await tx
    .select({ kind: member.kind, fullName: member.fullName, birthDate: member.birthDate })
    .from(member);
  troops.sort((a, b) => collator.compare(a.name, b.name));
  return {
    troops,
    squads,
    members: members
      .filter((m) => m.kind === "doan_sinh" && m.birthDate)
      .map((m) => ({ fullName: m.fullName, birthDate: m.birthDate as string })),
  };
}

/**
 * The cells the confirm form carries: for each data row, its row number and its cells in
 * `IMPORT_COLUMNS` order. Only template columns, never an ignored one (AC M1, F9).
 */
export type TemplateRow = { n: number; c: (Cell | null)[] };

export function templateRows(rows: Row[], header: Header, keep: Set<number>): TemplateRow[] {
  // `header.keys` is sparse: only template columns have an entry (an extra column has none).
  const at = new Map<string, number>();
  header.keys.forEach((k, i) => {
    if (k) at.set(k, i);
  });
  return rows
    .filter((r) => keep.has(r.n))
    .map((r) => ({
      n: r.n,
      c: IMPORT_COLUMNS.map((col) => {
        const i = at.get(col.key);
        return (i !== undefined && r.cells[i]) || null;
      }),
    }));
}

// ---- Start page ----

const FILE_JS = raw(`<script>
document.querySelectorAll("[data-file]").forEach(function (w) {
  var i = w.querySelector("input"), s = w.querySelector("[data-name]");
  i.addEventListener("change", function () {
    s.textContent = i.files.length ? i.files[0].name : "Chưa chọn file";
    s.className = s.dataset[i.files.length ? "chosen" : "empty"];
  });
});
</script>`);

const DownloadIcon = () => (
  <svg
    viewBox="0 0 24 24"
    class="mr-2 size-6"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" />
  </svg>
);

const StartPage = (p: { c: Ctx; error?: string; top?: string }) => {
  const empty = "min-w-0 truncate text-base text-stone-500";
  const chosen = "min-w-0 truncate text-base text-stone-800";
  return (
    <Layout title="Nhập Đoàn sinh từ file" loggedIn>
      <PageTitle eyebrow={p.c.var.unit.unitName}>Nhập Đoàn sinh từ file</PageTitle>
      {p.top && (
        <p role="status" class={`${noticeOk} mt-5 md:max-w-xl`}>
          {p.top}
        </p>
      )}
      <div class="mt-6 md:max-w-xl">
        <a href={`${start(p.c)}/file-mau.xlsx`} class={`${btnOutline} w-full md:w-auto`}>
          <DownloadIcon />
          Tải file mẫu
        </a>
        <p class="mt-3 text-base text-stone-700">
          Điền file mẫu bằng Excel. Hoặc mở bằng Google Sheets, điền, rồi chọn{" "}
          <b class="font-semibold whitespace-nowrap">Tệp → Tải xuống</b> →{" "}
          <span class="whitespace-nowrap">.xlsx hoặc .csv</span>.
        </p>
      </div>
      <form
        method="post"
        action={start(p.c)}
        enctype="multipart/form-data"
        class="mt-8 md:max-w-xl"
      >
        <p id="file-label" class="block font-semibold">
          File đã điền
          <span class="block text-sm font-normal text-stone-500">
            .xlsx hoặc .csv, tối đa 100 Đoàn sinh
          </span>
        </p>
        <div
          data-file
          class={`mt-1 flex min-h-12 items-center gap-3 rounded-xl border ${p.error ? "border-red-600" : "border-stone-300"} bg-white p-1.5`}
        >
          <label class="inline-flex min-h-11 flex-none cursor-pointer items-center rounded-lg bg-stone-100 px-4 text-base font-semibold text-stone-800 hover:bg-stone-200 focus-within:outline-2 focus-within:outline-brand-700">
            Chọn file
            <input
              type="file"
              name="file"
              accept=".xlsx,.csv"
              required
              aria-labelledby="file-label"
              aria-invalid={p.error ? "true" : undefined}
              aria-describedby={p.error ? "file-error" : undefined}
              class="sr-only"
            />
          </label>
          <span data-name data-empty={empty} data-chosen={chosen} class={empty}>
            Chưa chọn file
          </span>
        </div>
        {p.error && (
          <span id="file-error" role="alert" class="mt-1 block text-base font-normal text-red-700">
            {p.error}
          </span>
        )}
        <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          Xem trước
        </button>
      </form>
      {FILE_JS}
    </Layout>
  );
};

const NoTroop = (p: { c: Ctx }) => (
  <Layout title="Nhập Đoàn sinh từ file" loggedIn>
    <PageTitle eyebrow={p.c.var.unit.unitName}>Nhập Đoàn sinh từ file</PageTitle>
    <div class="mt-6 md:max-w-xl">
      <p class="text-lg font-semibold">Đơn vị chưa có Đoàn nào.</p>
      <p class="mt-2 text-base text-stone-700">
        Mỗi Đoàn sinh phải thuộc một Đoàn. Hãy tạo các Đoàn trước, rồi nhập file.
      </p>
      <a href={`/don-vi/${p.c.var.unit.unitId}/doan`} class={`${btnPrimary} mt-6 w-full md:w-auto`}>
        Tạo Đoàn
      </a>
    </div>
  </Layout>
);

const hasTroop = async (tx: Tx) =>
  (await tx.select({ id: troop.id }).from(troop).limit(1)).length > 0;

importRoutes.get("/don-vi/:unit/nhap-doan-sinh", async (c) => {
  if (!(await hasTroop(c.var.unit.tx))) return c.html(<NoTroop c={c} />);
  const cancelled = c.req.query("da-huy") !== undefined;
  return c.html(<StartPage c={c} top={cancelled ? "Đã hủy, không có gì được thêm." : undefined} />);
});

importRoutes.get("/don-vi/:unit/nhap-doan-sinh/file-mau.xlsx", async (c) => {
  const { troops } = await unitData(c.var.unit.tx);
  return c.body(importTemplate(troops.map((t) => t.name)) as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": 'attachment; filename="mau-nhap-doan-sinh.xlsx"',
    "Cache-Control": "no-store",
  });
});

// ---- Upload → preview ----

// The body is read whole by the platform: refuse an oversized one, or one of unknown size, before
// parsing it (AC F5). Browsers always send Content-Length for a form.
const uploadSizeOk = (c: Context) => {
  const header = c.req.header("content-length");
  const len = header === undefined ? Number.NaN : Number(header);
  return Number.isFinite(len) && len >= 0 && len <= MAX_FILE_BYTES + 64 * 1024;
};

/**
 * Runs before `unitGuard` (src/unit.tsx): reads the upload's body before the request's transaction
 * opens, so a slow upload does not hold a database connection. Hono caches the parsed body.
 */
export const readUploadFirst = createMiddleware(async (c, next) => {
  if (
    c.req.method === "POST" &&
    /^\/don-vi\/[^/]+\/nhap-doan-sinh$/.test(c.req.path) &&
    uploadSizeOk(c)
  )
    await c.req.parseBody();
  await next();
});

importRoutes.post("/don-vi/:unit/nhap-doan-sinh", async (c) => {
  const tx = c.var.unit.tx;
  if (!(await hasTroop(tx))) return c.html(<NoTroop c={c} />);
  const again = (error: string) => c.html(<StartPage c={c} error={error} />, 422);
  if (!uploadSizeOk(c)) return again(FILE_ERROR_TEXT.too_big);
  const file = (await c.req.parseBody()).file;
  if (!(file instanceof File) || file.size === 0) return again("Hãy chọn file đã điền.");
  if (file.size > MAX_FILE_BYTES) return again(FILE_ERROR_TEXT.too_big);

  let rows: Row[];
  try {
    rows = await readTable(file.name, new Uint8Array(await file.arrayBuffer()));
  } catch (e) {
    if (e instanceof FileError) return again(FILE_ERROR_TEXT[e.code]);
    throw e;
  }
  const today = todayVN();
  const { header, rows: parsed } = parseRows(rows, today);
  if (header.errors.length) return again(header.errors.join(" "));
  if (parsed.length === 0) return again("File chưa có Đoàn sinh nào: hãy điền từ dòng 2.");

  const unit = await unitData(tx);
  const preview = classify(parsed, unit, today);
  const cells = templateRows(rows, header, new Set(parsed.map((p) => p.n)));
  c.header("Cache-Control", "no-store");
  return c.html(
    <PreviewPage
      c={c}
      unit={unit}
      preview={preview}
      ignored={header.ignored}
      cells={JSON.stringify(cells)}
      fp={await fingerprint(preview)}
    />,
  );
});

// ---- Preview page (also used by T4 when the data changed) ----

const ErrIcon = () => (
  <svg viewBox="0 0 20 20" class="mt-0.5 size-5 flex-none" fill="currentColor" aria-hidden="true">
    <path
      fill-rule="evenodd"
      d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.3 7.2a1 1 0 0 0-1.4 1.4L8.6 10l-1.7 1.4a1 1 0 1 0 1.4 1.4L10 11.4l1.4 1.4a1 1 0 0 0 1.4-1.4L11.4 10l1.4-1.4a1 1 0 0 0-1.4-1.4L10 8.6 8.3 7.2Z"
    />
  </svg>
);
const WarnIcon = () => (
  <svg viewBox="0 0 20 20" class="mt-0.5 size-5 flex-none" fill="currentColor" aria-hidden="true">
    <path
      fill-rule="evenodd"
      d="M8.3 2.9a2 2 0 0 1 3.4 0l6.2 11A2 2 0 0 1 16.2 17H3.8a2 2 0 0 1-1.7-3.1l6.2-11ZM10 6a1 1 0 0 0-1 1v3.5a1 1 0 1 0 2 0V7a1 1 0 0 0-1-1Zm0 9a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z"
    />
  </svg>
);

/** What a row shows: values as read, the Đoàn and Đội/Chúng/Đàn it gets, its messages. */
type Shown = {
  n: number;
  name: string;
  birth?: string;
  gender?: string;
  troop?: string;
  squad?: string;
  errors: string[];
  warnings: string[];
};

function shown(r: PreviewRow, unit: UnitData, preview: Preview): Shown {
  const troopName = unit.troops.find((t) => t.id === r.troopId)?.name ?? r.troopText;
  let squadName = r.squadText;
  if (r.status === "add") {
    const p = r.place;
    if (!p) squadName = undefined;
    else if ("squadId" in p) squadName = unit.squads.find((s) => s.id === p.squadId)?.name;
    else squadName = preview.newSquads.find((s) => s.key === p.newSquad)?.name;
  }
  return {
    n: r.n,
    name: r.name ?? "",
    birth: r.birth ? longDate(r.birth) : undefined,
    gender: r.gender === "nam" ? "Nam" : r.gender === "nu" ? "Nữ" : undefined,
    troop: troopName,
    squad: squadName,
    errors: r.errors,
    warnings: r.warnings,
  };
}

const Messages = (p: { r: Shown }) => (
  <ul class="space-y-1 text-base">
    {p.r.errors.map((m) => (
      <li class="flex gap-2 text-red-800">
        <ErrIcon />
        <span>{m}</span>
      </li>
    ))}
    {p.r.warnings.map((m) => (
      <li class="flex gap-2 text-amber-900">
        <WarnIcon />
        <span>{m}</span>
      </li>
    ))}
  </ul>
);

const Missing = () => <span class="text-stone-500">—</span>;
const SquadText = (p: { r: Shown }) => p.r.squad ?? <span class="text-stone-500">Chưa xếp</span>;

const accent = (r: Shown) =>
  r.errors.length
    ? "border-l-4 border-l-red-600"
    : r.warnings.length
      ? "border-l-4 border-l-amber-500"
      : "";
const tint = (r: Shown) =>
  r.errors.length ? "bg-red-50/50" : r.warnings.length ? "bg-amber-50/50" : "";

const RowCard = (p: { r: Shown; tag?: Child }) => (
  <li class={`rounded-xl border border-stone-200 ${accent(p.r)} bg-white p-4`}>
    <div class="flex items-start justify-between gap-3">
      <p class="min-w-0 break-words text-lg font-semibold">{p.r.name || <Missing />}</p>
      <span class="flex-none pt-0.5 text-base text-stone-500">Dòng {p.r.n}</span>
    </div>
    {p.tag && <p class="mt-1">{p.tag}</p>}
    <p class="mt-1 text-base text-stone-700">
      {[p.r.birth, p.r.gender].filter(Boolean).join(" · ") || <Missing />}
    </p>
    <p class="text-base text-stone-700">
      {p.r.troop ?? <Missing />} · <SquadText r={p.r} />
    </p>
    {(p.r.errors.length > 0 || p.r.warnings.length > 0) && (
      <div class="mt-2">
        <Messages r={p.r} />
      </div>
    )}
  </li>
);

const Th = (p: { children?: Child; class?: string }) => (
  <th
    scope="col"
    class={`border-b border-stone-300 bg-stone-50 px-3 py-3 text-left text-base font-semibold whitespace-nowrap ${p.class ?? ""}`}
  >
    {p.children}
  </th>
);

const RowTable = (p: { rows: Shown[]; tag?: (r: Shown) => Child }) => (
  <div class="hidden overflow-x-auto rounded-xl border border-stone-200 md:block">
    <table class="w-full table-fixed border-collapse text-left text-base">
      <thead>
        <tr>
          <Th class="w-20">Dòng</Th>
          <Th>Họ và tên</Th>
          <Th class="w-48">Ngày sinh</Th>
          <Th class="w-24">Giới tính</Th>
          <Th class="w-36">Đoàn</Th>
          <Th class="w-44">Đội/Chúng/Đàn</Th>
          {p.tag && <Th class="w-28" />}
        </tr>
      </thead>
      <tbody>
        {p.rows.map((r) => {
          const has = r.errors.length > 0 || r.warnings.length > 0;
          const cell = `px-3 ${has ? "pt-3 pb-1" : "py-3"}`;
          return (
            <>
              <tr class={`${has ? "" : "border-b border-stone-200"} align-top ${tint(r)}`}>
                <td class={`${cell} text-stone-500`}>{r.n}</td>
                <td class={`${cell} font-semibold break-words`}>{r.name || <Missing />}</td>
                <td class={cell}>{r.birth ?? <Missing />}</td>
                <td class={cell}>{r.gender ?? <Missing />}</td>
                <td class={`${cell} break-words`}>{r.troop ?? <Missing />}</td>
                <td class={`${cell} break-words`}>
                  <SquadText r={r} />
                </td>
                {p.tag && <td class={cell}>{p.tag(r)}</td>}
              </tr>
              {has && (
                <tr class={`border-b border-stone-200 ${tint(r)}`}>
                  <td />
                  <td colspan={p.tag ? 6 : 5} class="px-3 pb-3">
                    <Messages r={r} />
                  </td>
                </tr>
              )}
            </>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** A titled list of rows: cards on a phone, a table from `md` up. */
export const RowGroup = (p: {
  id: string;
  title: string;
  rows: Shown[];
  sub?: Child;
  tag?: (r: Shown) => Child;
}) =>
  p.rows.length ? (
    <section id={p.id} class="mt-10 scroll-mt-4">
      <h2 class="text-xl font-bold">{p.title}</h2>
      {p.sub && <div class="mt-1 text-base text-stone-600">{p.sub}</div>}
      <ul class="mt-3 space-y-3 md:hidden">
        {p.rows.map((r) => (
          <RowCard r={r} tag={p.tag?.(r)} />
        ))}
      </ul>
      <div class="mt-3">
        <RowTable rows={p.rows} tag={p.tag} />
      </div>
    </section>
  ) : null;

const Tile = (p: { href: string; n: number; label: string; class: string }) => (
  <a
    href={p.n ? `#${p.href}` : undefined}
    class={`flex min-h-12 flex-col rounded-xl border p-3 md:p-4 ${p.class}`}
  >
    <span class="text-3xl font-bold leading-none">{p.n}</span>
    <span class="mt-1 text-base font-semibold leading-snug">{p.label}</span>
  </a>
);

export const PreviewPage = (p: {
  c: Ctx;
  unit: UnitData;
  preview: Preview;
  ignored: string[];
  cells: string;
  fp: string;
  changed?: boolean;
}) => {
  const all = p.preview.rows.map((r) => ({ status: r.status, s: shown(r, p.unit, p.preview) }));
  const of = (f: (x: (typeof all)[number]) => boolean) => all.filter(f).map((x) => x.s);
  const errors = of((x) => x.status === "error");
  const warned = of((x) => x.status === "add" && x.s.warnings.length > 0);
  const plain = of((x) => x.status === "add" && x.s.warnings.length === 0);
  const had = of((x) => x.status === "existing");
  const add = warned.length + plain.length;
  const troopName = new Map(p.unit.troops.map((t) => [t.id, t.name]));
  return (
    <Layout title="Xem trước" loggedIn wide>
      <PageTitle eyebrow={p.c.var.unit.unitName}>Xem trước</PageTitle>
      {p.changed && (
        <p role="alert" class={`${notice} mt-5`}>
          Dữ liệu đã thay đổi, hãy xem lại.
        </p>
      )}
      {add > 0 && <p class="mt-3 text-base text-stone-700">Chưa có gì được lưu.</p>}
      <div class="mt-5 grid grid-cols-3 gap-2 md:max-w-2xl md:gap-3">
        <Tile
          href={warned.length ? "canh-bao" : "se-them"}
          n={add}
          label="Sẽ thêm"
          class="border-brand-600/40 bg-brand-50 text-brand-800"
        />
        <Tile
          href="da-co"
          n={had.length}
          label="Đã có, bỏ qua"
          class="border-stone-200 bg-stone-50 text-stone-800"
        />
        <Tile
          href="loi"
          n={errors.length}
          label="Lỗi, không thêm"
          class="border-red-200 bg-red-50 text-red-800"
        />
      </div>
      {add === 0 && (
        <>
          <div class={`${notice} mt-6 md:max-w-2xl`}>
            <p class="font-semibold">Không có Đoàn sinh nào để thêm.</p>
            <p class="mt-1">
              Sửa các dòng lỗi trong file rồi nhập lại. Dòng “Đã có” là người đã có trong ứng dụng,
              không cần nhập.
            </p>
          </div>
          <a href={start(p.c)} class={`${btnPrimary} mt-5 w-full md:w-auto`}>
            Nhập file khác
          </a>
        </>
      )}
      {add > 0 && p.preview.newSquads.length > 0 && (
        <section class="mt-8">
          <h2 class="text-xl font-bold">Sẽ tạo Đội/Chúng/Đàn</h2>
          <ul class="mt-2 text-base">
            {p.preview.newSquads.map((s) => (
              <li class="border-b border-stone-200 py-2">
                <b class="font-semibold">{s.name}</b>{" "}
                <span class="text-stone-600">· {troopName.get(s.troopId)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.ignored.length > 0 && (
        <p class="mt-6 text-base text-stone-700">
          <b class="font-semibold">Cột bỏ qua:</b> {p.ignored.join(", ")}. Không đọc và không lưu.
        </p>
      )}
      <RowGroup
        id="loi"
        title="Lỗi, không thêm"
        rows={errors}
        sub={
          add > 0
            ? "Muốn thêm các dòng này: sửa trong file rồi nhập lại, hoặc thêm từng người trong ứng dụng."
            : undefined
        }
      />
      <RowGroup id="canh-bao" title="Sẽ thêm, có cảnh báo" rows={warned} />
      <RowGroup id="se-them" title="Sẽ thêm" rows={plain} />
      <RowGroup id="da-co" title="Đã có, bỏ qua" rows={had} />
      {add > 0 && (
        <form
          method="post"
          action={`${start(p.c)}/xac-nhan`}
          autocomplete="off"
          class="sticky bottom-0 -mx-4 mt-10 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8"
        >
          <input type="hidden" name="rows" value={p.cells} />
          <input type="hidden" name="fp" value={p.fp} />
          <div class="flex gap-3">
            <button type="submit" class={`${btnPrimary} flex-1 md:flex-none`}>
              Thêm {add} Đoàn sinh
            </button>
            <a href={`${start(p.c)}?da-huy=1`} class={btnSecondary}>
              Hủy
            </a>
          </div>
        </form>
      )}
    </Layout>
  );
};

// ---- Confirm → result (T4) ----

const MAX_CELLS_FIELD = 400 * 1024;

/** The posted cells, checked: they come from the client, so only the exact shape is accepted. */
function readPosted(json: unknown): Row[] | undefined {
  if (typeof json !== "string" || json.length > MAX_CELLS_FIELD) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (!Array.isArray(data) || data.length === 0 || data.length > 100) return undefined;
  const width = IMPORT_COLUMNS.length;
  const header: Row = {
    n: 1,
    cells: IMPORT_COLUMNS.map((col) => ({ t: "text", v: col.header }) as Cell),
  };
  const rows: Row[] = [header];
  for (const r of data as unknown[]) {
    if (typeof r !== "object" || r === null) return undefined;
    const { n, c } = r as { n?: unknown; c?: unknown };
    if (typeof n !== "number" || !Number.isInteger(n) || n < 2 || n > 1_000_000) return undefined;
    if (!Array.isArray(c) || c.length !== width) return undefined;
    const cells: (Cell | undefined)[] = [];
    for (const x of c as unknown[]) {
      if (x === null) cells.push(undefined);
      else if (typeof x !== "object") return undefined;
      else {
        const { t, v } = x as { t?: unknown; v?: unknown };
        if (t === "text" && typeof v === "string" && v.length <= 1000) cells.push({ t, v });
        else if (t === "number" && typeof v === "number" && Number.isFinite(v))
          cells.push({ t, v });
        else if (t === "date" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v))
          cells.push({ t, v });
        else return undefined;
      }
    }
    rows.push({ n, cells });
  }
  return rows;
}

const memberValues = (
  unitId: number,
  r: ParsedRow & { troopId?: number; currentLevel?: LevelCode },
  squadId: number | null,
) => {
  const levels: Record<string, string | null> = {};
  for (const l of LEVELS) levels[levelOnCol(l.code)] = r.levels[l.code] ?? null;
  const camps: Record<string, string | null> = {};
  for (const k of CAMPS) {
    const v = r.camps[k.code];
    camps[campOnCol(k.code)] = v?.on ?? null;
  }
  return {
    unitId,
    kind: "doan_sinh" as const,
    fullName: r.name as string,
    dharmaName: r.dharma ?? null,
    birthDate: r.birth as string,
    gender: r.gender as "nam" | "nu",
    troopId: r.troopId as number,
    squadId,
    joinedOn: r.joined ?? null,
    vowOn: r.vow ?? null,
    guardianName: r.guardian ?? null,
    guardianPhone: r.phone ?? null,
    currentLevel: r.currentLevel as LevelCode,
    ...levels,
    ...camps,
  };
};

/**
 * Writes a confirmed preview: the new Đội/Chúng/Đàn, then the Đoàn sinh, then số danh bộ for those
 * with a vow date. The caller has locked the unit and checked the fingerprint. Shared by the page
 * and the AI tool `confirm_import` (spec 016), so both write exactly the same way.
 */
export async function commitImport(
  tx: Tx,
  unitId: number,
  preview: Preview,
): Promise<{ added: number; ids: number[] }> {
  const ids = new Map<string, number>();
  const newIds: number[] = [];
  if (preview.newSquads.length) {
    const made = await tx
      .insert(squad)
      .values(
        preview.newSquads.map((s) => ({ unitId, troopId: s.troopId, name: s.name, kind: s.kind })),
      )
      .returning({ id: squad.id, name: squad.name, troopId: squad.troopId });
    preview.newSquads.forEach((s) => {
      const m = made.find((x) => x.troopId === s.troopId && x.name === s.name);
      if (m) ids.set(s.key, m.id);
    });
  }
  const adds = preview.rows.filter((r) => r.status === "add");
  if (adds.length) {
    const made = await tx
      .insert(member)
      .values(
        adds.map((r) => {
          const pl = r.place;
          const squadId = !pl
            ? null
            : "squadId" in pl
              ? pl.squadId
              : (ids.get(pl.newSquad) ?? null);
          return memberValues(unitId, r, squadId);
        }),
      )
      .returning({ id: member.id });
    // A new person with a vow date takes the next số danh bộ (spec 009, N1).
    for (const m of made.sort((a, b) => a.id - b.id)) await fillRegisterNo(tx, unitId, m.id);
    newIds.push(...made.map((m) => m.id));
  }
  return { added: adds.length, ids: newIds };
}

const ResultPage = (p: { c: Ctx; unit: UnitData; preview: Preview; added: number }) => {
  const all = p.preview.rows.map((r) => ({ status: r.status, s: shown(r, p.unit, p.preview) }));
  const of = (f: (x: (typeof all)[number]) => boolean) => all.filter(f).map((x) => x.s);
  const errors = of((x) => x.status === "error");
  const warned = of((x) => x.status === "add" && x.s.warnings.length > 0);
  const had = of((x) => x.status === "existing");
  return (
    <Layout title="Kết quả nhập" loggedIn wide>
      <PageTitle eyebrow={p.c.var.unit.unitName}>Kết quả nhập</PageTitle>
      <p role="status" class={`${noticeOk} mt-5 md:max-w-2xl`}>
        <b class="font-semibold">Đã thêm {p.added} Đoàn sinh</b>, trạng thái Đang sinh hoạt.
        {had.length > 0 && ` ${had.length} dòng đã có nên bỏ qua.`}
      </p>
      {(errors.length > 0 || warned.length > 0) && (
        <div class={`${notice} mt-4 md:max-w-2xl`}>
          Phần bị bỏ của các dòng đã thêm phải sửa trong ứng dụng. Nhập lại file sẽ không sửa được,
          vì những người đó đã có.
        </div>
      )}
      <a
        href={`/don-vi/${p.c.var.unit.unitId}/doan-sinh`}
        class={`${btnPrimary} mt-5 w-full md:w-auto`}
      >
        Xem danh sách Đoàn sinh
      </a>
      <RowGroup id="loi" title="Không thêm được" rows={errors} />
      <RowGroup id="canh-bao" title="Đã thêm, có cảnh báo" rows={warned} />
    </Layout>
  );
};

importRoutes.post("/don-vi/:unit/nhap-doan-sinh/xac-nhan", async (c) => {
  const tx = c.var.unit.tx;
  const body = await c.req.parseBody();
  const rows = readPosted(body.rows);
  const fp = typeof body.fp === "string" ? body.fp : "";
  if (!rows || !/^[0-9a-f]{64}$/.test(fp)) return c.redirect(start(c), 303);

  await tx.execute(sql`select id from unit for update`);
  const today = todayVN();
  const { rows: parsed } = parseRows(rows, today);
  const unit = await unitData(tx);
  const preview = classify(parsed, unit, today);
  c.header("Cache-Control", "no-store");
  const now = await fingerprint(preview);
  if (now !== fp)
    return c.html(
      <PreviewPage
        c={c}
        unit={unit}
        preview={preview}
        ignored={[]}
        cells={JSON.stringify(
          rows.slice(1).map((r) => ({ n: r.n, c: r.cells.map((x) => x ?? null) })),
        )}
        fp={now}
        changed
      />,
    );

  const { added } = await commitImport(tx, c.var.unit.unitId, preview);
  // The result lists exist only in this response (AC C3); the unit now includes the new people.
  const after = await unitData(tx);
  return c.html(<ResultPage c={c} unit={after} preview={preview} added={added} />);
});
