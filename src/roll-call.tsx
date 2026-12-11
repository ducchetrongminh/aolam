import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import type { Tx } from "./db/client";
import { member, position, rollCall, squad, troop, troopAssignment } from "./db/schema";
import { timeVN, WeekNav, weekday } from "./headcount";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, Layout, linkBtn, notice, PageTitle } from "./layout";
import { canEditMember } from "./member-access";
import { formatDate, parseDate, todayVN } from "./member-rules";
import {
  type Candidate,
  isMark,
  type Person,
  type RollStatus,
  rollCallPeople,
} from "./roll-call-people";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";
import { dayLabel, defaultWeek, meetingOn, pickWeek, weekStart } from "./week";

// Điểm danh Đoàn (spec 007 part 2, plan 007, ADR 0017). Everyone of the unit may view; a manager
// or the Huynh trưởng in charge of the Đoàn marks. One record per Đoàn per week: a save replaces
// the Đoàn's rows of the week, and a save made on a stale copy is refused (409), never merged.
// Personal data (children's attendance): no names in logs, no reason for absence.

type Ctx = Context<UnitEnv>;
export const rollCallRoutes = new Hono<UnitEnv>();

const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;

const LABEL: Record<RollStatus | "", string> = {
  "": "Chưa chọn",
  present: "✓ Có mặt",
  excused: "– Vắng có phép",
  unexcused: "✕ Vắng không phép",
};
const chipBase =
  "flex min-h-11 min-w-[8.25rem] shrink-0 items-center justify-center gap-1 rounded-full border-2 px-3 text-sm font-bold";
const CHIP: Record<RollStatus | "", string> = {
  "": `${chipBase} border-dashed border-stone-400 bg-white font-semibold text-stone-600`,
  present: `${chipBase} border-brand-600 bg-brand-100 text-brand-800`,
  excused: `${chipBase} border-amber-600 bg-amber-100 text-amber-900`,
  unexcused: `${chipBase} border-red-600 bg-red-100 text-red-800`,
};
// Read-only rows: a plain label, not a control.
const TAG: Record<RollStatus | "", string> = {
  "": "rounded-md bg-stone-100 px-2 py-1 text-sm font-bold text-stone-600",
  present: "rounded-md bg-brand-100 px-2 py-1 text-sm font-bold text-brand-800",
  excused: "rounded-md bg-amber-100 px-2 py-1 text-sm font-bold text-amber-900",
  unexcused: "rounded-md bg-red-100 px-2 py-1 text-sm font-bold text-red-800",
};
const MISS = "border-red-600";
const OK_ROW = "border-transparent";

type Week = { week: string; last: string; meetingOn: string };

async function pick(tx: Tx, param: unknown): Promise<Week> {
  const day = await weekday(tx);
  const today = todayVN();
  const week = pickWeek(param, today, day);
  return { week, last: defaultWeek(today, day), meetingOn: meetingOn(week, day) };
}
const isLater = (param: unknown, w: Week) => {
  const d = parseDate(param);
  return !!d && weekStart(d) > w.last;
};

// ---------------------------------------------------------------- overview

type Counts = { n: number; present: number };
const lineOf = (ds?: Counts, ht?: Counts) =>
  ds || ht
    ? `Đoàn sinh có mặt ${ds?.present ?? 0}/${ds?.n ?? 0} · Huynh trưởng có mặt ${ht?.present ?? 0}/${ht?.n ?? 0}`
    : "Chưa điểm danh";

rollCallRoutes.get("/don-vi/:unit/diem-danh", async (c) => {
  const u = c.var.unit;
  const w = await pick(u.tx, c.req.query("tuan"));
  const troops = (await u.tx.select({ id: troop.id, name: troop.name }).from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const rows = (
    await u.tx.execute(sql`
      select r.troop_id, m.kind, count(*)::int as n,
        (count(*) filter (where r.status = 'present'))::int as present, max(r.meeting_on)::text as on
      from roll_call r join member m on m.unit_id = r.unit_id and m.id = r.member_id
      where r.week_start = ${w.week} group by r.troop_id, m.kind`)
  ).rows as { troop_id: number; kind: string; n: number; present: number; on: string }[];
  const by = (id: number, kind: string): Counts | undefined =>
    rows.find((r) => r.troop_id === id && r.kind === kind);
  const on = rows[0]?.on ?? w.meetingOn;
  return c.html(
    <Layout title="Điểm danh" loggedIn>
      <PageTitle eyebrow={u.unitName}>Điểm danh</PageTitle>
      <p class="mt-2 text-base text-stone-600">{dayLabel(on)}</p>
      <WeekNav c={c} w={w} path="/diem-danh" />
      {troops.length === 0 ? (
        <div class="mt-6 text-base">
          <p>Đơn vị chưa có Đoàn.</p>
          {u.roles.isManager && (
            <a href={`${base(c)}/doan/them`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
              Tạo Đoàn
            </a>
          )}
        </div>
      ) : (
        <ul class="mt-4 border-t border-stone-200 md:max-w-2xl">
          {troops.map((t) => (
            <li>
              <a
                href={`${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`}
                class="flex min-h-14 items-center gap-3 border-b border-stone-200 py-3 hover:bg-stone-50"
              >
                <span class="min-w-0 flex-1">
                  <span class="block font-semibold">{t.name}</span>
                  <span class="block text-sm text-stone-600">
                    {lineOf(by(t.id, "doan_sinh"), by(t.id, "huynh_truong"))}
                  </span>
                </span>
                <span aria-hidden="true" class="text-2xl text-stone-500">
                  ›
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p class="mt-4 text-sm text-stone-600">
        Điểm danh không bắt buộc. Đoàn không điểm danh thì ghi số ở Sĩ số.
      </p>
      <div class="-ml-3">
        <a href={`${base(c)}/si-so?tuan=${w.week}`} class={linkBtn}>
          Sĩ số tuần này
        </a>
      </div>
    </Layout>,
  );
});

// ---------------------------------------------------------------- one Đoàn

type TroopRow = typeof troop.$inferSelect;
type Record_ = {
  marks: Map<number, RollStatus>;
  stamp: string; // saved_at in microseconds, "" when not saved
  savedBy: string | undefined; // "" when that Huynh trưởng was deleted
  savedAt: Date | undefined;
  meetingOn: string | undefined;
};

async function findTroop(c: Ctx): Promise<TroopRow | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await c.var.unit.tx.select().from(troop).where(eq(troop.id, id)))[0];
}

async function loadRecord(tx: Tx, t: TroopRow, week: string): Promise<Record_> {
  const rows = await tx
    .select({
      id: rollCall.memberId,
      status: rollCall.status,
      by: rollCall.savedBy,
      at: rollCall.savedAt,
      on: rollCall.meetingOn,
    })
    .from(rollCall)
    .where(and(eq(rollCall.troopId, t.id), eq(rollCall.weekStart, week)));
  const stamp = (
    await tx.execute(
      sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
          from roll_call where week_start = ${week} and troop_id = ${t.id}`,
    )
  ).rows[0]?.s as string;
  const first = rows[0];
  let savedBy: string | undefined;
  if (first)
    savedBy = first.by
      ? ((await tx.select({ n: member.fullName }).from(member).where(eq(member.id, first.by)))[0]
          ?.n ?? "")
      : "";
  return {
    marks: new Map(rows.map((r) => [r.id, r.status])),
    stamp: stamp ?? "",
    savedBy,
    savedAt: first?.at,
    meetingOn: first?.on,
  };
}

async function loadPeople(tx: Tx, t: TroopRow, week: string, on: string, rec: Record_) {
  const saved = [...rec.marks.keys()];
  const people = await tx
    .select({
      id: member.id,
      name: member.fullName,
      kind: member.kind,
      status: member.status,
      troopId: member.troopId,
      squadId: member.squadId,
      joinedOn: member.joinedOn,
    })
    .from(member)
    .where(
      or(
        eq(member.troopId, t.id),
        eq(member.kind, "huynh_truong"),
        saved.length > 0 ? inArray(member.id, saved) : undefined,
      ),
    );
  const held = await tx
    .select({ id: position.memberId })
    .from(position)
    .where(
      and(
        eq(position.troopId, t.id),
        inArray(position.kind, ["troop_leader", "assistant_troop_leader"]),
      ),
    );
  const given = await tx
    .select({ id: troopAssignment.memberId })
    .from(troopAssignment)
    .where(eq(troopAssignment.troopId, t.id));
  const inCharge = new Set([...held, ...given].map((x) => x.id));
  const elsewhere = new Set(
    (
      await tx
        .select({ id: rollCall.memberId })
        .from(rollCall)
        .where(and(eq(rollCall.weekStart, week), ne(rollCall.troopId, t.id)))
    ).map((x) => x.id),
  );
  const candidates: Candidate[] = people.map((m) => ({
    id: m.id,
    name: m.name,
    kind: m.kind,
    status: m.status,
    troopId: m.troopId,
    squadId: m.squadId,
    joinedOn: m.joinedOn,
    inCharge: inCharge.has(m.id),
  }));
  const squads = (await tx.select().from(squad).where(eq(squad.troopId, t.id))).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  return {
    ...rollCallPeople({
      troopId: t.id,
      meetingOn: on,
      candidates,
      saved: rec.marks,
      elsewhere,
    }),
    squads,
  };
}
type Loaded = Awaited<ReturnType<typeof loadPeople>>;

const byName = (a: Person, b: Person) => collator.compare(a.name, b.name);

/** The groups shown, in order: Huynh trưởng, each Đội/Chúng/Đàn, "Chưa xếp", "Mới thêm". */
function groupsOf(l: Loaded): { title: string; rows: Person[]; optional?: boolean }[] {
  const out: { title: string; rows: Person[]; optional?: boolean }[] = [];
  if (l.leaders.length > 0) out.push({ title: "Huynh trưởng", rows: [...l.leaders].sort(byName) });
  const known = new Set(l.squads.map((s) => s.id));
  for (const s of l.squads) {
    const rows = l.doanSinh.filter((p) => p.squadId === s.id).sort(byName);
    if (rows.length > 0) out.push({ title: `${SQUAD_LABEL[s.kind]} ${s.name}`, rows });
  }
  const none = l.doanSinh.filter((p) => !p.squadId || !known.has(p.squadId)).sort(byName);
  if (none.length > 0) out.push({ title: "Chưa xếp", rows: none });
  if (l.added.length > 0)
    out.push({
      title: "Mới thêm, chưa điểm danh",
      rows: [...l.added].sort(byName),
      optional: true,
    });
  return out;
}

const SCRIPT = raw(`<script>
(() => {
  const f = document.querySelector("[data-roll]");
  if (!f) return;
  const L = ${JSON.stringify(LABEL)};
  const C = ${JSON.stringify(CHIP)};
  const NEXT = { "": "present", present: "excused", excused: "unexcused", unexcused: "present" };
  const rows = [...f.querySelectorAll("[data-row]")];
  const val = (r) => r.parentElement.querySelector("input").value;
  const count = () => {
    const total = rows.filter((r) => !(r.hasAttribute("data-opt") && val(r) === "")).length;
    const here = rows.filter((r) => val(r) === "present").length;
    document.querySelectorAll("[data-count]").forEach((e) => { e.textContent = "Có mặt " + here + "/" + total; });
  };
  const set = (r, v) => {
    r.parentElement.querySelector("input").value = v;
    const chip = r.querySelector("[data-chip]");
    chip.className = C[v];
    chip.textContent = L[v];
    r.classList.remove("border-red-600");
    r.classList.add("border-transparent");
  };
  rows.forEach((r) => r.addEventListener("click", () => { set(r, NEXT[val(r)]); count(); }));
  const all = f.querySelector("[data-all]");
  if (all) all.addEventListener("click", () => { rows.forEach((r) => { if (val(r) === "") set(r, "present"); }); count(); });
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
  count();
})();
</script>`);

function PersonLine(p: {
  person: Person;
  mark: RollStatus | "";
  edit: boolean;
  missing: boolean;
  optional?: boolean;
}) {
  const { person: x } = p;
  const name = (
    <span class="min-w-0">
      <span class="block font-semibold leading-tight">{x.name}</span>
      {x.note && <span class="block text-xs text-stone-600">{x.note}</span>}
    </span>
  );
  if (!p.edit)
    return (
      <li class="flex min-h-14 items-center justify-between gap-3 border-b border-stone-200 py-2">
        {name}
        <span class={TAG[p.mark]}>{LABEL[p.mark].replace(/^[✓–✕] /, "")}</span>
      </li>
    );
  return (
    <li>
      <button
        type="button"
        data-row
        data-opt={p.optional ? "1" : undefined}
        class={`flex min-h-[3.75rem] w-full items-center justify-between gap-3 border-b border-l-4 border-b-stone-200 py-2 pl-2 text-left ${p.missing ? MISS : OK_ROW}`}
      >
        {name}
        <span data-chip class={CHIP[p.mark]}>
          {LABEL[p.mark]}
        </span>
      </button>
      <input type="hidden" name={`m_${x.id}`} value={p.mark} />
    </li>
  );
}

type View = {
  c: Ctx;
  t: TroopRow;
  w: Week;
  rec: Record_;
  l: Loaded;
  marks?: Map<number, RollStatus | "">; // posted marks, after a refused save
  missing?: Set<number>;
  error?: string;
  conflict?: string; // name of who saved first ("" = deleted Huynh trưởng)
  loaded: string; // the stamp the form was loaded with
};

function TroopPage(p: View) {
  const { c, t, w, rec, l } = p;
  const edit = canEditMember(c.var.unit.roles, t.id);
  const groups = groupsOf(l);
  const required = groups.filter((g) => !g.optional).flatMap((g) => g.rows);
  const markOf = (x: Person) => p.marks?.get(x.id) ?? x.mark;
  const shown = (g: { optional?: boolean; rows: Person[] }) =>
    g.rows.filter((x) => !g.optional || markOf(x) !== "").length;
  const total = groups.reduce((s, g) => s + shown(g), 0);
  const here = groups.flatMap((g) => g.rows).filter((x) => markOf(x) === "present").length;
  const back = `${base(c)}/diem-danh?tuan=${w.week}`;
  const hid = [
    l.hidden.joinedLater > 0 ? `gia nhập sau ngày sinh hoạt (${l.hidden.joinedLater})` : "",
    l.hidden.elsewhere > 0 ? `đã điểm danh ở Đoàn khác (${l.hidden.elsewhere})` : "",
  ].filter(Boolean);
  const saved = rec.savedAt
    ? ` · ${rec.savedBy || "Huynh trưởng đã bị xóa"} lưu lúc ${timeVN(rec.savedAt)} ${formatDate(todayVN(rec.savedAt))}`
    : "";
  const empty = required.length === 0 && l.added.length === 0;
  const view = !edit && !rec.savedAt;
  return (
    <Layout title={`Điểm danh ${t.name}`} loggedIn>
      <a href={back} class={`${linkBtn} -ml-3`}>
        ‹ Điểm danh
      </a>
      <PageTitle eyebrow={c.var.unit.unitName}>{t.name}</PageTitle>
      <p class="mt-2 text-base text-stone-600">
        {dayLabel(rec.meetingOn ?? w.meetingOn)}
        {saved}
      </p>
      {p.conflict !== undefined && (
        <p
          role="alert"
          class="mt-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-base text-red-800"
        >
          <b>Chưa lưu: {p.conflict || "một người khác"} vừa lưu tuần này trước bạn.</b>
          <a
            href={`${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`}
            class={`${linkBtn} -ml-3 flex w-fit`}
          >
            Mở bản mới
          </a>
        </p>
      )}
      {p.error && (
        <p
          role="alert"
          class="mt-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-base text-red-800"
        >
          <b>{p.error}</b>
        </p>
      )}
      {view ? (
        <p class="mt-6">Đoàn chưa điểm danh tuần này.</p>
      ) : empty ? (
        <>
          <p class="mt-6">Chưa có ai để điểm danh.</p>
          <p class="mt-2 text-sm text-stone-600">
            Thêm Đoàn sinh, hoặc giao Huynh trưởng phụ trách Đoàn.
          </p>
          <a href={`${base(c)}/doan-sinh`} class={`${btnSecondary} mt-4 w-full md:w-auto`}>
            Đoàn sinh
          </a>
        </>
      ) : (
        <form
          method="post"
          action={`${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`}
          data-roll
          class="mt-2"
        >
          <input type="hidden" name="base" value={p.loaded} />
          <div class="sticky top-0 z-10 border-b border-stone-200 bg-white py-2 font-bold tabular-nums">
            <span data-count>
              Có mặt {here}/{total}
            </span>
          </div>
          {groups.map((g) => (
            <section>
              <h2 class="mt-4 border-b-2 border-stone-300 py-1 text-sm font-bold text-stone-600">
                {g.title}
              </h2>
              <ul>
                {g.rows.map((x) => (
                  <PersonLine
                    person={x}
                    mark={markOf(x)}
                    edit={edit}
                    optional={g.optional}
                    missing={!!p.missing?.has(x.id)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {hid.length > 0 && (
            <p class="mt-3 text-sm text-stone-600">
              {l.hidden.joinedLater + l.hidden.elsewhere} người không hiện: {hid.join(", ")}.
            </p>
          )}
          {edit ? (
            <>
              <p data-neterr hidden role="alert" class={`${notice} mt-4`}>
                <b>Không lưu được.</b> Kiểm tra mạng rồi bấm Lưu lại.
              </p>
              <div class="mt-5 flex flex-col gap-3 md:flex-row">
                <button type="submit" data-save class={`${btnPrimary} w-full md:w-auto`}>
                  Lưu
                </button>
                <button type="button" data-all class={`${btnSecondary} w-full md:w-auto`}>
                  Tất cả có mặt
                </button>
              </div>
            </>
          ) : (
            <p class="mt-4 text-sm text-stone-600">
              Chỉ Đoàn trưởng, Đoàn phó hoặc người quản lý sửa được.
            </p>
          )}
        </form>
      )}
      <div class="mt-4 -ml-3">
        <a href={`${base(c)}/diem-danh/doan/${t.id}/lich-su`} class={linkBtn}>
          Lịch sử ›
        </a>
      </div>
      {edit && !empty && !view && SCRIPT}
    </Layout>
  );
}

const missingTroop = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có Đoàn này trong đơn vị.</p>
      <a href={`${base(c)}/diem-danh`} class={`${btnSecondary} w-full md:w-auto`}>
        Về trang điểm danh
      </a>
    </Layout>,
    404,
  );

const forbidden = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Không có quyền" loggedIn>
      <PageTitle>Bạn không có quyền làm việc này</PageTitle>
      <p class="mt-3 text-stone-600">
        Chỉ Thường vụ, Quản trị viên và Huynh trưởng phụ trách Đoàn mới điểm danh được. Bạn vẫn xem
        được.
      </p>
      <a href={back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
    403,
  );

async function page(c: Ctx, t: TroopRow, w: Week, extra: Partial<View> = {}) {
  const tx = c.var.unit.tx;
  const rec = await loadRecord(tx, t, w.week);
  const l = await loadPeople(tx, t, w.week, rec.meetingOn ?? w.meetingOn, rec);
  return { c, t, w, rec, l, loaded: rec.stamp, ...extra } satisfies View;
}

rollCallRoutes.get("/don-vi/:unit/diem-danh/doan/:id", async (c) => {
  const t = await findTroop(c);
  if (!t) return missingTroop(c);
  const w = await pick(c.var.unit.tx, c.req.query("tuan"));
  return c.html(<TroopPage {...(await page(c, t, w))} />);
});

class Conflict extends Error {}

rollCallRoutes.post("/don-vi/:unit/diem-danh/doan/:id", async (c) => {
  const u = c.var.unit;
  const t = await findTroop(c);
  if (!t) return missingTroop(c);
  const w = await pick(u.tx, c.req.query("tuan"));
  if (!canEditMember(u.roles, t.id))
    return forbidden(c, `${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`);
  if (!parseDate(c.req.query("tuan")) || isLater(c.req.query("tuan"), w))
    return c.redirect(`${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`, 303);
  const body = await c.req.parseBody();
  const loaded = typeof body.base === "string" ? body.base : "";
  const v = await page(c, t, w, { loaded });
  const allowed = new Set(groupsOf(v.l).flatMap((g) => g.rows.map((x) => x.id)));
  // Only what the page offers is accepted: anyone else, or a value that is no mark, is refused.
  const marks = new Map<number, RollStatus | "">();
  for (const [k, val] of Object.entries(body)) {
    if (!k.startsWith("m_")) continue;
    const id = parseId(k.slice(2));
    if (!id || !allowed.has(id) || typeof val !== "string" || (val !== "" && !isMark(val)))
      return c.html(<TroopPage {...v} error="Không lưu được: dữ liệu không hợp lệ." />, 400);
    marks.set(id, val as RollStatus | "");
  }
  const groups = groupsOf(v.l);
  const unmarked = groups
    .filter((g) => !g.optional)
    .flatMap((g) => g.rows)
    .filter((x) => (marks.get(x.id) ?? "") === "");
  if (unmarked.length > 0)
    return c.html(
      <TroopPage
        {...v}
        marks={marks}
        missing={new Set(unmarked.map((x) => x.id))}
        error={`Chưa lưu: còn ${unmarked.length} người chưa chọn.`}
      />,
      400,
    );
  const rows = [...marks].flatMap(([id, s]) => (s === "" ? [] : [{ memberId: id, status: s }]));
  if (rows.length === 0) return c.html(<TroopPage {...v} error="Chưa lưu: chưa chọn ai." />, 400);

  try {
    await u.tx.transaction(async (sp) => {
      const x = sp as unknown as Tx;
      // Lock the Đoàn's week, then refuse a save made on a copy older than what is stored (ADR 0017).
      const now = (
        await x.execute(
          sql`select coalesce(max((extract(epoch from saved_at) * 1000000)::bigint)::text, '') as s
              from (select saved_at from roll_call
                    where week_start = ${w.week} and troop_id = ${t.id} for update) q`,
        )
      ).rows[0]?.s as string;
      if ((now ?? "") !== loaded) throw new Conflict();
      await x
        .delete(rollCall)
        .where(and(eq(rollCall.weekStart, w.week), eq(rollCall.troopId, t.id)));
      await x.insert(rollCall).values(
        rows.map((r) => ({
          ...r,
          unitId: u.unitId,
          weekStart: w.week,
          troopId: t.id,
          meetingOn: v.rec.meetingOn ?? w.meetingOn,
          savedBy: u.leader.id,
        })),
      );
    });
  } catch (err) {
    const code =
      (err as { code?: string; cause?: { code?: string } }).cause?.code ??
      (err as { code?: string }).code;
    if (!(err instanceof Conflict) && code !== "23505") throw err;
    const now = await page(c, t, w, { loaded });
    return c.html(<TroopPage {...now} marks={marks} conflict={now.rec.savedBy ?? ""} />, 409);
  }
  return c.redirect(`${base(c)}/diem-danh?tuan=${w.week}`, 303);
});

// ---------------------------------------------------------------- history

const PAGE = 12;

rollCallRoutes.get("/don-vi/:unit/diem-danh/doan/:id/lich-su", async (c) => {
  const u = c.var.unit;
  const t = await findTroop(c);
  if (!t) return missingTroop(c);
  const asked = Number(c.req.query("trang"));
  const pages = Number.isInteger(asked) && asked >= 1 && asked <= 100 ? asked : 1;
  const weeks = (
    await u.tx.execute(sql`
      select r.week_start::text as week, max(r.meeting_on)::text as on,
        (count(*) filter (where m.kind = 'doan_sinh'))::int as ds,
        (count(*) filter (where m.kind = 'doan_sinh' and r.status = 'present'))::int as ds_present,
        (count(*) filter (where m.kind = 'huynh_truong'))::int as ht,
        (count(*) filter (where m.kind = 'huynh_truong' and r.status = 'present'))::int as ht_present
      from roll_call r join member m on m.unit_id = r.unit_id and m.id = r.member_id
      where r.troop_id = ${t.id}
      group by r.week_start order by r.week_start desc limit ${pages * PAGE + 1}`)
  ).rows as {
    week: string;
    on: string;
    ds: number;
    ds_present: number;
    ht: number;
    ht_present: number;
  }[];
  const more = weeks.length > pages * PAGE;
  const shown = weeks.slice(0, pages * PAGE);
  return c.html(
    <Layout title={`Lịch sử điểm danh ${t.name}`} loggedIn>
      <a href={`${base(c)}/diem-danh/doan/${t.id}`} class={`${linkBtn} -ml-3`}>
        ‹ {t.name}
      </a>
      <PageTitle eyebrow={u.unitName}>Lịch sử điểm danh</PageTitle>
      {shown.length === 0 ? (
        <p class="mt-6">Đoàn chưa điểm danh tuần nào.</p>
      ) : (
        <>
          <ul class="mt-4 border-t border-stone-200 md:max-w-2xl">
            {shown.map((r) => (
              <li>
                <a
                  href={`${base(c)}/diem-danh/doan/${t.id}?tuan=${r.week}`}
                  class="flex min-h-14 items-center gap-3 border-b border-stone-200 py-3 hover:bg-stone-50"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block font-semibold">{dayLabel(r.on)}</span>
                    <span class="block text-sm text-stone-600">
                      Đoàn sinh {r.ds_present}/{r.ds} · Huynh trưởng {r.ht_present}/{r.ht}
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
              href={`${base(c)}/diem-danh/doan/${t.id}/lich-su?trang=${pages + 1}`}
              class={`${btnSecondary} mt-6 w-full md:w-auto`}
            >
              Xem thêm
            </a>
          )}
        </>
      )}
    </Layout>,
  );
});
