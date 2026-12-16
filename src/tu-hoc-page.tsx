import { and, asc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import {
  member,
  STUDY_STATUSES,
  STUDY_SUBJECTS,
  studyLesson,
  troop,
} from "./db/schema";
import { DateField, inputCls } from "./doan-sinh-form";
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
import {
  isLevel,
  type LevelCode,
  levelLabel,
  levelOrder,
  levelsOf,
} from "./levels";
import { canEditStudyLesson } from "./member-access";
import { fold, formatDate, parseInputDate, todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";

type Ctx = Context<UnitEnv>;
type TroopRow = typeof troop.$inferSelect;
type LessonRow = typeof studyLesson.$inferSelect;
type SubjectCode = (typeof STUDY_SUBJECTS)[number];
type StatusCode = (typeof STUDY_STATUSES)[number];

const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listUrl = (c: Ctx) => `${base(c)}/tu-hoc`;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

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

const isSubject = (v: unknown): v is SubjectCode =>
  typeof v === "string" && (STUDY_SUBJECTS as readonly string[]).includes(v);
const isStatus = (v: unknown): v is StatusCode =>
  typeof v === "string" && (STUDY_STATUSES as readonly string[]).includes(v);

const DATE_PICKER_SCRIPT = raw(`<script>
for (const box of document.querySelectorAll("[data-date]")) {
  const text = box.querySelector("input[type=text]");
  const native = box.querySelector("[data-native]");
  const button = box.querySelector("[data-pick]");
  button.hidden = false;
  button.addEventListener("click", () => {
    const m = /^(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4})$/.exec(text.value.trim());
    if (m) native.value = m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
    if (native.showPicker) native.showPicker(); else native.focus();
  });
  native.addEventListener("change", () => {
    const [y, mo, d] = native.value.split("-");
    if (y) text.value = d + "/" + mo + "/" + y;
  });
}
</script>`);

function forbidden(c: Ctx, back: string) {
  return c.html(
    <Layout title="Không có quyền" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Bạn không có quyền chỉnh sửa lịch tu học này</PageTitle>
      <p class="mt-3 text-stone-600">
        Chỉ Ban Thường vụ hoặc Huynh trưởng phụ trách Đoàn đó mới thêm, sửa hoặc xóa lịch tu học.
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
      <p class="mt-3 text-stone-600">Bài học này không có trong đơn vị hoặc đã bị xóa.</p>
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
): { ok: true; troop: TroopRow; values: Omit<LessonRow, "id" | "unitId" | "savedBy" | "savedAt"> } | {
  ok: false;
  vals: FormVals;
  errs: FormErrs;
  forbiddenTroop?: boolean;
} {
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
    return { ok: false, vals, errs: { troopId: "Bạn không phụ trách Đoàn này." }, forbiddenTroop: true };
  }
  const allowedLevels = t ? levelsOf(t.branch) : [];
  if (!isLevel(vals.level) || (t && !allowedLevels.some((l) => l.code === vals.level))) {
    errs.level = "Hãy chọn bậc học thuộc Ngành của Đoàn.";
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
  deleteAction?: string;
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
          hint="Ví dụ: Bài 1 – Lược sử Đức Phật Thích Ca, hoặc Chuyên môn: Nút dây căn bản"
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
        <Field id="instructor" label="Huynh trưởng phụ trách / đứng lớp" error={e.instructor}>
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
      {p.deleteAction && (
        <form
          method="post"
          action={p.deleteAction}
          class="mt-8 border-t border-stone-200 pt-6 md:max-w-xl"
        >
          <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
            Xóa bài học này
          </button>
        </form>
      )}
      {DATE_PICKER_SCRIPT}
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

export const tuHocRoutes = new Hono<UnitEnv>();

// ---- Overview: Chương trình & lịch học các bậc ----

tuHocRoutes.get("/don-vi/:unit/tu-hoc", async (c) => {
  const u = c.var.unit;
  const allTroops = (await u.tx.select().from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const scopedTroops = allTroops;
  const askedTroop = parseId(c.req.query("doan"));
  const focusedOwnTroop = Boolean(askedTroop && u.activeTroop && askedTroop === u.activeTroop.id);
  const selectedTroop =
    scopedTroops.find((t) => t.id === askedTroop) ??
    (u.activeTroop ? scopedTroops.find((t) => t.id === u.activeTroop?.id) : undefined) ??
    scopedTroops[0];
  const showTroopTabs = !focusedOwnTroop && scopedTroops.length > 1;
  const levelQ = c.req.query("bac");
  const branchLevels = selectedTroop ? levelsOf(selectedTroop.branch) : [];
  const levelFilter =
    isLevel(levelQ) && branchLevels.some((l) => l.code === levelQ) ? levelQ : "";
  const statusQ = c.req.query("tt");
  const statusFilter = isStatus(statusQ) ? statusQ : "";
  const q = (c.req.query("q") ?? "").slice(0, 100);
  const saved = c.req.query("da");

  const lessonsInTroop = selectedTroop
    ? await u.tx
        .select()
        .from(studyLesson)
        .where(eq(studyLesson.troopId, selectedTroop.id))
        .orderBy(asc(studyLesson.scheduledOn), asc(studyLesson.id))
    : [];

  const qFold = fold(q.trim());
  const shown = lessonsInTroop
    .filter((l) => !levelFilter || l.level === levelFilter)
    .filter((l) => !statusFilter || l.status === statusFilter)
    .filter(
      (l) =>
        !qFold ||
        fold(l.title).includes(qFold) ||
        fold(l.instructor ?? "").includes(qFold) ||
        fold(SUBJECT_LABEL[l.subject]).includes(qFold),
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
    const merged = {
      doan: selectedTroop ? String(selectedTroop.id) : "",
      bac: levelFilter,
      tt: statusFilter,
      q,
      ...over,
    };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${hrefBase}?${s}` : hrefBase;
  };

  const countDone = (lv?: LevelCode) =>
    lessonsInTroop.filter((l) => (!lv || l.level === lv) && l.status === "done").length;
  const countTotal = (lv?: LevelCode) =>
    lessonsInTroop.filter((l) => !lv || l.level === lv).length;
  const nextStatus = (s: StatusCode): StatusCode => (s === "done" ? "planned" : "done");

  return c.html(
    <Layout title="Tu học" loggedIn wide>
      <div class="flex flex-wrap items-end justify-between gap-4">
        <PageTitle eyebrow={selectedTroop ? `${u.unitName} · ${selectedTroop.name}` : u.unitName}>
          {u.activeTroop && selectedTroop
            ? `Chương trình tu học · ${selectedTroop.name}`
            : "Chương trình tu học"}
        </PageTitle>
        {editable && selectedTroop && (
          <a
            href={`${hrefBase}/them?doan=${selectedTroop.id}${levelFilter ? `&bac=${levelFilter}` : ""}`}
            class={`${btnPrimary} flex-none`}
          >
            + Thêm lịch học
          </a>
        )}
      </div>
      <p class="mt-2 text-base text-stone-600">
        {selectedTroop
          ? `Theo dõi lịch học các bậc của ${selectedTroop.name} (${branchLevels.map((l) => l.label).join(", ")}), phân môn, người đứng lớp và tiến độ đã dạy.`
          : "Theo dõi lịch học các bậc, phân môn, người đứng lớp và tiến độ đã dạy của Đoàn."}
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

      {scopedTroops.length === 0 ? (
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
          {showTroopTabs && (
            <nav aria-label="Chọn Đoàn" class="mt-4 flex flex-wrap gap-2">
              {scopedTroops.map((t) => (
                <a
                  href={qs({ doan: String(t.id), bac: "" })}
                  aria-current={t.id === selectedTroop?.id ? "page" : undefined}
                  class={`inline-flex min-h-10 flex-none items-center justify-center rounded-full border px-3.5 text-center text-sm font-semibold whitespace-nowrap ${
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

          {/* Collapsible level selector (default = Tất cả các bậc) + search & status filter */}
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <details id="level-menu" class="relative flex-none">
              <summary
                aria-label="Chọn bậc học"
                class={`inline-flex min-h-10 cursor-pointer list-none items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-center text-sm font-semibold [&::-webkit-details-marker]:hidden ${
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
                aria-label="Chọn bậc học"
                class="absolute left-0 top-11 z-30 min-w-56 rounded-xl border border-stone-300 bg-white p-1 shadow-lg"
              >
                <a
                  href={qs({ bac: "" })}
                  aria-current={levelFilter === "" ? "page" : undefined}
                  class={`flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 text-sm ${
                    levelFilter === ""
                      ? "bg-brand-50 font-bold text-brand-800"
                      : "font-medium text-stone-800 hover:bg-stone-100"
                  }`}
                >
                  <span>Tất cả các bậc</span>
                  <span class="text-xs text-stone-600">
                    {countDone()}/{countTotal()}
                    {levelFilter === "" ? " ✓" : ""}
                  </span>
                </a>
                <div class="my-1 border-t border-stone-200" />
                {branchLevels.map((l) => (
                  <a
                    href={qs({ bac: l.code })}
                    aria-current={levelFilter === l.code ? "page" : undefined}
                    class={`flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 text-sm ${
                      levelFilter === l.code
                        ? "bg-brand-50 font-bold text-brand-800"
                        : "font-medium text-stone-800 hover:bg-stone-100"
                    }`}
                  >
                    <span>Bậc {l.label}</span>
                    <span class="text-xs text-stone-600">
                      {countDone(l.code)}/{countTotal(l.code)}
                      {levelFilter === l.code ? " ✓" : ""}
                    </span>
                  </a>
                ))}
              </nav>
            </details>

            <form method="get" action={hrefBase} class="flex min-w-60 flex-1 flex-wrap items-center gap-2">
              {selectedTroop && <input type="hidden" name="doan" value={selectedTroop.id} />}
              {levelFilter && <input type="hidden" name="bac" value={levelFilter} />}
              <input
                type="search"
                name="q"
                value={q}
                aria-label="Tìm tên bài học hoặc người đứng lớp"
                placeholder="Tìm tên bài học, người đứng lớp..."
                maxlength={100}
                class="min-h-10 min-w-48 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 text-base"
              />
              <select
                name="tt"
                aria-label="Trạng thái"
                class="min-h-10 w-auto flex-none rounded-xl border border-stone-300 bg-white px-3 text-sm"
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
          </div>

          {shown.length === 0 ? (
            <div class="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
              <p class="text-lg font-semibold">
                {q || statusFilter || levelFilter
                  ? "Chưa có bài học nào khớp bộ lọc."
                  : `Đoàn ${selectedTroop?.name ?? ""} chưa có lịch học nào.`}
              </p>
              <p class="mt-1 text-base text-stone-600">
                Thêm các bài học theo từng bậc (Phật pháp, Tinh thần GĐPT, Chuyên môn...) để theo
                dõi lịch dạy hằng tuần.
              </p>
              {editable && selectedTroop && (
                <a
                  href={`${hrefBase}/them?doan=${selectedTroop.id}${levelFilter ? `&bac=${levelFilter}` : ""}`}
                  class={`${btnPrimary} mt-4 w-full md:w-auto`}
                >
                  + Thêm lịch học đầu tiên
                </a>
              )}
            </div>
          ) : (
            <section
              tabindex={0}
              aria-labelledby="tu-hoc-table-caption"
              class="mt-4 max-h-[80vh] overflow-auto rounded-2xl border border-stone-200 bg-white shadow-sm"
            >
              <table class="w-full min-w-max border-separate border-spacing-0 text-left text-base">
                <caption
                  id="tu-hoc-table-caption"
                  class="caption-top border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-left text-sm font-semibold text-stone-600"
                >
                  {shown.length} bài học · Đã học {shown.filter((x) => x.status === "done").length}/
                  {shown.length}
                </caption>
                <thead class="sticky top-0 z-10 bg-stone-50">
                  <tr>
                    <th
                      scope="col"
                      class="w-12 border-b border-stone-300 bg-stone-50 px-3 py-3 text-center font-semibold text-stone-600"
                    >
                      STT
                    </th>
                    <th
                      scope="col"
                      class="border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                    >
                      Ngày học
                    </th>
                    <th
                      scope="col"
                      class="border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                    >
                      Bậc
                    </th>
                    <th
                      scope="col"
                      class="border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                    >
                      Phân môn
                    </th>
                    <th
                      scope="col"
                      class="sticky left-0 z-20 border-r border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                    >
                      Nội dung / Bài học
                    </th>
                    <th
                      scope="col"
                      class="border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                    >
                      Người đứng lớp
                    </th>
                    <th
                      scope="col"
                      class="border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                    >
                      Trạng thái
                    </th>
                    {editable && (
                      <th
                        scope="col"
                        class="border-b border-stone-300 bg-stone-50 px-3 py-3 whitespace-nowrap font-semibold"
                      >
                        Thao tác
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l, idx) => (
                    <tr class="group hover:bg-stone-50">
                      <td class="border-b border-stone-200 px-3 py-2 text-center text-stone-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap tabular-nums">
                        {formatDate(l.scheduledOn)}
                      </td>
                      <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap">
                        <span class={lozenge}>{levelLabel(l.level)}</span>
                      </td>
                      <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap text-stone-700">
                        {SUBJECT_LABEL[l.subject]}
                      </td>
                      <th
                        scope="row"
                        class="sticky left-0 z-[1] max-w-sm border-r border-b border-stone-200 bg-white px-3 py-2 text-left font-semibold group-hover:bg-stone-50"
                      >
                        <span class="block">{l.title}</span>
                        {l.note && (
                          <span class="block text-sm font-normal text-stone-500">{l.note}</span>
                        )}
                      </th>
                      <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap">
                        {l.instructor || <span class="text-stone-400">—</span>}
                      </td>
                      <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap">
                        {editable ? (
                          <form method="post" action={`${hrefBase}/${l.id}/trang-thai`}>
                            <input type="hidden" name="status" value={nextStatus(l.status)} />
                            <input type="hidden" name="back" value={qs({})} />
                            <button
                              type="submit"
                              title="Bấm để chuyển nhanh Chưa học / Đã học"
                              class={`inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full border px-3 text-center text-sm font-semibold transition-colors ${STATUS_STYLE[l.status]}`}
                            >
                              {l.status === "done" ? "✓ " : ""}
                              {STATUS_LABEL[l.status]}
                            </button>
                          </form>
                        ) : (
                          <span
                            class={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-center text-sm font-semibold ${STATUS_STYLE[l.status]}`}
                          >
                            {l.status === "done" ? "✓ " : ""}
                            {STATUS_LABEL[l.status]}
                          </span>
                        )}
                      </td>
                      {editable && (
                        <td class="border-b border-stone-200 px-3 py-2 whitespace-nowrap">
                          <a
                            href={`${hrefBase}/${l.id}/sua`}
                            class="inline-flex min-h-10 items-center justify-center rounded-lg border border-stone-300 px-3 text-center text-sm font-semibold text-stone-800 hover:bg-stone-100"
                          >
                            Sửa
                          </a>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </Layout>,
  );
});

// ---- Add lesson ----

tuHocRoutes.get("/don-vi/:unit/tu-hoc/them", async (c) => {
  const u = c.var.unit;
  const allTroops = (await u.tx.select().from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const editableTroops = allTroops.filter((t) => canEditStudyLesson(u.roles, t.id));
  if (editableTroops.length === 0) return forbidden(c, listUrl(c));

  const askedId = parseId(c.req.query("doan"));
  if (askedId && allTroops.some((t) => t.id === askedId) && !canEditStudyLesson(u.roles, askedId)) {
    return forbidden(c, listUrl(c));
  }
  const chosen = editableTroops.find((t) => t.id === askedId) ?? editableTroops[0];
  if (!chosen) return forbidden(c, listUrl(c));

  const branchLevels = levelsOf(chosen.branch);
  const askedLevel = c.req.query("bac");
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
        instructor: u.leader.fullName,
        status: "planned",
        note: "",
      }}
      e={{}}
    />,
  );
});

tuHocRoutes.post("/don-vi/:unit/tu-hoc/them", async (c) => {
  const u = c.var.unit;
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

// ---- Edit / Delete / Quick status toggle ----

async function findLesson(c: Ctx): Promise<LessonRow | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await c.var.unit.tx.select().from(studyLesson).where(eq(studyLesson.id, id)))[0];
}

tuHocRoutes.get("/don-vi/:unit/tu-hoc/:id/sua", async (c) => {
  const u = c.var.unit;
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
      deleteAction={`${listUrl(c)}/${row.id}/xoa`}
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
        deleteAction={`${listUrl(c)}/${row.id}/xoa`}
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
  const back = typeof body.back === "string" && body.back.startsWith(listUrl(c))
    ? body.back
    : `${listUrl(c)}?doan=${row.troopId}`;
  return c.redirect(back, 303);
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
