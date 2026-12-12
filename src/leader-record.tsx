import { and, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import { aiTouched } from "./ai-touch";
import { BRANCH_LABEL } from "./create-unit";
import { member } from "./db/schema";
import { DATE_SCRIPT, DateField } from "./doan-sinh-form";
import { btnPrimary, btnSecondary, Layout, notice, PageTitle } from "./layout";
import { find, list, managerOrSelf, missing } from "./leaders";
import { BRANCH_CODES } from "./levels";
import { formatDate, parseInputDate, profileDateErrors, todayVN } from "./member-rules";
import {
  type Profile,
  ProfileFields,
  profileCheck,
  profileFromBody,
  profileFromRow,
} from "./profile-fields";
import { fillRegisterNo } from "./register-no";
import {
  BranchFields,
  hasBranchData,
  hasBranchError,
  LeaderFields,
  parseTuHoc,
  type Values,
  valuesOf,
} from "./tu-hoc";
import type { UnitEnv } from "./unit";

// Spec 009 T5: a Huynh trưởng's lý lịch and tu học, edited by a manager or by the person
// (the same rule as editing the name, `managerOrSelf`).
type Ctx = Context<UnitEnv>;
const clean = (s: unknown) => (typeof s === "string" ? s.trim() : "");

export const leaderRecord = new Hono<UnitEnv>();
leaderRecord.use("/don-vi/:unit/huynh-truong/:id/ly-lich", managerOrSelf);
leaderRecord.use("/don-vi/:unit/huynh-truong/:id/tu-hoc", managerOrSelf);

const rowOf = async (c: Ctx, id: number) =>
  (
    await c.var.unit.tx
      .select()
      .from(member)
      .where(and(eq(member.id, id), eq(member.kind, "huynh_truong")))
  )[0];

type Dates = { birth: string; joined: string; vow: string };

const ProfilePage = (p: {
  c: Ctx;
  name: string;
  back: string;
  d: Dates;
  v: Profile;
  e: Record<string, string>;
  ai?: boolean;
}) => (
  <Layout title="Sửa lý lịch" loggedIn>
    <PageTitle eyebrow={p.name} ai={p.ai}>
      Lý lịch
    </PageTitle>
    {Object.keys(p.e).length > 0 && (
      <p role="alert" class={`${notice} mt-4 md:max-w-xl`}>
        Chưa lưu được. Hãy sửa các ô báo đỏ.
      </p>
    )}
    <form method="post" action={`${p.back}/ly-lich`} novalidate class="md:max-w-xl">
      <DateField id="birth" label="Ngày sinh" value={p.d.birth} error={p.e.birth} />
      <DateField id="joined" label="Ngày gia nhập" value={p.d.joined} error={p.e.joined} />
      <DateField id="vow" label="Ngày phát nguyện" value={p.d.vow} error={p.e.vow} />
      <ProfileFields v={p.v} e={p.e} />
      <div class="mt-8 flex flex-col gap-3 md:flex-row">
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Lưu
        </button>
        <a href={p.back} class={`${btnSecondary} w-full md:w-auto`}>
          Hủy
        </a>
      </div>
    </form>
    <script>{raw(DATE_SCRIPT)}</script>
  </Layout>
);

leaderRecord.get("/don-vi/:unit/huynh-truong/:id/ly-lich", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const m = await rowOf(c, l.id);
  if (!m) return missing(c);
  const d = (x: string | null) => (x ? formatDate(x) : "");
  return c.html(
    <ProfilePage
      c={c}
      name={l.fullName}
      back={`${list(c)}/${l.id}`}
      d={{ birth: d(m.birthDate), joined: d(m.joinedOn), vow: d(m.vowOn) }}
      v={profileFromRow(m)}
      e={{}}
      ai={await aiTouched(c.var.unit.tx, "member", l.id)}
    />,
  );
});

leaderRecord.post("/don-vi/:unit/huynh-truong/:id/ly-lich", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const back = `${list(c)}/${l.id}`;
  const body = await c.req.parseBody();
  const d: Dates = {
    birth: clean(body.birth),
    joined: clean(body.joined),
    vow: clean(body.vow),
  };
  const v = profileFromBody(body);
  const e: Record<string, string> = {};
  const dates = {
    birthDate: parseInputDate(d.birth),
    joinedOn: parseInputDate(d.joined),
    vowOn: parseInputDate(d.vow),
  };
  if (d.birth && !dates.birthDate) e.birth = "Ngày sinh chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  if (d.joined && !dates.joinedOn) e.joined = "Ngày gia nhập chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  if (d.vow && !dates.vowOn) e.vow = "Ngày phát nguyện chưa đúng. Hãy nhập dạng dd/mm/yyyy.";
  const order = profileDateErrors(dates, todayVN());
  for (const [k, key] of [
    ["birthDate", "birth"],
    ["joinedOn", "joined"],
    ["vowOn", "vow"],
  ] as const)
    if (order[k] && !e[key]) e[key] = order[k];
  const prof = await profileCheck(c.var.unit.tx, v, l.id);
  Object.assign(e, prof.e);
  if (Object.keys(e).length > 0)
    return c.html(<ProfilePage c={c} name={l.fullName} back={back} d={d} v={v} e={e} />, 422);
  await c.var.unit.tx
    .update(member)
    .set({
      birthDate: dates.birthDate ?? null,
      joinedOn: dates.joinedOn ?? null,
      vowOn: dates.vowOn ?? null,
      ...prof.columns,
    })
    .where(and(eq(member.id, l.id), eq(member.kind, "huynh_truong")));
  await fillRegisterNo(c.var.unit.tx, c.var.unit.unitId, l.id);
  return c.redirect(back, 303);
});

const TuHocPage = (p: { name: string; back: string; v: Values; e: Record<string, string> }) => (
  <Layout title="Quá trình tu học" loggedIn>
    <PageTitle eyebrow={p.name}>Quá trình tu học</PageTitle>
    <p class="mt-2 text-stone-600">
      Bậc hoặc trại chưa có thì để trống. Số quyết định không bắt buộc.
    </p>
    {Object.keys(p.e).length > 0 && (
      <p role="alert" class={`${notice} mt-4 md:max-w-2xl`}>
        Chưa lưu được. Hãy sửa các ô báo đỏ.
      </p>
    )}
    <form method="post" action={`${p.back}/tu-hoc`} novalidate class="mt-2 md:max-w-3xl">
      <details class="mt-4 rounded-2xl border border-stone-200 px-4" open>
        <summary class="flex min-h-14 cursor-pointer items-center text-xl font-bold">
          Tu học Huynh trưởng
        </summary>
        <LeaderFields v={p.v} e={p.e} />
      </details>
      {BRANCH_CODES.map((b) => (
        <details
          class="mt-4 rounded-2xl border border-stone-200 px-4"
          open={hasBranchData(b, p.v) || hasBranchError(b, p.e)}
        >
          <summary class="flex min-h-14 cursor-pointer items-center text-xl font-bold">
            Tu học ngành {BRANCH_LABEL[b]}{" "}
            <span class="ml-2 font-normal text-stone-600">(lúc còn là Đoàn sinh)</span>
          </summary>
          <BranchFields b={b} v={p.v} e={p.e} />
        </details>
      ))}
      <div class="mt-8 flex flex-col gap-3 md:flex-row">
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Lưu
        </button>
        <a href={p.back} class={`${btnSecondary} w-full md:w-auto`}>
          Hủy
        </a>
      </div>
    </form>
    <script>{raw(DATE_SCRIPT)}</script>
  </Layout>
);
leaderRecord.get("/don-vi/:unit/huynh-truong/:id/tu-hoc", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const m = await rowOf(c, l.id);
  if (!m) return missing(c);
  return c.html(<TuHocPage name={l.fullName} back={`${list(c)}/${l.id}`} v={valuesOf(m)} e={{}} />);
});

leaderRecord.post("/don-vi/:unit/huynh-truong/:id/tu-hoc", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const m = await rowOf(c, l.id);
  if (!m) return missing(c);
  const back = `${list(c)}/${l.id}`;
  const parsed = parseTuHoc(await c.req.parseBody(), true, m.birthDate ?? "1900-01-01");
  if (Object.keys(parsed.e).length > 0)
    return c.html(<TuHocPage name={l.fullName} back={back} v={parsed.v} e={parsed.e} />, 422);
  await c.var.unit.tx
    .update(member)
    .set(parsed.cols)
    .where(and(eq(member.id, l.id), eq(member.kind, "huynh_truong")));
  return c.redirect(back, 303);
});
