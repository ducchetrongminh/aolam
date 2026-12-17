import { and, asc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { raw } from "hono/html";
import { member, STUDY_STATUSES, STUDY_SUBJECTS, studyLesson, troop } from "./db/schema";
import { DATE_SCRIPT, DateField, inputCls } from "./doan-sinh-form";
import { parseId } from "./ids";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  Layout,
  linkBtn,
  lozenge,
  noticeOk,
  PageTitle,
} from "./layout";
import { isLevel, type LevelCode, levelLabel, levelOrder, levelsOf } from "./levels";
import { canEditStudyLesson } from "./member-access";
import { fold, formatDate, parseInputDate, todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";

// Spec 021: Chương trình tu học theo Đoàn. Mobile (< 768px) always shows a vertical list; desktop
// defaults to table view with a List/Table toggle remembered in cookie `th-dang`.
type Ctx = Context<UnitEnv>;
type TroopRow = typeof troop.$inferSelect;
type LessonRow = typeof studyLesson.$inferSelect;
type SubjectCode = (typeof STUDY_SUBJECTS)[number];
type StatusCode = (typeof STUDY_STATUSES)[number];

const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listUrl = (c: Ctx) => `${base(c)}/tu-hoc`;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");
const ONE_YEAR = 60 * 60 * 24 * 365;

const SUBJECT_LABEL: Record<SubjectCode, string> = {
  phat_phap: "Phật pháp",
  tinh_than: "Tinh thần GĐPT",
  chuyen_mon: "Chuyên môn",
  hoat_dong: "Hoạt động thanh niên",
  other: "Khác",
};

const STATUS_LABEL: Record<StatusCode, string> = {
  planned: "Chưa học",
  done: "Đã học",
  postponed: "Hoãn",
};

const STATUS_STYLE: Record<StatusCode, string> = {
  planned: "border-stone-300 bg-stone-100 text-stone-800 hover:bg-stone-200",
  done: "border-brand-600/40 bg-brand-100 text-brand-900 hover:bg-brand-200",
  postponed: "border-amber-400 bg-amber-100 text-amber-900 hover:bg-amber-200",
};

const NEXT_STATUS: Record<StatusCode, StatusCode> = {
  planned: "done",
  done: "postponed",
  postponed: "planned",
};

const isSubject = (v: unknown): v is SubjectCode =>
  typeof v === "string" && (STUDY_SUBJECTS as readonly string[]).includes(v);
const isStatus = (v: unknown): v is StatusCode =>
  typeof v === "string" && (STUDY_STATUSES as readonly string[]).includes(v);

const POPOVER_SCRIPT = `
const pops = [...document.querySelectorAll("details[data-popover]")];
const close = (except) => { for (const d of pops) if (d !== except) d.open = false; };
document.addEventListener("click", (e) => {
  const inside = pops.find((d) => d.contains(e.target));
  close(inside);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(null); });`;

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

function forbidden(c: Ctx, back: string) {
  return c.html(
    <Layout title="Không có quyền" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Bạn không có quyền sửa lịch tu học này</PageTitle>
      <p class="mt-3 text-stone-700">
        Chỉ Ban Thường vụ, Quản trị viên hoặc Huynh trưởng phụ trách Đoàn đó mới thêm, sửa hoặc xóa
        lịch tu học.
      </p>
      <a href={back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại Tu học
      </a>
    </Layout>,
    403,
  );
}

function notFound(c: Ctx) {
  return c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy bài học</PageTitle>
      <p class="mt-3 text-stone-700">Bài học này không có trong đơn vị hoặc đã bị xóa.</p>
      <a href={listUrl(c)} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Về chương trình tu học
      </a>
    </Layout>,
    404,
  );
}

type FormVals = {
  troopId: string;
  level: string;
  subject: string;
  title: string;
  scheduledOn: string;
  instructor: string;
  status: string;
  note: string;
};

type FormErrs = Partial<Record<keyof FormVals, string>>;

function validateLesson(
  body: Record<string, unknown>,
  troops: TroopRow[],
  roles: UnitEnv["Variables"]["unit"]["roles"],
):
  | { ok: true; troop: TroopRow; values: Omit<LessonRow, "id" | "unitId" | "savedBy" | "savedAt"> }
  | { ok: false; vals: FormVals; errs: FormErrs; forbiddenTroop?: boolean } {
  const vals: FormVals = {
    troopId: clean(body.troopId),
    level: clean(body.level),
    subject: clean(body.subject),
    title: clean(body.title),
    scheduledOn: clean(body.scheduledOn),
    instructor: clean(body.instructor),
    status: clean(body.status) || "planned",
    note: typeof body.note === "string" ? body.note.trim() : "",
  };
  const errs: FormErrs = {};
  const t = troops.find((x) => String(x.id) === vals.troopId);
  if (!t) errs.troopId = "Hãy chọn Đoàn.";
  else if (!canEditStudyLesson(roles, t.id)) {
    return {
      ok: false,
      vals,
      errs: { troopId: "Bạn không phụ trách Đoàn này." },
      forbiddenTroop: true,
    };
  }
  const allowedLevels = t ? levelsOf(t.branch) : [];
  if (!isLevel(vals.level) || (t && !allowedLevels.some((l) => l.code === vals.level))) {
    errs.level = "Hãy chọn bậc học thuộc ngành của Đoàn.";
  }
  if (!isSubject(vals.subject)) errs.subject = "Hãy chọn phân môn.";
  if (!vals.title) errs.title = "Hãy nhập tên bài học.";
  else if (vals.title.length > 200) errs.title = "Tên bài học tối đa 200 ký tự.";

  const parsedDate = parseInputDate(vals.scheduledOn);
  if (!vals.scheduledOn) errs.scheduledOn = "Hãy nhập ngày học.";
  else if (!parsedDate) errs.scheduledOn = "Ngày học chưa đúng (nhập dạng dd/mm/yyyy).";

  if (vals.instructor.length > 120) errs.instructor = "Tên người đứng lớp tối đa 120 ký tự.";
  if (!isStatus(vals.status)) errs.status = "Trạng thái không hợp lệ.";
  if (vals.note.length > 500) errs.note = "Ghi chú tối đa 500 ký tự.";

  if (
    Object.keys(errs).length > 0 ||
    !t ||
    !isLevel(vals.level) ||
    !isSubject(vals.subject) ||
    !parsedDate ||
    !isStatus(vals.status)
  ) {
    return { ok: false, vals, errs };
  }
  return {
    ok: true,
    troop: t,
    values: {
      troopId: t.id,
      level: vals.level,
      subject: vals.subject,
      title: vals.title,
      scheduledOn: parsedDate,
      instructor: vals.instructor || null,
      status: vals.status,
      note: vals.note || null,
    },
  };
}

function LessonForm(p: {
  c: Ctx;
  title: string;
  action: string;
  submitLabel: string;
  back: string;
  troops: TroopRow[];
  selectedTroop: TroopRow;
  leaders: string[];
  v: FormVals;
  e: FormErrs;
  deleteHref?: string;
}) {
  const { c, selectedTroop, v, e } = p;
  const branchLevels = levelsOf(selectedTroop.branch);
  return (
    <Layout title={p.title} loggedIn>
      <a href={p.back} class={`${linkBtn} -ml-3`}>
        ‹ Chương trình tu học
      </a>
      <PageTitle eyebrow={`${c.var.unit.unitName} · ${selectedTroop.name}`}>{p.title}</PageTitle>
      <form method="post" action={p.action} novalidate class="mt-2 md:max-w-xl">
        {p.troops.length > 1 ? (
          <Field id="troopId" label="Đoàn" error={e.troopId}>
            <select
              id="troopId"
              name="troopId"
              class={inputCls(e.troopId)}
              onchange="location.href=location.pathname+'?doan='+this.value"
            >
              {p.troops.map((t) => (
                <option value={t.id} selected={t.id === selectedTroop.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <input type="hidden" name="troopId" value={selectedTroop.id} />
        )}
        <Field id="level" label="Bậc học" error={e.level}>
          <select id="level" name="level" class={inputCls(e.level)}>
            {branchLevels.map((l) => (
              <option value={l.code} selected={v.level === l.code}>
                Bậc {l.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="subject" label="Phân môn" error={e.subject}>
          <select id="subject" name="subject" class={inputCls(e.subject)}>
            {STUDY_SUBJECTS.map((s) => (
              <option value={s} selected={v.subject === s}>
                {SUBJECT_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id="title"
          label="Tên bài học / Nội dung"
          hint="Ví dụ: Bài 1 – Lược sử Đức Phật Thích Ca, hoặc Nút dây căn bản"
          error={e.title}
        >
          <input
            id="title"
            name="title"
            type="text"
            value={v.title}
            maxlength={200}
            required
            class={inputCls(e.title)}
            aria-invalid={e.title ? "true" : undefined}
          />
        </Field>
        <DateField id="scheduledOn" label="Ngày học" value={v.scheduledOn} error={e.scheduledOn} />
        <Field id="instructor" label="Huynh trưởng đứng lớp" error={e.instructor}>
          <input
            id="instructor"
            name="instructor"
            type="text"
            list="leader-suggestions"
            value={v.instructor}
            maxlength={120}
            class={inputCls(e.instructor)}
            aria-invalid={e.instructor ? "true" : undefined}
          />
          <datalist id="leader-suggestions">
            {p.leaders.map((n) => (
              <option value={n} />
            ))}
          </datalist>
        </Field>
        <Field id="status" label="Trạng thái" error={e.status}>
          <select id="status" name="status" class={inputCls(e.status)}>
            {STUDY_STATUSES.map((st) => (
              <option value={st} selected={v.status === st}>
                {STATUS_LABEL[st]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="note" label="Ghi chú / Tài liệu" error={e.note}>
          <textarea
            id="note"
            name="note"
            rows={3}
            maxlength={500}
            class={`${inputCls(e.note)} py-3`}
          >
            {v.note}
          </textarea>
        </Field>
        <div class="mt-6 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            {p.submitLabel}
          </button>
          <a href={p.back} class={`${btnSecondary} w-full md:w-auto`}>
            Hủy
          </a>
        </div>
      </form>
      {p.deleteHref && (
        <div class="mt-8 border-t border-stone-200 pt-6 md:max-w-xl">
          <a href={p.deleteHref} class={`${linkBtn} -ml-3 text-red-700`}>
            Xóa bài học này
          </a>
        </div>
      )}
      <script>{raw(DATE_SCRIPT)}</script>
    </Layout>
  );
}

async function leaderNames(c: Ctx): Promise<string[]> {
  const rows = await c.var.unit.tx
    .select({ name: member.fullName })
    .from(member)
    .where(and(eq(member.kind, "huynh_truong"), eq(member.status, "active")));
  return [...new Set(rows.map((r) => r.name))].sort(collator.compare);
}

async function findLesson(c: Ctx): Promise<LessonRow | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await c.var.unit.tx.select().from(studyLesson).where(eq(studyLesson.id, id)))[0];
}

export const tuHocRoutes = new Hono<UnitEnv>();

// ---- Overview: Chương trình & lịch học các bậc ----

tuHocRoutes.get("/don-vi/:unit/tu-hoc", async (c) => {
  const u = c.var.unit;
  const allTroops = (await u.tx.select().from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const askedTroop = parseId(c.req.query("doan"));
  const defaultTroop = allTroops.find((t) => u.roles.troopsInCharge.includes(t.id)) ?? allTroops[0];
  const selectedTroop = allTroops.find((t) => t.id === askedTroop) ?? defaultTroop;

  const branchLevels = selectedTroop ? levelsOf(selectedTroop.branch) : [];
  const rawLevel = c.req.query("bac") ?? "";
  const levelFilter =
    isLevel(rawLevel) && branchLevels.some((l) => l.code === rawLevel)
      ? (rawLevel as LevelCode)
      : "";
  const rawStatus = c.req.query("tt") ?? "";
  const statusFilter = isStatus(rawStatus) ? rawStatus : "";
  const q = (c.req.query("q") ?? "").slice(0, 100);
  const saved = c.req.query("da");

  // Desktop defaults to table (`bang`), remembered in cookie `th-dang`; phone (< md) always shows list.
  const picked = c.req.query("dang");
  if (picked === "bang" || picked === "ds")
    setCookie(c, "th-dang", picked, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  const view = (picked ?? getCookie(c, "th-dang")) === "ds" ? "ds" : "bang";

  const lessons = selectedTroop
    ? await u.tx
        .select()
        .from(studyLesson)
        .where(eq(studyLesson.troopId, selectedTroop.id))
        .orderBy(asc(studyLesson.scheduledOn), asc(studyLesson.id))
    : [];

  const qFold = fold(q);
  const shown = lessons
    .filter((row) => !levelFilter || row.level === levelFilter)
    .filter((row) => !statusFilter || row.status === statusFilter)
    .filter(
      (row) =>
        !qFold ||
        fold(row.title).includes(qFold) ||
        fold(row.instructor ?? "").includes(qFold) ||
        fold(row.note ?? "").includes(qFold),
    )
    .sort(
      (a, b) =>
        a.scheduledOn.localeCompare(b.scheduledOn) ||
        levelOrder(a.level) - levelOrder(b.level) ||
        a.id - b.id,
    );

  const editable = selectedTroop ? canEditStudyLesson(u.roles, selectedTroop.id) : false;
  const hrefBase = listUrl(c);
  const qs = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const vals: Record<string, string> = {
      doan: selectedTroop ? String(selectedTroop.id) : "",
      bac: levelFilter,
      tt: statusFilter,
      q,
      ...over,
    };
    for (const [k, v] of Object.entries(vals)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${hrefBase}?${s}` : hrefBase;
  };
  const backHere = qs({});
  const countDone = (lvl?: LevelCode) =>
    lessons.filter((x) => (!lvl || x.level === lvl) && x.status === "done").length;
  const countTotal = (lvl?: LevelCode) => lessons.filter((x) => !lvl || x.level === lvl).length;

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

  const statusCell = (row: LessonRow) =>
    editable ? (
      <form method="post" action={`${hrefBase}/${row.id}/trang-thai`} class="inline-block">
        <input type="hidden" name="status" value={NEXT_STATUS[row.status]} />
        <input type="hidden" name="back" value={backHere} />
        <button
          type="submit"
          title={`Bấm để chuyển sang: ${STATUS_LABEL[NEXT_STATUS[row.status]]}`}
          class={`inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl border px-3.5 text-base font-semibold whitespace-nowrap ${STATUS_STYLE[row.status]}`}
        >
          {STATUS_LABEL[row.status]}
        </button>
      </form>
    ) : (
      <span
        class={`inline-flex min-h-12 items-center rounded-xl border px-3.5 text-base font-semibold whitespace-nowrap ${STATUS_STYLE[row.status]}`}
      >
        {STATUS_LABEL[row.status]}
      </span>
    );

  const summaryText = `${shown.length} bài học · Đã học ${shown.filter((x) => x.status === "done").length}/${shown.length}`;

  const listEl = (
    <section class="mt-4">
      <p class="mb-2 text-base font-semibold text-stone-600">{summaryText}</p>
      <ul class="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
        {shown.map((row) => (
          <li class="p-4">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <p class="break-words text-lg font-semibold text-stone-900">{row.title}</p>
                <p class="mt-1 text-base text-stone-600">
                  {formatDate(row.scheduledOn)} · {SUBJECT_LABEL[row.subject]}
                  {row.instructor ? ` · ${row.instructor}` : ""}
                </p>
              </div>
              <span class={lozenge}>Bậc {levelLabel(row.level)}</span>
            </div>
            {row.note && <p class="mt-2 break-words text-base text-stone-600">{row.note}</p>}
            <div class="mt-3 flex flex-wrap items-center gap-3">
              {statusCell(row)}
              {editable && (
                <a href={`${hrefBase}/${row.id}/sua`} class={linkBtn}>
                  Sửa
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );

  const tableEl = (
    <section
      tabindex={0}
      aria-labelledby="tu-hoc-table-caption"
      class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm"
    >
      <table class="w-full min-w-max border-collapse text-left text-base">
        <caption
          id="tu-hoc-table-caption"
          class="caption-top border-b border-stone-200 bg-stone-50 px-4 py-3 text-left text-base font-semibold text-stone-600"
        >
          {summaryText}
        </caption>
        <thead class="bg-stone-50">
          <tr>
            <th scope="col" class="border-b border-stone-300 px-3 py-3 text-center font-semibold">
              STT
            </th>
            <th scope="col" class="border-b border-stone-300 px-3 py-3 whitespace-nowrap">
              Ngày học
            </th>
            <th scope="col" class="border-b border-stone-300 px-3 py-3 whitespace-nowrap">
              Bậc
            </th>
            <th scope="col" class="border-b border-stone-300 px-3 py-3 whitespace-nowrap">
              Phân môn
            </th>
            <th scope="col" class="border-b border-stone-300 px-3 py-3">
              Nội dung / Bài học
            </th>
            <th scope="col" class="border-b border-stone-300 px-3 py-3 whitespace-nowrap">
              Người đứng lớp
            </th>
            <th scope="col" class="border-b border-stone-300 px-3 py-3 whitespace-nowrap">
              Trạng thái
            </th>
            {editable && (
              <th scope="col" class="border-b border-stone-300 px-3 py-3 text-right">
                Sửa
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, idx) => (
            <tr class="border-b border-stone-200 hover:bg-stone-50">
              <td class="px-3 py-3 text-center text-stone-600 tabular-nums">{idx + 1}</td>
              <td class="px-3 py-3 whitespace-nowrap tabular-nums">
                {formatDate(row.scheduledOn)}
              </td>
              <td class="px-3 py-3 whitespace-nowrap">
                <span class={lozenge}>{levelLabel(row.level)}</span>
              </td>
              <td class="px-3 py-3 whitespace-nowrap">{SUBJECT_LABEL[row.subject]}</td>
              <td class="max-w-md px-3 py-3">
                <span class="block font-semibold text-stone-900">{row.title}</span>
                {row.note && <span class="block text-base text-stone-600">{row.note}</span>}
              </td>
              <td class="px-3 py-3 whitespace-nowrap">{row.instructor ?? "—"}</td>
              <td class="px-3 py-3 whitespace-nowrap">{statusCell(row)}</td>
              {editable && (
                <td class="px-3 py-3 text-right whitespace-nowrap">
                  <a href={`${hrefBase}/${row.id}/sua`} class={linkBtn}>
                    Sửa
                  </a>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );

  return c.html(
    <Layout title="Chương trình tu học" loggedIn wide={view === "bang"}>
      <div class="flex flex-wrap items-end justify-between gap-4">
        <PageTitle eyebrow={u.unitName}>Chương trình tu học</PageTitle>
        {editable && selectedTroop && (
          <a
            href={`${hrefBase}/them?doan=${selectedTroop.id}${levelFilter ? `&bac=${levelFilter}` : ""}`}
            class={`${btnPrimary} flex-none`}
          >
            Thêm lịch học
          </a>
        )}
      </div>

      <p class="mt-2 text-base text-stone-600">
        {selectedTroop
          ? `Lịch học các bậc của ${selectedTroop.name} (${branchLevels.map((l) => l.label).join(", ")}).`
          : "Theo dõi lịch học các bậc, phân môn, người đứng lớp và tiến độ đã dạy."}
      </p>

      {saved === "luu" && (
        <p role="status" class={`${noticeOk} mt-4`}>
          Đã lưu lịch học.
        </p>
      )}
      {saved === "xoa" && (
        <p role="status" class={`${noticeOk} mt-4`}>
          Đã xóa bài học.
        </p>
      )}

      {allTroops.length === 0 ? (
        <div class="mt-6">
          <p class="text-lg font-semibold">Đơn vị chưa có Đoàn nào.</p>
          {u.roles.isManager && (
            <a href={`${base(c)}/doan/them`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
              Tạo Đoàn
            </a>
          )}
        </div>
      ) : (
        <>
          {allTroops.length > 1 && (
            <nav aria-label="Chọn Đoàn" class="mt-4 flex flex-wrap gap-2">
              {allTroops.map((t) => (
                <a
                  href={qs({ doan: String(t.id), bac: "" })}
                  aria-current={t.id === selectedTroop?.id ? "page" : undefined}
                  class={`inline-flex min-h-12 flex-none items-center justify-center rounded-full border px-4 text-center text-base font-semibold whitespace-nowrap ${
                    t.id === selectedTroop?.id
                      ? "border-brand-700 bg-brand-100 text-brand-800"
                      : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
                  }`}
                >
                  {t.name}
                </a>
              ))}
            </nav>
          )}

          <div class="mt-4 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
            <details id="level-menu" data-popover class="relative w-fit flex-none">
              <summary
                aria-label="Chọn bậc học"
                class={`inline-flex min-h-12 cursor-pointer list-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-4 text-center text-base font-semibold [&::-webkit-details-marker]:hidden ${
                  levelFilter
                    ? "border-brand-700 bg-brand-700 text-white hover:bg-brand-800"
                    : "border-brand-600/40 bg-brand-50 text-brand-800 hover:bg-brand-100"
                }`}
              >
                <span>
                  {levelFilter
                    ? `Bậc ${branchLevels.find((l) => l.code === levelFilter)?.label ?? ""}`
                    : "Tất cả các bậc"}
                </span>
                <span class="opacity-85">
                  ({countDone(levelFilter || undefined)}/{countTotal(levelFilter || undefined)})
                </span>
                <span aria-hidden="true">▾</span>
              </summary>
              <nav
                aria-label="Danh sách bậc học"
                class="absolute left-0 top-14 z-30 min-w-60 rounded-xl border border-stone-300 bg-white p-1 shadow-lg"
              >
                <a
                  href={qs({ bac: "" })}
                  aria-current={levelFilter === "" ? "page" : undefined}
                  class={`flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-base ${
                    levelFilter === ""
                      ? "bg-brand-50 font-bold text-brand-800"
                      : "font-medium text-stone-800 hover:bg-stone-100"
                  }`}
                >
                  <span>Tất cả các bậc</span>
                  <span class="text-base text-stone-600">
                    {countDone()}/{countTotal()}
                    {levelFilter === "" ? " ✓" : ""}
                  </span>
                </a>
                <div class="my-1 border-t border-stone-200" />
                {branchLevels.map((l) => (
                  <a
                    href={qs({ bac: l.code })}
                    aria-current={levelFilter === l.code ? "page" : undefined}
                    class={`flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-base ${
                      levelFilter === l.code
                        ? "bg-brand-50 font-bold text-brand-800"
                        : "font-medium text-stone-800 hover:bg-stone-100"
                    }`}
                  >
                    <span>Bậc {l.label}</span>
                    <span class="text-base text-stone-600">
                      {countDone(l.code)}/{countTotal(l.code)}
                      {levelFilter === l.code ? " ✓" : ""}
                    </span>
                  </a>
                ))}
              </nav>
            </details>

            <form
              method="get"
              action={hrefBase}
              class="flex w-full min-w-0 flex-wrap gap-2 md:w-auto md:flex-1"
            >
              {selectedTroop && <input type="hidden" name="doan" value={selectedTroop.id} />}
              {levelFilter && <input type="hidden" name="bac" value={levelFilter} />}
              <input
                type="search"
                name="q"
                value={q}
                aria-label="Tìm tên bài học hoặc người đứng lớp"
                placeholder="Tìm bài học, người đứng lớp..."
                maxlength={100}
                class="min-h-12 w-full min-w-0 flex-1 basis-full rounded-xl border border-stone-300 bg-white px-4 text-base sm:basis-48"
              />
              <select
                name="tt"
                aria-label="Trạng thái"
                class="min-h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base sm:w-auto sm:flex-none"
              >
                <option value="">Mọi trạng thái</option>
                {STUDY_STATUSES.map((st) => (
                  <option value={st} selected={statusFilter === st}>
                    {STATUS_LABEL[st]}
                  </option>
                ))}
              </select>
              <button type="submit" class={`${btnSecondary} flex-none`}>
                Lọc
              </button>
              {(q || statusFilter || levelFilter) && (
                <a href={qs({ q: "", tt: "", bac: "" })} class={`${linkBtn} flex-none`}>
                  Bỏ lọc
                </a>
              )}
            </form>

            <div class="hidden flex-none overflow-hidden rounded-xl border border-stone-300 md:inline-flex">
              {toggle("Xem dạng danh sách", "ds", ICON.list)}
              {toggle("Xem dạng bảng", "bang", ICON.table)}
            </div>
          </div>

          {shown.length === 0 ? (
            <div class="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
              <p class="text-lg font-semibold">
                {q || statusFilter || levelFilter
                  ? "Chưa có bài học nào khớp bộ lọc."
                  : `Đoàn ${selectedTroop?.name ?? ""} chưa có lịch học nào.`}
              </p>
              <p class="mt-1 text-base text-stone-600">
                Thêm các bài học theo từng bậc (Phật pháp, Tinh thần GĐPT, Chuyên môn…) để theo dõi
                lịch dạy hằng tuần.
              </p>
              {editable && selectedTroop && (
                <a
                  href={`${hrefBase}/them?doan=${selectedTroop.id}${levelFilter ? `&bac=${levelFilter}` : ""}`}
                  class={`${btnPrimary} mt-4 w-full md:w-auto`}
                >
                  Thêm lịch học đầu tiên
                </a>
              )}
            </div>
          ) : view === "bang" ? (
            <>
              <div class="hidden md:block">{tableEl}</div>
              <div class="md:hidden">{listEl}</div>
            </>
          ) : (
            listEl
          )}
        </>
      )}
      <script>{raw(POPOVER_SCRIPT)}</script>
    </Layout>,
  );
});

// ---- Add ----

tuHocRoutes.get("/don-vi/:unit/tu-hoc/them", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const allTroops = (await u.tx.select().from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const editableTroops = allTroops.filter((t) => canEditStudyLesson(u.roles, t.id));
  const askedId = parseId(c.req.query("doan"));
  if (askedId && allTroops.some((t) => t.id === askedId) && !canEditStudyLesson(u.roles, askedId)) {
    return forbidden(c, listUrl(c));
  }
  const chosen = editableTroops.find((t) => t.id === askedId) ?? editableTroops[0];
  if (!chosen) return forbidden(c, listUrl(c));
  const branchLevels = levelsOf(chosen.branch);
  const askedLevel = c.req.query("bac") ?? "";
  const defaultLevel =
    isLevel(askedLevel) && branchLevels.some((l) => l.code === askedLevel)
      ? askedLevel
      : (branchLevels[0]?.code ?? "mo_mat");
  return c.html(
    <LessonForm
      c={c}
      title="Thêm lịch học"
      action={`${listUrl(c)}/them`}
      submitLabel="Lưu lịch học"
      back={`${listUrl(c)}?doan=${chosen.id}`}
      troops={editableTroops}
      selectedTroop={chosen}
      leaders={await leaderNames(c)}
      v={{
        troopId: String(chosen.id),
        level: defaultLevel,
        subject: "phat_phap",
        title: "",
        scheduledOn: formatDate(todayVN()),
        instructor: "",
        status: "planned",
        note: "",
      }}
      e={{}}
    />,
  );
});

tuHocRoutes.post("/don-vi/:unit/tu-hoc/them", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const allTroops = (await u.tx.select().from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const editableTroops = allTroops.filter((t) => canEditStudyLesson(u.roles, t.id));
  if (editableTroops.length === 0) return forbidden(c, listUrl(c));

  const body = await c.req.parseBody();
  const res = validateLesson(body, allTroops, u.roles);
  if (!res.ok) {
    if (res.forbiddenTroop) return forbidden(c, listUrl(c));
    const chosen =
      editableTroops.find((t) => String(t.id) === res.vals.troopId) ?? editableTroops[0];
    if (!chosen) return forbidden(c, listUrl(c));
    return c.html(
      <LessonForm
        c={c}
        title="Thêm lịch học"
        action={`${listUrl(c)}/them`}
        submitLabel="Lưu lịch học"
        back={`${listUrl(c)}?doan=${chosen.id}`}
        troops={editableTroops}
        selectedTroop={chosen}
        leaders={await leaderNames(c)}
        v={res.vals}
        e={res.errs}
      />,
      400,
    );
  }
  await u.tx.insert(studyLesson).values({
    unitId: u.unitId,
    ...res.values,
    savedBy: u.leader.id,
  });
  return c.redirect(`${listUrl(c)}?doan=${res.troop.id}&bac=${res.values.level}&da=luu`, 303);
});

// ---- Edit / Quick status / Two-step Delete ----

tuHocRoutes.get("/don-vi/:unit/tu-hoc/:id/sua", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const row = await findLesson(c);
  if (!row) return notFound(c);
  if (!canEditStudyLesson(u.roles, row.troopId)) return forbidden(c, listUrl(c));
  const t = (await u.tx.select().from(troop).where(eq(troop.id, row.troopId)))[0];
  if (!t) return notFound(c);
  return c.html(
    <LessonForm
      c={c}
      title="Sửa lịch học"
      action={`${listUrl(c)}/${row.id}/sua`}
      submitLabel="Lưu thay đổi"
      back={`${listUrl(c)}?doan=${row.troopId}`}
      troops={[t]}
      selectedTroop={t}
      leaders={await leaderNames(c)}
      v={{
        troopId: String(row.troopId),
        level: row.level,
        subject: row.subject,
        title: row.title,
        scheduledOn: formatDate(row.scheduledOn),
        instructor: row.instructor ?? "",
        status: row.status,
        note: row.note ?? "",
      }}
      e={{}}
      deleteHref={`${listUrl(c)}/${row.id}/xoa`}
    />,
  );
});

tuHocRoutes.post("/don-vi/:unit/tu-hoc/:id/sua", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const row = await findLesson(c);
  if (!row) return notFound(c);
  if (!canEditStudyLesson(u.roles, row.troopId)) return forbidden(c, listUrl(c));
  const t = (await u.tx.select().from(troop).where(eq(troop.id, row.troopId)))[0];
  if (!t) return notFound(c);
  const body = await c.req.parseBody();
  const res = validateLesson({ ...body, troopId: String(row.troopId) }, [t], u.roles);
  if (!res.ok) {
    return c.html(
      <LessonForm
        c={c}
        title="Sửa lịch học"
        action={`${listUrl(c)}/${row.id}/sua`}
        submitLabel="Lưu thay đổi"
        back={`${listUrl(c)}?doan=${row.troopId}`}
        troops={[t]}
        selectedTroop={t}
        leaders={await leaderNames(c)}
        v={res.vals}
        e={res.errs}
        deleteHref={`${listUrl(c)}/${row.id}/xoa`}
      />,
      400,
    );
  }
  await u.tx
    .update(studyLesson)
    .set({ ...res.values, savedBy: u.leader.id, savedAt: new Date() })
    .where(eq(studyLesson.id, row.id));
  return c.redirect(`${listUrl(c)}?doan=${row.troopId}&da=luu`, 303);
});

tuHocRoutes.post("/don-vi/:unit/tu-hoc/:id/trang-thai", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const row = await findLesson(c);
  if (!row) return notFound(c);
  if (!canEditStudyLesson(u.roles, row.troopId)) return forbidden(c, listUrl(c));
  const body = await c.req.parseBody();
  const st = body.status;
  if (isStatus(st)) {
    await u.tx
      .update(studyLesson)
      .set({ status: st, savedBy: u.leader.id, savedAt: new Date() })
      .where(eq(studyLesson.id, row.id));
  }
  const back =
    typeof body.back === "string" && body.back.startsWith(listUrl(c))
      ? body.back
      : `${listUrl(c)}?doan=${row.troopId}`;
  return c.redirect(back, 303);
});

tuHocRoutes.get("/don-vi/:unit/tu-hoc/:id/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const row = await findLesson(c);
  if (!row) return notFound(c);
  if (!canEditStudyLesson(u.roles, row.troopId)) return forbidden(c, listUrl(c));
  return c.html(
    <Layout title="Xóa bài học?" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xóa bài học?</PageTitle>
      <p class="mt-4 text-stone-700">
        Bài học <strong>{row.title}</strong> ({formatDate(row.scheduledOn)}) sẽ bị xóa khỏi chương
        trình tu học. Không hoàn lại được.
      </p>
      <form
        method="post"
        action={`${listUrl(c)}/${row.id}/xoa`}
        class="mt-6 flex flex-col gap-3 md:flex-row"
      >
        <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
          Xóa hẳn
        </button>
        <a href={`${listUrl(c)}/${row.id}/sua`} class={`${btnSecondary} w-full md:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

tuHocRoutes.post("/don-vi/:unit/tu-hoc/:id/xoa", async (c) => {
  const u = c.var.unit;
  if (!u.roles.isManager && u.roles.troopsInCharge.length === 0) return forbidden(c, listUrl(c));
  const row = await findLesson(c);
  if (!row) return notFound(c);
  if (!canEditStudyLesson(u.roles, row.troopId)) return forbidden(c, listUrl(c));
  await u.tx.delete(studyLesson).where(eq(studyLesson.id, row.id));
  return c.redirect(`${listUrl(c)}?doan=${row.troopId}&da=xoa`, 303);
});
