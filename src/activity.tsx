import { and, eq, inArray, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import {
  type ActivityCandidate,
  type ActivityPerson,
  type ActivityValues,
  activityPeople,
  countAttendance,
  dateRange,
  groupPeople,
  isKind,
  KIND_LABEL,
  KINDS,
  parseGuests,
  validateActivity,
} from "./activity-rules";
import { aiTouched } from "./ai-touch";
import type { Tx } from "./db/client";
import { activity, activityAttendee, member, squad, troop } from "./db/schema";
import { timeVN } from "./headcount";
import { parseId } from "./ids";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  linkBtn,
  PageTitle,
} from "./layout";
import { canDeleteActivity } from "./member-access";
import { formatDate, todayVN } from "./member-rules";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";

// Hoạt động và điểm danh hoạt động (spec 012, plan 012, ADR 0022). Every Huynh trưởng of the unit
// may view, create, edit and record attendance; only managers delete. One attendance record per
// activity: a save replaces it, and a save made on a stale copy is refused (409), never merged.
// Personal data (children's attendance): no names in logs, no reason for absence.

type Ctx = Context<UnitEnv>;
export const activityRoutes = new Hono<UnitEnv>();

const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}/hoat-dong`;
const PAGE = 20;
const errBox = "mt-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-base text-red-800";
const infoBox = "mt-4 rounded-2xl border border-stone-300 bg-stone-50 p-4 text-base text-stone-800";
const tag = "rounded-md border border-stone-300 bg-stone-100 px-2 py-0.5 text-xs text-stone-700";
const lozenge = "rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900";
const inputCls = `${input} aria-[invalid=true]:border-red-600`;

type Row = typeof activity.$inferSelect;

const notFound = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có hoạt động này trong đơn vị.</p>
      <a href={base(c)} class={`${btnSecondary} w-full md:w-auto`}>
        Về danh sách hoạt động
      </a>
    </Layout>,
    404,
  );

async function findActivity(c: Ctx): Promise<Row | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await c.var.unit.tx.select().from(activity).where(eq(activity.id, id)))[0];
}

const Back = (p: { href: string; children: string }) => (
  <a href={p.href} class={`${linkBtn} -ml-3`}>
    ‹ {p.children}
  </a>
);

// ---------------------------------------------------------------- list

activityRoutes.get("/don-vi/:unit/hoat-dong", async (c) => {
  const u = c.var.unit;
  const kindQ = c.req.query("loai");
  const kind = isKind(kindQ) ? kindQ : undefined;
  const yearQ = Number(c.req.query("nam"));
  const year = Number.isInteger(yearQ) && yearQ >= 1900 && yearQ <= 2200 ? yearQ : undefined;
  const asked = Number(c.req.query("trang"));
  const pages = Number.isInteger(asked) && asked >= 1 && asked <= 100 ? asked : 1;
  const years = (
    (await u.tx.execute(
      sql`select distinct extract(year from starts_on)::int as y from activity order by y desc`,
    )) as unknown as { rows: { y: number }[] }
  ).rows.map((r) => r.y);
  const any = years.length > 0;
  const where = and(
    kind ? eq(activity.kind, kind) : undefined,
    year ? sql`extract(year from ${activity.startsOn}) = ${year}` : undefined,
  );
  const rows = await u.tx
    .select({
      id: activity.id,
      name: activity.name,
      kind: activity.kind,
      startsOn: activity.startsOn,
      endsOn: activity.endsOn,
      recorded: sql<boolean>`${activity.attendanceSavedAt} is not null`,
      n: sql<number>`(select count(*)::int from activity_attendee x where x.activity_id = activity.id)`,
    })
    .from(activity)
    .where(where)
    .orderBy(sql`${activity.startsOn} desc, ${activity.id} desc`)
    .limit(pages * PAGE + 1);
  const more = rows.length > pages * PAGE;
  const shown = rows.slice(0, pages * PAGE);
  const filtered = !!(kind || year);
  const qs = (n: number) =>
    `?${[kind ? `loai=${kind}` : "", year ? `nam=${year}` : "", `trang=${n}`].filter(Boolean).join("&")}`;
  return c.html(
    <Layout title="Hoạt động" loggedIn>
      <Back href={`/don-vi/${u.unitId}/`}>Trang chủ</Back>
      <PageTitle eyebrow={u.unitName}>Hoạt động</PageTitle>
      {any || filtered ? (
        <>
          <a href={`${base(c)}/them`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
            Thêm hoạt động
          </a>
          <form method="get" class="mt-4 flex flex-col gap-3 md:max-w-xl md:flex-row md:items-end">
            <div class="flex-1">
              <label for="f-loai" class="block font-semibold">
                Loại
              </label>
              <select id="f-loai" name="loai" class={inputCls}>
                <option value="">Mọi loại</option>
                {KINDS.map((k) => (
                  <option value={k.code} selected={k.code === kind}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            <div class="flex-1">
              <label for="f-nam" class="block font-semibold">
                Năm
              </label>
              <select id="f-nam" name="nam" class={inputCls}>
                <option value="">Mọi năm</option>
                {(year && !years.includes(year) ? [year, ...years] : years).map((y) => (
                  <option value={String(y)} selected={y === year}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" class={`${btnSecondary} w-full md:w-auto`}>
              Lọc
            </button>
          </form>
        </>
      ) : null}
      {shown.length === 0 ? (
        <div class="mt-10 text-center">
          <p class="font-bold">
            {filtered ? "Không có hoạt động nào khớp" : "Chưa có hoạt động nào"}
          </p>
          <p class="mt-1 text-stone-600">
            {filtered
              ? "Đổi loại hoặc năm để xem thêm."
              : "Ghi lại trại, lễ, khóa tu và ai đã tham dự."}
          </p>
          {filtered ? (
            <a href={base(c)} class={`${btnSecondary} mt-4 w-full md:w-auto`}>
              Bỏ lọc
            </a>
          ) : (
            <a href={`${base(c)}/them`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
              Thêm hoạt động
            </a>
          )}
        </div>
      ) : (
        <>
          <ul class="mt-4 border-t border-stone-200 md:max-w-2xl">
            {shown.map((r) => (
              <li>
                <a
                  href={`${base(c)}/${r.id}`}
                  class="flex min-h-14 items-center gap-3 border-b border-stone-200 py-3 hover:bg-stone-50"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block font-semibold">{r.name}</span>
                    <span class="block text-sm text-stone-600">
                      {dateRange(r.startsOn, r.endsOn)}
                    </span>
                  </span>
                  <span class="flex shrink-0 flex-col items-end gap-1">
                    <span class={tag}>{KIND_LABEL[r.kind]}</span>
                    {r.recorded ? (
                      <span class="text-sm text-stone-600">Tham dự {r.n}</span>
                    ) : (
                      <span class={lozenge}>⚠ Chưa điểm danh</span>
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {more && (
            <a href={`${base(c)}${qs(pages + 1)}`} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
              Xem thêm
            </a>
          )}
        </>
      )}
    </Layout>,
  );
});

// ---------------------------------------------------------------- create, edit

type FormValues = Record<"name" | "kind" | "startsOn" | "endsOn" | "place" | "note", string>;

function ActivityForm(p: {
  c: Ctx;
  title: string;
  action: string;
  back: string;
  backLabel: string;
  v: FormValues;
  e: Record<string, string>;
}) {
  const { v, e } = p;
  const n = Object.keys(e).length;
  const err = (k: string) => e[k] && <span class="mt-1 block text-red-700">⚠ {e[k]}</span>;
  return (
    <Layout title={p.title} loggedIn>
      <Back href={p.back}>{p.backLabel}</Back>
      <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
      <p class="mt-2 text-stone-600">
        Ô có dấu <span class="text-red-700">*</span> là bắt buộc.
      </p>
      {n > 0 && (
        <p role="alert" class={errBox}>
          <b>⚠ Lỗi: chưa lưu được.</b> Sửa {n} ô bên dưới rồi bấm Lưu.
        </p>
      )}
      <form method="post" action={p.action} class="md:max-w-xl" novalidate>
        <Field
          id="name"
          label={
            <>
              Tên hoạt động <span class="text-red-700">*</span>
            </>
          }
          error={e.name && `⚠ ${e.name}`}
        >
          <input
            id="name"
            name="name"
            value={v.name}
            class={inputCls}
            aria-invalid={e.name ? "true" : undefined}
            autocomplete="off"
          />
        </Field>
        <Field
          id="kind"
          label={
            <>
              Loại <span class="text-red-700">*</span>
            </>
          }
          error={e.kind && `⚠ ${e.kind}`}
        >
          <select id="kind" name="kind" class={inputCls} aria-invalid={e.kind ? "true" : undefined}>
            {!isKind(v.kind) && <option value="">Chọn loại</option>}
            {KINDS.map((k) => (
              <option value={k.code} selected={k.code === v.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id="startsOn"
          label={
            <>
              Ngày bắt đầu <span class="text-red-700">*</span>
            </>
          }
          hint="Ngày/tháng/năm, ví dụ 10/07/2026"
          error={e.startsOn && `⚠ ${e.startsOn}`}
        >
          <input
            id="startsOn"
            name="startsOn"
            value={v.startsOn}
            inputmode="numeric"
            autocomplete="off"
            class={`${inputCls} md:max-w-48`}
            aria-invalid={e.startsOn ? "true" : undefined}
          />
        </Field>
        <Field
          id="endsOn"
          label="Ngày kết thúc"
          hint="Bỏ trống nếu hoạt động một ngày"
          error={e.endsOn && `⚠ ${e.endsOn}`}
        >
          <input
            id="endsOn"
            name="endsOn"
            value={v.endsOn}
            inputmode="numeric"
            autocomplete="off"
            class={`${inputCls} md:max-w-48`}
            aria-invalid={e.endsOn ? "true" : undefined}
          />
        </Field>
        <Field id="place" label="Địa điểm" error={e.place && `⚠ ${e.place}`}>
          <input
            id="place"
            name="place"
            value={v.place}
            class={inputCls}
            autocomplete="off"
            aria-invalid={e.place ? "true" : undefined}
          />
        </Field>
        <Field
          id="note"
          label="Ghi chú"
          hint="Không ghi thông tin cá nhân của người."
          error={e.note && `⚠ ${e.note}`}
        >
          <textarea
            id="note"
            name="note"
            rows={3}
            class={`${inputCls} py-3`}
            aria-invalid={e.note ? "true" : undefined}
          >
            {v.note}
          </textarea>
        </Field>
        <div class="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            Lưu hoạt động
          </button>
          <a href={p.back} class={`${linkBtn} w-full md:w-auto`}>
            Hủy
          </a>
        </div>
      </form>
    </Layout>
  );
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const fromBody = (b: Record<string, unknown>): FormValues => ({
  name: str(b.name),
  kind: str(b.kind),
  startsOn: str(b.startsOn),
  endsOn: str(b.endsOn),
  place: str(b.place),
  note: str(b.note),
});
const fromRow = (r: Row): FormValues => ({
  name: r.name,
  kind: r.kind,
  startsOn: formatDate(r.startsOn),
  endsOn: r.endsOn ? formatDate(r.endsOn) : "",
  place: r.place ?? "",
  note: r.note ?? "",
});

activityRoutes.get("/don-vi/:unit/hoat-dong/them", (c) =>
  c.html(
    <ActivityForm
      c={c}
      title="Thêm hoạt động"
      action={`${base(c)}/them`}
      back={base(c)}
      backLabel="Hoạt động"
      v={{ name: "", kind: "", startsOn: formatDate(todayVN()), endsOn: "", place: "", note: "" }}
      e={{}}
    />,
  ),
);

activityRoutes.post("/don-vi/:unit/hoat-dong/them", async (c) => {
  const u = c.var.unit;
  const body = await c.req.parseBody();
  const r = validateActivity(body);
  if (!r.ok)
    return c.html(
      <ActivityForm
        c={c}
        title="Thêm hoạt động"
        action={`${base(c)}/them`}
        back={base(c)}
        backLabel="Hoạt động"
        v={fromBody(body)}
        e={r.errors}
      />,
      400,
    );
  const [row] = await u.tx
    .insert(activity)
    .values({ ...r.values, unitId: u.unitId, createdBy: u.leader.id })
    .returning({ id: activity.id });
  return c.redirect(`${base(c)}/${row?.id}`, 303);
});

activityRoutes.get("/don-vi/:unit/hoat-dong/:id/sua", async (c) => {
  const a = await findActivity(c);
  if (!a) return notFound(c);
  return c.html(
    <ActivityForm
      c={c}
      title="Sửa hoạt động"
      action={`${base(c)}/${a.id}/sua`}
      back={`${base(c)}/${a.id}`}
      backLabel={a.name}
      v={fromRow(a)}
      e={{}}
    />,
  );
});

activityRoutes.post("/don-vi/:unit/hoat-dong/:id/sua", async (c) => {
  const a = await findActivity(c);
  if (!a) return notFound(c);
  const body = await c.req.parseBody();
  const r = validateActivity(body);
  if (!r.ok)
    return c.html(
      <ActivityForm
        c={c}
        title="Sửa hoạt động"
        action={`${base(c)}/${a.id}/sua`}
        back={`${base(c)}/${a.id}`}
        backLabel={a.name}
        v={fromBody(body)}
        e={r.errors}
      />,
      400,
    );
  const v: ActivityValues = r.values;
  await c.var.unit.tx.update(activity).set(v).where(eq(activity.id, a.id));
  return c.redirect(`${base(c)}/${a.id}`, 303);
});

// ---------------------------------------------------------------- delete

const NoDelete = (p: { c: Ctx }) => (
  <Layout title="Không có quyền" loggedIn>
    <Back href={base(p.c)}>Hoạt động</Back>
    <PageTitle eyebrow={p.c.var.unit.unitName}>Bạn chưa xóa được hoạt động này</PageTitle>
    <p class={infoBox}>Chỉ Thường vụ hoặc Quản trị viên xóa được. Nhờ họ nếu cần xóa.</p>
  </Layout>
);

activityRoutes.get("/don-vi/:unit/hoat-dong/:id/xoa", async (c) => {
  if (!canDeleteActivity(c.var.unit.roles)) return c.html(<NoDelete c={c} />, 403);
  const a = await findActivity(c);
  if (!a) return notFound(c);
  const n = (
    await c.var.unit.tx
      .select({ n: sql<number>`count(*)::int` })
      .from(activityAttendee)
      .where(eq(activityAttendee.activityId, a.id))
  )[0]?.n;
  return c.html(
    <Layout title="Xóa hoạt động" loggedIn>
      <Back href={`${base(c)}/${a.id}`}>{a.name}</Back>
      <PageTitle eyebrow={c.var.unit.unitName}>Xóa hoạt động này?</PageTitle>
      <p class={errBox}>
        <b>⚠ Cảnh báo: xóa là mất hẳn.</b>
        <br />
        Hoạt động {a.name} ({dateRange(a.startsOn, a.endsOn)}) và danh sách {n ?? 0} người tham dự
        sẽ bị xóa. Không khôi phục được.
      </p>
      <form method="post" class="mt-5 flex flex-col gap-3 md:flex-row md:items-center">
        <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
          Xóa hoạt động
        </button>
        <a href={`${base(c)}/${a.id}`} class={`${linkBtn} w-full md:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

activityRoutes.post("/don-vi/:unit/hoat-dong/:id/xoa", async (c) => {
  // The role is checked before anything is read or changed.
  if (!canDeleteActivity(c.var.unit.roles)) return c.html(<NoDelete c={c} />, 403);
  const a = await findActivity(c);
  if (!a) return notFound(c);
  await c.var.unit.tx.delete(activity).where(eq(activity.id, a.id));
  return c.redirect(base(c), 303);
});

// ---------------------------------------------------------------- who is listed

type Loaded = {
  people: ActivityPerson[];
  troops: { id: number; name: string }[];
  squads: { id: number; troopId: number; label: string }[];
  stamp: string; // attendance_saved_at in microseconds, "" when not recorded
  savedBy: string | undefined; // "" when that Huynh trưởng was deleted
};

async function load(tx: Tx, a: Row): Promise<Loaded> {
  const savedRows = await tx
    .select({ id: activityAttendee.memberId, troopId: activityAttendee.troopId })
    .from(activityAttendee)
    .where(eq(activityAttendee.activityId, a.id));
  const saved = new Map(savedRows.map((r) => [r.id, r.troopId]));
  const ids = [...saved.keys()];
  const rows = await tx
    .select({
      id: member.id,
      name: member.fullName,
      kind: member.kind,
      status: member.status,
      troopId: member.troopId,
      squadId: member.squadId,
    })
    .from(member)
    .where(
      ids.length > 0
        ? sql`(${member.status} = 'active' or ${inArray(member.id, ids)})`
        : eq(member.status, "active"),
    );
  const candidates: ActivityCandidate[] = rows;
  const troops = await tx.select({ id: troop.id, name: troop.name }).from(troop);
  const squads = (await tx.select().from(squad)).map((s) => ({
    id: s.id,
    troopId: s.troopId,
    label: `${SQUAD_LABEL[s.kind]} ${s.name}`,
  }));
  const stamp = (
    (await tx.execute(
      sql`select coalesce((extract(epoch from attendance_saved_at) * 1000000)::bigint::text, '') as s
          from activity where id = ${a.id}`,
    )) as unknown as { rows: { s: string }[] }
  ).rows[0]?.s;
  let savedBy: string | undefined;
  if (a.attendanceSavedAt)
    savedBy = a.attendanceSavedBy
      ? ((
          await tx
            .select({ n: member.fullName })
            .from(member)
            .where(eq(member.id, a.attendanceSavedBy))
        )[0]?.n ?? "")
      : "";
  return {
    people: activityPeople({ candidates, saved }),
    troops,
    squads,
    stamp: stamp ?? "",
    savedBy,
  };
}

const savedLine = (a: Row, savedBy: string | undefined) =>
  a.attendanceSavedAt
    ? `Lưu lần cuối: ${savedBy || "Huynh trưởng đã bị xóa"}, ${timeVN(a.attendanceSavedAt)} ${formatDate(todayVN(a.attendanceSavedAt))}`
    : "";

// ---------------------------------------------------------------- detail

activityRoutes.get("/don-vi/:unit/hoat-dong/:id", async (c) => {
  const a = await findActivity(c);
  if (!a) return notFound(c);
  const u = c.var.unit;
  const l = await load(u.tx, a);
  const here = l.people.filter((p) => p.checked);
  const g = groupPeople(here, l.troops, l.squads);
  const n = countAttendance(here, a.guests);
  return c.html(
    <Layout title={a.name} loggedIn>
      <Back href={base(c)}>Hoạt động</Back>
      <PageTitle eyebrow={u.unitName} ai={await aiTouched(u.tx, "activity", a.id)}>
        {a.name}
      </PageTitle>
      <p class="mt-2 flex flex-wrap items-center gap-2 text-stone-600">
        <span class={tag}>{KIND_LABEL[a.kind]}</span>
        <span>
          {dateRange(a.startsOn, a.endsOn)}
          {a.place ? ` · ${a.place}` : ""}
        </span>
      </p>
      {a.note && <p class="mt-3 whitespace-pre-line text-stone-700">{a.note}</p>}
      {a.attendanceSavedAt ? (
        <div class={infoBox}>
          <b>{n.line}</b>
          <br />
          <span class="text-sm text-stone-600">{savedLine(a, l.savedBy)}</span>
        </div>
      ) : (
        <p class={infoBox}>
          <span class={lozenge}>⚠ Chưa điểm danh</span>
        </p>
      )}
      <div class="mt-4 flex flex-col gap-3 md:max-w-md">
        <a href={`${base(c)}/${a.id}/diem-danh`} class={btnPrimary}>
          {a.attendanceSavedAt ? "Sửa điểm danh" : "Điểm danh"}
        </a>
        <a href={`${base(c)}/${a.id}/sua`} class={btnSecondary}>
          Sửa thông tin
        </a>
        {canDeleteActivity(u.roles) && (
          <a href={`${base(c)}/${a.id}/xoa`} class={btnSecondary}>
            Xóa hoạt động
          </a>
        )}
      </div>
      {a.attendanceSavedAt && (
        <div class="md:max-w-2xl">
          {g.troops.map((t) => {
            const total = t.squads.reduce((s, q) => s + q.people.length, 0);
            return (
              <section>
                <h2 class="mt-5 border-b-2 border-stone-300 py-1 text-sm font-bold text-stone-600">
                  {t.name} · {total} người
                </h2>
                <ul>
                  {t.squads.flatMap((q) =>
                    q.people.map((p) => (
                      <li class="flex min-h-12 items-center justify-between gap-3 border-b border-stone-200 py-2">
                        <span>{p.name}</span>
                        <span class="text-sm text-stone-600">
                          {[q.label === "Chưa xếp" ? "" : q.label, p.note]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </li>
                    )),
                  )}
                </ul>
              </section>
            );
          })}
          {g.leaders.length > 0 && (
            <section>
              <h2 class="mt-5 border-b-2 border-stone-300 py-1 text-sm font-bold text-stone-600">
                Huynh trưởng · {g.leaders.length} người
              </h2>
              <ul>
                {g.leaders.map((p) => (
                  <li class="flex min-h-12 items-center justify-between gap-3 border-b border-stone-200 py-2">
                    <span>{p.name}</span>
                    <span class="text-sm text-stone-600">{p.note}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {here.length === 0 && <p class="mt-5 text-stone-600">Không có ai tham dự.</p>}
        </div>
      )}
    </Layout>,
  );
});

// ---------------------------------------------------------------- attendance

const SCRIPT = raw(`<script>
(() => {
  const f = document.querySelector("[data-act]");
  if (!f) return;
  const people = [...f.querySelectorAll("input[data-p]")];
  const parents = [...f.querySelectorAll("input[data-parent]")];
  const rowOf = (el) => el.closest("[data-row]");
  const fold = (s) => s.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
  const q = f.querySelector("[data-q]");
  const sel = f.querySelector("[data-troop]");
  const shown = (p) => !rowOf(p).hidden;
  const within = (el, key) => people.filter((p) => p.dataset[key] === el.dataset.parent);
  const sync = () => {
    parents.forEach((b) => {
      const kids = within(b, b.dataset.kind).filter(shown);
      const n = kids.filter((k) => k.checked).length;
      b.checked = kids.length > 0 && n === kids.length;
      b.indeterminate = n > 0 && n < kids.length;
      const c = b.closest("[data-row]").querySelector("[data-n]");
      if (c) c.textContent = n === 0 ? "" : n === kids.length ? "tất cả" : n + "/" + kids.length;
      b.closest("[data-row]").hidden = kids.length === 0;
    });
    const all = people.filter((p) => p.checked);
    const ds = all.filter((p) => p.dataset.k === "ds").length;
    f.querySelectorAll("[data-count]").forEach((e) => {
      e.textContent = "Tham dự " + all.length + " người (Đoàn sinh " + ds + ", Huynh trưởng " + (all.length - ds) + ")";
    });
  };
  const filter = () => {
    const t = fold(q.value.trim());
    people.forEach((p) => {
      const okName = !t || fold(p.dataset.name).includes(t);
      const okTroop = !sel.value || p.dataset.g === sel.value;
      rowOf(p).hidden = !(okName && okTroop);
    });
    sync();
  };
  parents.forEach((b) => {
    b.closest("[data-row]").hidden = false;
    b.addEventListener("change", () => {
      const kids = within(b, b.dataset.kind).filter(shown);
      const on = kids.some((k) => !k.checked);
      kids.forEach((k) => { k.checked = on; });
      sync();
    });
  });
  people.forEach((p) => p.addEventListener("change", sync));
  q.addEventListener("input", filter);
  sel.addEventListener("change", filter);
  f.querySelectorAll("[data-js]").forEach((e) => { e.hidden = false; });
  const err = f.querySelector("[data-neterr]");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = f.querySelector("[data-save]");
    b.disabled = true;
    err.hidden = true;
    try {
      const res = await fetch(f.action, { method: "POST", body: new URLSearchParams(new FormData(f)) });
      if (res.status >= 500) throw new Error("server");
      if (res.redirected && res.ok) { location.href = res.url; return; }
      const html = await res.text();
      document.open(); document.write(html); document.close();
    } catch (_) {
      err.hidden = false;
      b.disabled = false;
      err.scrollIntoView({ block: "center" });
    }
  });
  sync();
})();
</script>`);

const Row_ = (p: {
  person: ActivityPerson;
  g: string;
  q: string;
  level: 1 | 2;
  checked: boolean;
}) => (
  <div data-row>
    <label
      class={`flex min-h-14 items-center gap-3 border-b border-stone-200 border-l-4 py-2 pr-2 ${p.level === 2 ? "pl-12" : "pl-7"} ${p.checked ? "border-l-brand-600 bg-brand-50" : "border-l-transparent"}`}
    >
      <input
        type="checkbox"
        name={`p_${p.person.id}`}
        value="1"
        checked={p.checked}
        data-p
        data-g={p.g}
        data-q={p.q}
        data-k={p.person.kind === "doan_sinh" ? "ds" : "ht"}
        data-name={p.person.name}
        class="h-7 w-7 shrink-0 accent-brand-700"
      />
      <span class="min-w-0 flex-1">
        {p.person.name}
        {p.person.note && <span class="ml-2 text-sm text-stone-600">({p.person.note})</span>}
      </span>
    </label>
  </div>
);

const Parent = (p: { kind: "g" | "q"; id: string; label: string; level: 0 | 1 }) => (
  <div data-row hidden>
    <label
      class={`flex min-h-14 items-center gap-3 border-b border-stone-200 py-2 pr-2 font-bold ${p.level === 0 ? "mt-3 bg-stone-100 pl-2" : "pl-6"}`}
    >
      <input
        type="checkbox"
        data-parent={p.id}
        data-kind={p.kind}
        aria-label={`Chọn cả ${p.label}`}
        class="h-7 w-7 shrink-0 accent-brand-700"
      />
      <span class="min-w-0 flex-1">{p.label}</span>
      <span data-n class="text-sm font-normal text-stone-600" />
    </label>
  </div>
);

type AttView = {
  c: Ctx;
  a: Row;
  l: Loaded;
  loaded: string;
  checked?: Set<number>;
  guests?: string;
  guestsError?: string;
  error?: string;
  conflict?: string;
};

function AttendancePage(p: AttView) {
  const { c, a, l } = p;
  const on = (x: ActivityPerson) => (p.checked ? p.checked.has(x.id) : x.checked);
  const people = l.people.map((x) => ({ ...x, checked: on(x) }));
  const g = groupPeople(people, l.troops, l.squads);
  const n = countAttendance(
    people.filter((x) => x.checked),
    a.guests,
  );
  const guests = p.guests ?? String(a.guests);
  const empty = people.length === 0;
  const withTroops = g.troops.filter((t) => t.troopId !== null);
  return (
    <Layout title={`Điểm danh ${a.name}`} loggedIn>
      <Back href={`${base(c)}/${a.id}`}>{a.name}</Back>
      <PageTitle eyebrow={c.var.unit.unitName}>Điểm danh hoạt động</PageTitle>
      <p class="mt-2 text-stone-600">
        {dateRange(a.startsOn, a.endsOn)}
        {a.attendanceSavedAt ? ` · ${savedLine(a, l.savedBy)}` : ""}
      </p>
      {p.conflict !== undefined && (
        <p role="alert" class={errBox}>
          <b>⚠ Lỗi: {p.conflict || "một người khác"} vừa lưu hoạt động này trước bạn.</b> Lựa chọn
          của bạn vẫn còn trên trang này.
          <a href={`${base(c)}/${a.id}/diem-danh`} class={`${linkBtn} -ml-3 flex w-fit`}>
            Mở bản mới
          </a>
        </p>
      )}
      {p.error && (
        <p role="alert" class={errBox}>
          <b>⚠ Lỗi: {p.error}</b>
        </p>
      )}
      {empty ? (
        <p class="mt-6">Chưa có ai để điểm danh. Thêm Đoàn sinh hoặc Huynh trưởng trước.</p>
      ) : (
        <form
          method="post"
          action={`${base(c)}/${a.id}/diem-danh`}
          data-act
          class="mt-2 md:max-w-2xl"
        >
          <input type="hidden" name="base" value={p.loaded} />
          <p class="mt-2 text-stone-600" data-js hidden>
            Chạm tên người có tham dự. Chạm Đoàn hoặc Đội để chọn hết người trong đó.
          </p>
          <div data-js hidden class="mt-3 flex flex-col gap-3 md:flex-row">
            <div class="flex-1">
              <label for="q" class="block font-semibold">
                Tìm theo tên
              </label>
              <input id="q" data-q type="search" autocomplete="off" class={inputCls} />
            </div>
            <div class="flex-1">
              <label for="troop" class="block font-semibold">
                Đoàn
              </label>
              <select id="troop" data-troop class={inputCls}>
                <option value="">Mọi Đoàn</option>
                {withTroops.map((t) => (
                  <option value={`t${t.troopId}`}>{t.name}</option>
                ))}
                {g.leaders.length > 0 && <option value="lead">Huynh trưởng</option>}
              </select>
            </div>
          </div>
          <div class="sticky top-0 z-10 mt-3 border-b border-stone-200 bg-white py-2 font-bold tabular-nums">
            <span data-count>{n.line.replace(/, khách \d+$/, "")}</span>
          </div>
          {g.troops.map((t) => {
            const gid = `t${t.troopId ?? "none"}`;
            return (
              <section>
                <Parent kind="g" id={gid} label={t.name} level={0} />
                {t.squads.map((s) => {
                  const qid = `${gid}-s${s.squadId ?? "none"}`;
                  return (
                    <>
                      <Parent kind="q" id={qid} label={s.label} level={1} />
                      {s.people.map((x) => (
                        <Row_ person={x} g={gid} q={qid} level={2} checked={x.checked} />
                      ))}
                    </>
                  );
                })}
              </section>
            );
          })}
          {g.leaders.length > 0 && (
            <section>
              <Parent kind="g" id="lead" label="Huynh trưởng" level={0} />
              {g.leaders.map((x) => (
                <Row_ person={x} g="lead" q="lead" level={1} checked={x.checked} />
              ))}
            </section>
          )}
          <div class="mt-5">
            <label for="guests" class="block font-semibold">
              Khách, người ngoài đơn vị
            </label>
            <input
              id="guests"
              name="guests"
              value={guests}
              inputmode="numeric"
              autocomplete="off"
              class={`${inputCls} md:max-w-32`}
              aria-invalid={p.guestsError ? "true" : undefined}
            />
            {p.guestsError && <span class="mt-1 block text-red-700">⚠ {p.guestsError}</span>}
          </div>
          <p data-neterr hidden role="alert" class={errBox}>
            <b>⚠ Lỗi: chưa lưu được.</b> Kiểm tra mạng rồi bấm Lưu lại. Lựa chọn của bạn vẫn còn.
          </p>
          <div class="sticky bottom-0 mt-4 border-t border-stone-200 bg-white py-3">
            <button type="submit" data-save class={`${btnPrimary} w-full md:w-auto`}>
              Lưu điểm danh
            </button>
          </div>
        </form>
      )}
      {!empty && SCRIPT}
    </Layout>
  );
}

activityRoutes.get("/don-vi/:unit/hoat-dong/:id/diem-danh", async (c) => {
  const a = await findActivity(c);
  if (!a) return notFound(c);
  const l = await load(c.var.unit.tx, a);
  return c.html(<AttendancePage c={c} a={a} l={l} loaded={l.stamp} />);
});

class Conflict extends Error {}

activityRoutes.post("/don-vi/:unit/hoat-dong/:id/diem-danh", async (c) => {
  const u = c.var.unit;
  const a = await findActivity(c);
  if (!a) return notFound(c);
  const body = await c.req.parseBody();
  const loaded = typeof body.base === "string" ? body.base : "";
  const l = await load(u.tx, a);
  const view = (extra: Partial<AttView> = {}) => (
    <AttendancePage c={c} a={a} l={l} loaded={loaded} {...extra} />
  );
  const allowed = new Map(l.people.map((x) => [x.id, x]));
  const checked = new Set<number>();
  for (const [k, v] of Object.entries(body)) {
    if (!k.startsWith("p_")) continue;
    const id = parseId(k.slice(2));
    // Only who the page lists is accepted: someone else, or someone who left and was not on the old record, is refused.
    if (!id || !allowed.has(id) || v !== "1")
      return c.html(view({ error: "không lưu được, dữ liệu không hợp lệ." }), 400);
    checked.add(id);
  }
  const guests = parseGuests(body.guests);
  if (guests === undefined)
    return c.html(
      view({ checked, guests: str(body.guests), guestsError: "Nhập số nguyên từ 0 đến 9999." }),
      400,
    );

  try {
    await u.tx.transaction(async (sp) => {
      const x = sp as unknown as Tx;
      // Lock the activity, then refuse a save made on a copy older than what is stored (ADR 0022).
      const now = (
        (await x.execute(
          sql`select coalesce((extract(epoch from attendance_saved_at) * 1000000)::bigint::text, '') as s
              from activity where id = ${a.id} for update`,
        )) as unknown as { rows: { s: string }[] }
      ).rows[0]?.s;
      if ((now ?? "") !== loaded) throw new Conflict();
      const old = new Map(
        (
          await x
            .select({ id: activityAttendee.memberId, troopId: activityAttendee.troopId })
            .from(activityAttendee)
            .where(eq(activityAttendee.activityId, a.id))
        ).map((r) => [r.id, r.troopId]),
      );
      const current = new Map(
        (await x.select({ id: member.id, troopId: member.troopId }).from(member)).map((m) => [
          m.id,
          m.troopId,
        ]),
      );
      await x.delete(activityAttendee).where(eq(activityAttendee.activityId, a.id));
      const rows = [...checked].map((id) => {
        const isDs = allowed.get(id)?.kind === "doan_sinh";
        return {
          unitId: u.unitId,
          activityId: a.id,
          memberId: id,
          // The Đoàn at the time of saving: kept for who was already on the record.
          troopId: !isDs ? null : old.has(id) ? (old.get(id) ?? null) : (current.get(id) ?? null),
        };
      });
      if (rows.length > 0) await x.insert(activityAttendee).values(rows);
      await x
        .update(activity)
        .set({ guests, attendanceSavedBy: u.leader.id, attendanceSavedAt: sql`now()` })
        .where(eq(activity.id, a.id));
    });
  } catch (err) {
    const code =
      (err as { code?: string; cause?: { code?: string } }).cause?.code ??
      (err as { code?: string }).code;
    if (!(err instanceof Conflict) && code !== "23505") throw err;
    const fresh = (await findActivity(c)) ?? a;
    const lf = await load(u.tx, fresh);
    return c.html(
      <AttendancePage
        c={c}
        a={fresh}
        l={lf}
        loaded={loaded}
        checked={checked}
        guests={String(guests)}
        conflict={lf.savedBy ?? ""}
      />,
      409,
    );
  }
  return c.redirect(`${base(c)}/${a.id}`, 303);
});
