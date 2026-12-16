import { eq, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import { troop } from "./db/schema";
import { timeVN, WeekNav } from "./headcount";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, Layout, linkBtn, notice, PageTitle } from "./layout";
import { canEditRollCall } from "./member-access";
import { formatDate, parseDate, todayVN } from "./member-rules";
import {
  Conflict,
  isLater,
  type Loaded,
  loadPeople,
  loadRecord,
  pick,
  type Record_,
  rollCallHistory,
  saveRollCall,
  type Week,
} from "./roll-call-data";
import { isMark, type Person, type RollStatus } from "./roll-call-people";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";
import { dayLabel } from "./week";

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
const MISS = "ring-2 ring-red-600 ring-offset-1";
const OK_ROW = "ring-0";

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
        <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table class="w-full min-w-[36rem] border-collapse text-left text-base">
            <thead>
              <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                <th class="w-12 px-3 py-3 font-semibold">STT</th>
                <th class="px-3 py-3 font-semibold">Đoàn</th>
                <th class="px-3 py-3 font-semibold">Tình hình hiện diện</th>
                <th class="w-36 px-3 py-3 text-right font-semibold">Điểm danh</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200">
              {troops.map((t, i) => {
                const ds = by(t.id, "doan_sinh");
                const ht = by(t.id, "huynh_truong");
                const marked = Boolean(ds || ht);
                return (
                  <tr class="hover:bg-stone-50/70">
                    <td class="px-3 py-3 tabular-nums text-stone-500">{i + 1}</td>
                    <td class="px-3 py-3 font-semibold text-stone-900">
                      <a
                        href={`${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`}
                        class="text-brand-800 hover:underline"
                      >
                        {t.name}
                      </a>
                    </td>
                    <td class="px-3 py-3 tabular-nums text-stone-700">{lineOf(ds, ht)}</td>
                    <td class="px-3 py-3 text-right whitespace-nowrap">
                      <a
                        href={`${base(c)}/diem-danh/doan/${t.id}?tuan=${w.week}`}
                        class="inline-flex min-h-10 items-center justify-center rounded-xl border border-brand-600/40 bg-brand-50 px-3 text-center text-sm font-semibold text-brand-800 hover:bg-brand-100"
                      >
                        {marked ? "Xem / sửa ›" : "Điểm danh ›"}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
async function findTroop(c: Ctx): Promise<TroopRow | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await c.var.unit.tx.select().from(troop).where(eq(troop.id, id)))[0];
}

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
    r.classList.remove("ring-2", "ring-red-600", "ring-offset-1");
    r.classList.add("ring-0");
  };
  rows.forEach((r) => r.addEventListener("click", () => { set(r, NEXT[val(r)]); count(); }));
  f.querySelectorAll("[data-all]").forEach((all) =>
    all.addEventListener("click", () => { rows.forEach((r) => { if (val(r) === "") set(r, "present"); }); count(); }),
  );
  const err = f.querySelector("[data-neterr]");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btns = [...f.querySelectorAll("[data-save]")];
    btns.forEach((b) => { b.disabled = true; });
    err.hidden = true;
    try {
      const res = await fetch(f.action, { method: "POST", body: new URLSearchParams(new FormData(f)) });
      if (res.status >= 500) throw new Error("server");
      if (res.redirected && res.ok) { location.href = res.url; return; }
      const html = await res.text();
      document.open(); document.write(html); document.close();
    } catch (_) {
      err.hidden = false;
      btns.forEach((b) => { b.disabled = false; });
      err.scrollIntoView({ block: "center" });
    }
  });
  count();
})();
</script>`);

function PersonLine(p: {
  idx: number;
  groupTitle: string;
  person: Person;
  mark: RollStatus | "";
  edit: boolean;
  missing: boolean;
  optional?: boolean;
}) {
  const { person: x } = p;
  return (
    <tr class="hover:bg-stone-50/70">
      <td class="w-12 px-3 py-2.5 text-center tabular-nums text-stone-500">{p.idx}</td>
      <td class="px-3 py-2.5">
        <span class="block font-semibold leading-tight text-stone-900">{x.name}</span>
        {x.note && <span class="block text-xs text-stone-600">{x.note}</span>}
      </td>
      <td class="px-3 py-2.5 whitespace-nowrap text-sm text-stone-600">{p.groupTitle}</td>
      <td class="px-3 py-2.5 text-right whitespace-nowrap">
        {!p.edit ? (
          <span class={TAG[p.mark]}>{LABEL[p.mark].replace(/^[✓–✕] /, "")}</span>
        ) : (
          <div class="inline-flex items-center justify-end">
            <button
              type="button"
              data-row
              data-opt={p.optional ? "1" : undefined}
              class={`inline-flex cursor-pointer items-center justify-center rounded-full p-0 text-center ${p.missing ? MISS : OK_ROW}`}
            >
              <span data-chip class={CHIP[p.mark]}>
                {LABEL[p.mark]}
              </span>
            </button>
            <input type="hidden" name={`m_${x.id}`} value={p.mark} />
          </div>
        )}
      </td>
    </tr>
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
  const edit = canEditRollCall(c.var.unit.roles, t.id);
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
    <Layout title={`Điểm danh ${t.name}`} loggedIn wide>
      {!c.var.unit.activeTroop && (
        <a href={back} class={`${linkBtn} -ml-3`}>
          ‹ Điểm danh
        </a>
      )}
      <PageTitle eyebrow={c.var.unit.unitName}>{`Điểm danh · ${t.name}`}</PageTitle>
      <p class="mt-2 text-base text-stone-600">
        {dayLabel(rec.meetingOn ?? w.meetingOn)}
        {saved}
      </p>
      <WeekNav c={c} w={w} path={`/diem-danh/doan/${t.id}`} />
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
          <div class="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white py-2.5 font-bold tabular-nums">
            <span data-count>
              Có mặt {here}/{total}
            </span>
            {edit && (
              <div class="flex items-center gap-2">
                <button type="button" data-all class={`${btnSecondary} min-h-10 px-3 text-sm`}>
                  Tất cả có mặt
                </button>
                <button type="submit" data-save class={`${btnPrimary} min-h-10 px-4 text-sm`}>
                  Lưu
                </button>
              </div>
            )}
          </div>
          <div class="mt-3 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table class="w-full min-w-[34rem] border-collapse text-left text-base">
              <thead>
                <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                  <th class="w-12 px-3 py-3 text-center font-semibold">STT</th>
                  <th class="px-3 py-3 font-semibold">Họ và tên</th>
                  <th class="w-44 px-3 py-3 font-semibold">Đội / Chúng / Đàn</th>
                  <th class="w-48 px-3 py-3 text-right font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-200">
                {(() => {
                  let seq = 0;
                  return groups.flatMap((g) => [
                    <tr class="bg-stone-50/90">
                      <td
                        colspan={4}
                        class="px-3 py-2 text-xs font-bold uppercase tracking-wide text-stone-600"
                      >
                        {g.title}
                      </td>
                    </tr>,
                    ...g.rows.map((x) => {
                      seq += 1;
                      return (
                        <PersonLine
                          idx={seq}
                          groupTitle={g.title}
                          person={x}
                          mark={markOf(x)}
                          edit={edit}
                          optional={g.optional}
                          missing={!!p.missing?.has(x.id)}
                        />
                      );
                    }),
                  ]);
                })()}
              </tbody>
            </table>
          </div>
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
              Chỉ Đoàn trưởng, Đoàn phó phụ trách Đoàn này điểm danh được. Các chức vụ khác chỉ xem.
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
        Chỉ Đoàn trưởng, Đoàn phó phụ trách Đoàn này mới điểm danh được. Bạn vẫn xem được.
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

rollCallRoutes.post("/don-vi/:unit/diem-danh/doan/:id", async (c) => {
  const u = c.var.unit;
  const t = await findTroop(c);
  if (!t) return missingTroop(c);
  const w = await pick(u.tx, c.req.query("tuan"));
  if (!canEditRollCall(u.roles, t.id))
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
    await saveRollCall(u.tx, {
      unitId: u.unitId,
      leaderId: u.leader.id,
      week: w.week,
      troopId: t.id,
      meetingOn: v.rec.meetingOn ?? w.meetingOn,
      rows,
      loaded,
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
  const weeks = await rollCallHistory(u.tx, t.id, pages * PAGE + 1);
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
