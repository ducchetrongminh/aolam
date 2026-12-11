import { and, countDistinct, eq, inArray, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import type { Tx } from "./db/client";
import { headcount, member, position, THUONG_VU, troop, unit } from "./db/schema";
import { btnPrimary, btnSecondary, input, Layout, linkBtn, notice, PageTitle } from "./layout";
import { activeCounts } from "./member-queries";
import { parseDate, todayVN } from "./member-rules";
import type { UnitEnv } from "./unit";
import {
  addDays,
  dayLabel,
  defaultWeek,
  meetingOn,
  pickWeek,
  type Weekday,
  weekStart,
} from "./week";

// Sĩ số gia đình (spec 007 part 1, plan 007, ADR 0017). Every Huynh trưởng of the unit may view
// and save (no role check beyond `unitGuard`). The view page shows numbers only; the entry form
// is its own page (PO, mock-up; Atlassian: enter data on a dedicated page). One record per week:
// a save replaces the week, and a save made on a stale copy is refused (409), never merged.

type Ctx = Context<UnitEnv>;
export const headcountRoutes = new Hono<UnitEnv>();

const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const MAX = 9999;

type Saved = typeof headcount.$inferSelect;
type Week = {
  week: string; // Monday
  last: string; // the default week: no later week may be opened or saved
  meetingOn: string;
  troops: { id: number; name: string }[];
  rows: Map<number | null, Saved>; // by troop id; null = Ban Thường vụ
  stamp: string; // saved_at of the week in microseconds, "" when not saved
  savedBy: string | undefined; // name; "" when that Huynh trưởng was deleted
  savedAt: Date | undefined;
};

export const weekday = async (tx: Tx) =>
  ((await tx.select({ d: unit.meetingWeekday }).from(unit))[0]?.d ?? 7) as Weekday;

async function loadWeek(tx: Tx, param: unknown): Promise<Week> {
  const day = await weekday(tx);
  const today = todayVN();
  const week = pickWeek(param, today, day);
  const troops = (await tx.select({ id: troop.id, name: troop.name }).from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const saved = await tx.select().from(headcount).where(eq(headcount.weekStart, week));
  const stamp = (
    await tx.execute(
      sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
          from headcount where week_start = ${week}`,
    )
  ).rows[0]?.s as string;
  const first = saved[0];
  let savedBy: string | undefined;
  if (first) {
    savedBy = first.savedBy
      ? ((
          await tx.select({ n: member.fullName }).from(member).where(eq(member.id, first.savedBy))
        )[0]?.n ?? "")
      : "";
  }
  return {
    week,
    last: defaultWeek(today, day),
    meetingOn: first?.meetingOn ?? meetingOn(week, day),
    troops,
    rows: new Map(saved.map((r) => [r.troopId, r])),
    stamp: stamp ?? "",
    savedBy,
    savedAt: first?.savedAt,
  };
}

/** Distinct active Huynh trưởng holding a Thường vụ position (a person counts once). */
async function thuongVuCount(tx: Tx): Promise<number> {
  const rows = await tx
    .select({ n: countDistinct(position.memberId) })
    .from(position)
    .innerJoin(member, eq(member.id, position.memberId))
    .where(and(inArray(position.kind, [...THUONG_VU]), eq(member.status, "active")));
  return rows[0]?.n ?? 0;
}

export const timeVN = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
const savedLine = (w: Week) =>
  w.savedAt
    ? `Lưu lần cuối: ${w.savedBy || "Huynh trưởng đã bị xóa"}, ${timeVN(w.savedAt)} ${dayLabel(todayVN(w.savedAt))}`
    : "";

const doanSinhOf = (r: Saved) => (r.returningPresent ?? 0) + (r.newPresent ?? 0);
const presentOf = (r: Saved) => doanSinhOf(r) + r.huynhTruongPresent;

export const WeekNav = (p: { c: Ctx; w: { week: string; last: string }; path: string }) => (
  <div class="mt-4 flex items-center justify-between">
    <a
      href={`${base(p.c)}${p.path}?tuan=${addDays(p.w.week, -7)}`}
      class={`${linkBtn} -ml-3 no-underline`}
    >
      ‹ Tuần trước
    </a>
    {p.w.week < p.w.last ? (
      <a
        href={`${base(p.c)}${p.path}?tuan=${addDays(p.w.week, 7)}`}
        class={`${linkBtn} -mr-3 no-underline`}
      >
        Tuần sau ›
      </a>
    ) : null}
  </div>
);

const NoTroop = (p: { c: Ctx }) => (
  <div class="mt-4 text-base">
    <p>
      Đơn vị chưa có Đoàn. Chỉ ghi được Ban Thường vụ.
      {p.c.var.unit.roles.isManager ? "" : " Hãy nhờ Thường vụ tạo Đoàn."}
    </p>
    {p.c.var.unit.roles.isManager && (
      <a href={`${base(p.c)}/doan/them`} class={`${linkBtn} -ml-3`}>
        Tạo Đoàn
      </a>
    )}
  </div>
);

/** One Đoàn (or Ban Thường vụ) of the week: name and hiện diện, then the details. */
const Line = (p: { name: string; total: number | undefined; detail: string }) => (
  <li class="min-h-14 border-b border-stone-200 py-3">
    <span class="flex items-baseline justify-between gap-3">
      <span class="font-semibold">{p.name}</span>
      {p.total === undefined ? (
        <span class="text-base text-stone-500">Chưa ghi</span>
      ) : (
        <span class="text-xl font-bold tabular-nums">{p.total}</span>
      )}
    </span>
    {p.detail && <span class="block text-sm text-stone-600">{p.detail}</span>}
  </li>
);

// ---------------------------------------------------------------- view

headcountRoutes.get("/don-vi/:unit/si-so", async (c) => {
  const u = c.var.unit;
  const w = await loadWeek(u.tx, c.req.query("tuan"));
  const btv = w.rows.get(null);
  const done = w.troops.flatMap((t) => {
    const r = w.rows.get(t.id);
    return r ? [r] : [];
  });
  const ds = done.reduce((s, r) => s + doanSinhOf(r), 0);
  const enrolled = done.reduce((s, r) => s + r.enrolled, 0);
  const ht = done.reduce((s, r) => s + r.huynhTruongPresent, 0);
  const total = ds + ht + (btv?.huynhTruongPresent ?? 0);
  const entry = `${base(c)}/si-so/ghi?tuan=${w.week}`;
  return c.html(
    <Layout title="Sĩ số gia đình" loggedIn>
      <PageTitle eyebrow={u.unitName}>Sĩ số {dayLabel(w.meetingOn)}</PageTitle>
      <WeekNav c={c} w={w} path="/si-so" />
      {c.req.query("da-luu") === "1" && w.rows.size > 0 && (
        <p
          role="status"
          class="mt-4 rounded-2xl border border-brand-600 bg-brand-50 p-4 font-semibold text-brand-800"
        >
          Đã lưu.
        </p>
      )}
      {w.troops.length === 0 && <NoTroop c={c} />}
      {w.rows.size === 0 ? (
        <>
          <p class="mt-6">Tuần này chưa ghi sĩ số.</p>
          <a href={entry} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
            Ghi sĩ số
          </a>
        </>
      ) : (
        <>
          <p class="mt-6 text-base text-stone-600">Hiện diện toàn gia đình</p>
          <p class="text-5xl font-bold tabular-nums" data-total>
            {total}
          </p>
          <p class="mt-2 text-base text-stone-700">
            Đoàn sinh {ds}/{enrolled} · Huynh trưởng {ht} · Ban Thường vụ{" "}
            {btv ? `${btv.huynhTruongPresent}/${btv.enrolled}` : "chưa ghi"}
          </p>
          <ul class="mt-8 border-t border-stone-200 md:max-w-2xl">
            {w.troops.map((t) => {
              const r = w.rows.get(t.id);
              return (
                <Line
                  name={t.name}
                  total={r ? presentOf(r) : undefined}
                  detail={
                    r
                      ? `Đoàn sinh ${doanSinhOf(r)}/${r.enrolled}${r.newPresent ? ` (${r.newPresent} mới)` : ""} · Huynh trưởng ${r.huynhTruongPresent}`
                      : ""
                  }
                />
              );
            })}
            <Line
              name="Ban Thường vụ"
              total={btv?.huynhTruongPresent}
              detail={btv ? `Sĩ số ${btv.enrolled}` : ""}
            />
          </ul>
          <p class="mt-4 text-sm text-stone-600">{savedLine(w)}</p>
          <a href={entry} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
            Sửa sĩ số
          </a>
        </>
      )}
      <div class="mt-4 -ml-3">
        <a href={`${base(c)}/si-so/lich-su`} class={linkBtn}>
          Lịch sử sinh hoạt
        </a>
      </div>
    </Layout>,
  );
});

// ---------------------------------------------------------------- entry form

type Fields = Record<string, string>;
type Errors = Record<string, string>;
const numIn = `${input} w-full text-right tabular-nums`;
const bad = (e?: string) => (e ? "border-red-700!" : "");

const NumField = (p: { name: string; label: string; f: Fields; e: Errors }) => (
  <div>
    <label for={p.name} class="block whitespace-nowrap text-sm font-semibold">
      {p.label}
    </label>
    <input
      id={p.name}
      name={p.name}
      class={`${numIn} ${bad(p.e[p.name])}`}
      inputmode="numeric"
      pattern="[0-9]*"
      autocomplete="off"
      value={p.f[p.name] ?? ""}
      aria-invalid={p.e[p.name] ? "true" : undefined}
      aria-describedby={p.e[p.name] ? `${p.name}-err` : undefined}
    />
  </div>
);
const FieldErrors = (p: { names: string[]; e: Errors }) => (
  <>
    {p.names.map((n) =>
      p.e[n] ? (
        <p id={`${n}-err`} role="alert" class="mt-1 text-base text-red-700">
          {p.e[n]}
        </p>
      ) : null,
    )}
  </>
);
const Enrolled = (p: { name: string; label: string; aria: string; f: Fields; e: Errors }) => (
  <details class="mt-1" open={!!p.e[p.name]}>
    <summary class="inline-flex min-h-12 cursor-pointer list-none items-center text-base text-stone-600">
      {p.label}: {p.f[p.name] || "0"} · <span class="ml-1 text-brand-700 underline">Sửa</span>
    </summary>
    <input
      name={p.name}
      class={`${numIn} max-w-[7rem] ${bad(p.e[p.name])}`}
      inputmode="numeric"
      pattern="[0-9]*"
      autocomplete="off"
      value={p.f[p.name] ?? ""}
      aria-label={p.aria}
      aria-invalid={p.e[p.name] ? "true" : undefined}
    />
  </details>
);

/** The form's values: posted ones, or the saved week, or the prefill (Sĩ số only). */
async function initial(tx: Tx, w: Week): Promise<Fields> {
  const active = await activeCounts(tx);
  const f: Fields = {};
  const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  // A Đoàn with a roll call that week (part 2) and no saved numbers: Đoàn sinh "Có mặt" and
  // Huynh trưởng "Có mặt" prefill the cũ and Huynh trưởng fields; the person editing may change them.
  const called = (
    await tx.execute(
      sql`select r.troop_id, m.kind, count(*)::int as n
          from roll_call r join member m on m.unit_id = r.unit_id and m.id = r.member_id
          where r.week_start = ${w.week} and r.status = 'present' group by r.troop_id, m.kind`,
    )
  ).rows as { troop_id: number; kind: string; n: number }[];
  const rolled = (id: number) => (kind: string) =>
    called.find((x) => x.troop_id === id && x.kind === kind)?.n;
  const hasCall = new Set(
    (
      await tx.execute(sql`select distinct troop_id from roll_call where week_start = ${w.week}`)
    ).rows.map((x) => x.troop_id as number),
  );
  for (const t of w.troops) {
    const r = w.rows.get(t.id);
    const prefill = !r && hasCall.has(t.id) ? rolled(t.id) : undefined;
    f[`cu_${t.id}`] = r ? s(r.returningPresent) : String(prefill?.("doan_sinh") ?? "");
    f[`moi_${t.id}`] = s(r?.newPresent);
    f[`ht_${t.id}`] = r ? s(r.huynhTruongPresent) : String(prefill?.("huynh_truong") ?? "");
    f[`ss_${t.id}`] = String(r ? r.enrolled : (active.get(t.id) ?? 0));
  }
  const b = w.rows.get(null);
  f.btv_ht = s(b?.huynhTruongPresent);
  f.btv_ss = String(b ? b.enrolled : await thuongVuCount(tx));
  return f;
}

function EntryPage(p: {
  c: Ctx;
  w: Week;
  f: Fields;
  e: Errors;
  base: string; // the stamp the form was loaded with
  conflict?: string; // name of who saved first
}) {
  const { c, w, f, e } = p;
  const troopsWithErrors = w.troops.filter((t) =>
    ["cu", "moi", "ht", "ss"].some((k) => e[`${k}_${t.id}`]),
  );
  const btvError = !!(e.btv_ht || e.btv_ss);
  const where = [
    ...troopsWithErrors.map((t) => `Đoàn ${t.name}`),
    ...(btvError ? ["Ban Thường vụ"] : []),
  ];
  return (
    <Layout title="Ghi sĩ số" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Ghi sĩ số {dayLabel(w.meetingOn)}</PageTitle>
      <p class="mt-3 text-base text-stone-600">
        Nhập số có mặt. Đoàn để trống là chưa ghi; không ai đến thì ghi 0.
      </p>
      {p.conflict !== undefined && (
        <p role="alert" class={`${notice} mt-4`}>
          <b>Chưa lưu: {p.conflict || "một Huynh trưởng khác"} vừa lưu tuần này trước bạn.</b> Số
          bạn nhập vẫn còn bên dưới.
          <a href={`${base(c)}/si-so?tuan=${w.week}`} class={`${linkBtn} -ml-3 flex w-fit`}>
            Xem bản đã lưu
          </a>
        </p>
      )}
      {where.length > 0 && (
        <p
          role="alert"
          class="mt-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-base text-red-800"
        >
          Chưa lưu. Sửa ô báo đỏ ở {where.join(", ")}.
        </p>
      )}
      {w.troops.length === 0 && <NoTroop c={c} />}
      <form method="post" action={`${base(c)}/si-so/ghi?tuan=${w.week}`} novalidate class="mt-2">
        <input type="hidden" name="base" value={p.base} />
        {w.troops.map((t) => (
          <fieldset class="border-b border-stone-200 py-5">
            <legend class="contents">
              <h2 class="text-lg font-bold">{t.name}</h2>
            </legend>
            <div class="mt-2 grid max-w-md grid-cols-3 gap-2">
              <NumField name={`cu_${t.id}`} label="Đoàn sinh cũ" f={f} e={e} />
              <NumField name={`moi_${t.id}`} label="Đoàn sinh mới" f={f} e={e} />
              <NumField name={`ht_${t.id}`} label="Huynh trưởng" f={f} e={e} />
            </div>
            <FieldErrors names={[`cu_${t.id}`, `moi_${t.id}`, `ht_${t.id}`]} e={e} />
            <Enrolled
              name={`ss_${t.id}`}
              label="Sĩ số Đoàn sinh"
              aria={`Sĩ số Đoàn sinh ${t.name}`}
              f={f}
              e={e}
            />
            <FieldErrors names={[`ss_${t.id}`]} e={e} />
          </fieldset>
        ))}
        <fieldset class="py-5">
          <legend class="contents">
            <h2 class="text-lg font-bold">Ban Thường vụ</h2>
          </legend>
          <p class="text-sm text-stone-600">Người đếm ở đây thì không đếm lại ở Đoàn.</p>
          <div class="mt-2 grid max-w-md grid-cols-3 gap-2">
            <NumField name="btv_ht" label="Có mặt" f={f} e={e} />
          </div>
          <FieldErrors names={["btv_ht"]} e={e} />
          <Enrolled name="btv_ss" label="Sĩ số" aria="Sĩ số Ban Thường vụ" f={f} e={e} />
          <FieldErrors names={["btv_ss"]} e={e} />
        </fieldset>
        <div class="mt-4 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            Lưu
          </button>
          <a href={`${base(c)}/si-so?tuan=${w.week}`} class={`${btnSecondary} w-full md:w-auto`}>
            Hủy
          </a>
        </div>
      </form>
    </Layout>
  );
}

/** A later week than the default one is never opened for entry, nor saved (spec AC). */
const isLater = (param: unknown, w: Week) => {
  const d = parseDate(param);
  return !!d && weekStart(d) > w.last;
};

headcountRoutes.get("/don-vi/:unit/si-so/ghi", async (c) => {
  const tx = c.var.unit.tx;
  const w = await loadWeek(tx, c.req.query("tuan"));
  if (isLater(c.req.query("tuan"), w))
    return c.redirect(`${base(c)}/si-so/ghi?tuan=${w.week}`, 303);
  return c.html(<EntryPage c={c} w={w} f={await initial(tx, w)} e={{}} base={w.stamp} />);
});

const NUMBER = /^\d+$/;
const LABEL: Record<string, string> = {
  cu: "Đoàn sinh cũ",
  moi: "Đoàn sinh mới",
  ht: "Huynh trưởng",
  ss: "Sĩ số Đoàn sinh",
  btv_ht: "Có mặt",
  btv_ss: "Sĩ số",
};
const num = (v: string) => (v === "" ? 0 : Number(v));

class Conflict extends Error {}

headcountRoutes.post("/don-vi/:unit/si-so/ghi", async (c) => {
  const u = c.var.unit;
  const tx = u.tx;
  const w = await loadWeek(tx, c.req.query("tuan"));
  if (!parseDate(c.req.query("tuan")) || isLater(c.req.query("tuan"), w))
    return c.redirect(`${base(c)}/si-so?tuan=${w.week}`, 303);
  const body = await c.req.parseBody();
  const f: Fields = {};
  const names = [
    ...w.troops.flatMap((t) => ["cu", "moi", "ht", "ss"].map((k) => `${k}_${t.id}`)),
    "btv_ht",
    "btv_ss",
  ];
  for (const n of names) {
    const v = body[n];
    f[n] = typeof v === "string" ? v.trim().slice(0, 12) : "";
  }
  const e: Errors = {};
  for (const n of names) {
    if (f[n] === "") continue;
    const label = LABEL[n.split("_")[0] === "btv" ? n : (n.split("_")[0] ?? "")] ?? "";
    if (!NUMBER.test(f[n] ?? "")) e[n] = `${label}: nhập số từ 0 trở lên.`;
    else if (Number(f[n]) > MAX) e[n] = `${label}: nhập số không quá ${MAX}.`;
  }
  const loaded = typeof body.base === "string" ? body.base : "";
  if (Object.keys(e).length > 0)
    return c.html(<EntryPage c={c} w={w} f={f} e={e} base={loaded} />, 400);

  const filled = w.troops.filter((t) => ["cu", "moi", "ht"].some((k) => f[`${k}_${t.id}`] !== ""));
  const rows = filled.map((t) => ({
    troopId: t.id as number | null,
    enrolled: num(f[`ss_${t.id}`] ?? ""),
    returningPresent: num(f[`cu_${t.id}`] ?? "") as number | null,
    newPresent: num(f[`moi_${t.id}`] ?? "") as number | null,
    huynhTruongPresent: num(f[`ht_${t.id}`] ?? ""),
  }));
  if (f.btv_ht !== "")
    rows.push({
      troopId: null,
      enrolled: num(f.btv_ss ?? ""),
      returningPresent: null,
      newPresent: null,
      huynhTruongPresent: num(f.btv_ht ?? ""),
    });

  try {
    await tx.transaction(async (sp) => {
      const t = sp as unknown as Tx;
      // Lock the week, then refuse a save made on a copy older than what is stored (ADR 0017).
      const now = (
        await t.execute(
          sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
              from (select saved_at from headcount where week_start = ${w.week} for update) x`,
        )
      ).rows[0]?.s as string;
      if ((now ?? "") !== loaded) throw new Conflict();
      await t.delete(headcount).where(eq(headcount.weekStart, w.week));
      if (rows.length > 0)
        await t.insert(headcount).values(
          rows.map((r) => ({
            ...r,
            unitId: u.unitId,
            weekStart: w.week,
            meetingOn: w.meetingOn,
            savedBy: u.leader.id,
          })),
        );
    });
  } catch (err) {
    const code =
      (err as { code?: string; cause?: { code?: string } }).cause?.code ??
      (err as { code?: string }).code;
    if (!(err instanceof Conflict) && code !== "23505") throw err;
    const now = await loadWeek(tx, w.week);
    return c.html(
      <EntryPage c={c} w={now} f={f} e={{}} base={loaded} conflict={now.savedBy ?? ""} />,
      409,
    );
  }
  return c.redirect(`${base(c)}/si-so?tuan=${w.week}&da-luu=1`, 303);
});

// ---------------------------------------------------------------- history

const PAGE = 12;

headcountRoutes.get("/don-vi/:unit/si-so/lich-su", async (c) => {
  const u = c.var.unit;
  const asked = Number(c.req.query("trang"));
  const pages = Number.isInteger(asked) && asked >= 1 && asked <= 100 ? asked : 1;
  const weeks = (
    await u.tx.execute(sql`
      select week_start::text as week, max(meeting_on)::text as meeting_on,
        coalesce(sum(returning_present + new_present) filter (where troop_id is not null), 0)::int as ds,
        coalesce(sum(enrolled) filter (where troop_id is not null), 0)::int as ss,
        coalesce(sum(huynh_truong_present) filter (where troop_id is not null), 0)::int as ht,
        max(huynh_truong_present) filter (where troop_id is null) as btv,
        max(enrolled) filter (where troop_id is null) as btv_ss
      from headcount group by week_start order by week_start desc limit ${pages * PAGE + 1}`)
  ).rows as {
    week: string;
    meeting_on: string;
    ds: number;
    ss: number;
    ht: number;
    btv: number | null;
    btv_ss: number | null;
  }[];
  const more = weeks.length > pages * PAGE;
  const shown = weeks.slice(0, pages * PAGE);
  return c.html(
    <Layout title="Lịch sử sinh hoạt" loggedIn>
      <PageTitle eyebrow={u.unitName}>Lịch sử sinh hoạt</PageTitle>
      {shown.length === 0 ? (
        <>
          <p class="mt-6">Chưa ghi sĩ số tuần nào.</p>
          <a href={`${base(c)}/si-so/ghi`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
            Ghi sĩ số tuần này
          </a>
        </>
      ) : (
        <>
          <ul class="mt-6 border-t border-stone-200 md:max-w-2xl">
            {shown.map((r) => (
              <li>
                <a
                  href={`${base(c)}/si-so?tuan=${r.week}`}
                  class="flex min-h-14 items-center gap-3 border-b border-stone-200 py-3 hover:bg-stone-50"
                >
                  <span class="min-w-0 flex-1">
                    <span class="flex items-baseline justify-between gap-3">
                      <span class="font-semibold">{dayLabel(r.meeting_on)}</span>
                      <span class="text-xl font-bold tabular-nums">
                        {r.ds + r.ht + Number(r.btv ?? 0)}
                      </span>
                    </span>
                    <span class="block text-sm text-stone-600">
                      Đoàn sinh {r.ds}/{r.ss} · Huynh trưởng {r.ht} · Ban Thường vụ{" "}
                      {r.btv === null ? "chưa ghi" : `${r.btv}/${r.btv_ss}`}
                    </span>
                  </span>
                  <span aria-hidden="true" class="text-2xl text-stone-500">
                    ›
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {more && (
            <a
              href={`${base(c)}/si-so/lich-su?trang=${pages + 1}`}
              class={`${btnSecondary} mt-6 w-full md:w-auto`}
            >
              Xem thêm
            </a>
          )}
        </>
      )}
      <div class="mt-4 -ml-3">
        <a href={`${base(c)}/si-so`} class={linkBtn}>
          Quay lại sĩ số tuần này
        </a>
      </div>
    </Layout>,
  );
});
