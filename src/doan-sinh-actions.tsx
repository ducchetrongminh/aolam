import { and, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import { BRANCH_LABEL } from "./create-unit";
import { member, squad, troop } from "./db/schema";
import { branchWithGender, type DoanSinh } from "./doan-sinh";
import { DATE_SCRIPT, DateField, forbidden, inputCls } from "./doan-sinh-form";
import { managersOnly } from "./invite";
import {
  banner,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  Layout,
  NavRow,
  notice,
  PageTitle,
} from "./layout";
import {
  BRANCH_CODES,
  type BranchCode,
  CAMPS,
  campPassedCol,
  campYearCol,
  isLevel,
  LEVELS,
  type LevelCode,
  levelExamCol,
  levelLabel,
  levelOnCol,
  levelsOf,
} from "./levels";
import { canEditMember, canTransfer } from "./member-access";
import {
  ageOf,
  ageWarning,
  formatDate,
  parseInputDate,
  proposeLevel,
  type TuHoc,
  todayVN,
  tuHocErrors,
} from "./member-rules";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";

// Spec 001 T6 (quá trình tu học), T7 (status, delete for good), T8 (chuyển Đoàn).
type Ctx = Context<UnitEnv>;
type Troop = typeof troop.$inferSelect;
type Squad = typeof squad.$inferSelect;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (s: unknown) => (typeof s === "string" ? s.trim() : "");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const collator = new Intl.Collator("vi");

export const doanSinhActions = new Hono<UnitEnv>();
// Deleting a Đoàn sinh for good is for managers only (A3).
doanSinhActions.use("/don-vi/:unit/doan-sinh/:id/xoa", managersOnly);

async function find(c: Ctx): Promise<{ m: DoanSinh; t: Troop | undefined } | undefined> {
  const id = c.req.param("id") ?? "";
  if (!UUID.test(id)) return undefined;
  const tx = c.var.unit.tx;
  const m = (
    await tx
      .select()
      .from(member)
      .where(and(eq(member.id, id), eq(member.kind, "doan_sinh")))
  )[0];
  if (!m) return undefined;
  const t = m.troopId
    ? (await tx.select().from(troop).where(eq(troop.id, m.troopId)))[0]
    : undefined;
  return { m, t };
}

const notFound = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có Đoàn sinh hoặc Đoàn này trong đơn vị.</p>
      <a href={`${base(c)}/doan-sinh`} class={`${btnSecondary} w-full md:w-auto`}>
        Về danh sách Đoàn sinh
      </a>
    </Layout>,
    404,
  );

const detail = (c: Ctx, m: DoanSinh) => `${base(c)}/doan-sinh/${m.id}`;

// ---- Quá trình tu học (T6) ----

/** The tu học columns of a row, as the page and the rules see them. */
export function tuHocOf(m: DoanSinh): TuHoc {
  const t: TuHoc = { levels: {}, camps: {} };
  for (const l of LEVELS)
    t.levels[l.code] = {
      on: m[levelOnCol(l.code)] ?? undefined,
      exam: m[levelExamCol(l.code)] ?? undefined,
    };
  for (const k of CAMPS)
    t.camps[k.code] = {
      year: m[campYearCol(k.code)] ?? undefined,
      passed: m[campPassedCol(k.code)],
    };
  return t;
}

type Values = Record<string, string>;
const valuesOf = (t: TuHoc): Values => {
  const v: Values = {};
  for (const l of LEVELS) {
    const r = t.levels[l.code];
    v[`${l.code}_on`] = r?.on ? formatDate(r.on) : "";
    v[`${l.code}_exam`] = r?.exam ? formatDate(r.exam) : "";
  }
  for (const k of CAMPS) {
    const r = t.camps[k.code];
    v[`${k.code}_year`] = r?.year ? String(r.year) : "";
    v[`${k.code}_passed`] = r?.passed ? "1" : "";
  }
  return v;
};

/** Reads the posted page: format errors by field, and the parsed tu học. */
function parseTuHoc(body: Record<string, unknown>) {
  const v: Values = {};
  const e: Record<string, string> = {};
  const t: TuHoc = { levels: {}, camps: {} };
  const date = (key: string, label: string) => {
    v[key] = clean(body[key]).slice(0, 20);
    if (!v[key]) return undefined;
    const d = parseInputDate(v[key]);
    if (!d) e[key] = `${label} chưa đúng. Hãy nhập dạng dd/mm/yyyy.`;
    return d;
  };
  for (const l of LEVELS)
    t.levels[l.code] = {
      on: date(`${l.code}_on`, "Ngày lên bậc"),
      exam: date(`${l.code}_exam`, "Ngày trúng cách"),
    };
  for (const k of CAMPS) {
    const key = `${k.code}_year`;
    v[key] = clean(body[key]).slice(0, 10);
    v[`${k.code}_passed`] = clean(body[`${k.code}_passed`]) === "1" ? "1" : "";
    let year: number | undefined;
    if (v[key]) {
      if (/^\d{4}$/.test(v[key])) year = Number(v[key]);
      else e[key] = "Hãy nhập năm có 4 chữ số, ví dụ 2019.";
    }
    t.camps[k.code] = { year, passed: v[`${k.code}_passed`] === "1" };
  }
  return { v, e, t };
}

const branchOrder = (first: BranchCode | undefined) =>
  first ? [first, ...BRANCH_CODES.filter((b) => b !== first)] : [...BRANCH_CODES];

const TuHocPage = (p: {
  c: Ctx;
  m: DoanSinh;
  t: Troop | undefined;
  v: Values;
  e: Record<string, string>;
}) => {
  const filled = (b: BranchCode) =>
    levelsOf(b).some((l) => p.v[`${l.code}_on`] || p.v[`${l.code}_exam`]) ||
    CAMPS.some((k) => k.branch === b && p.v[`${k.code}_year`]);
  const hasError = (b: BranchCode) =>
    Object.keys(p.e).some(
      (key) =>
        levelsOf(b).some((l) => key.startsWith(`${l.code}_`)) ||
        CAMPS.some((k) => k.branch === b && key.startsWith(`${k.code}_`)),
    );
  const order = branchOrder(p.t?.branch);
  const BranchBody = (b: { b: BranchCode }) => (
    <div class="pb-4">
      {levelsOf(b.b).map((l) => (
        <fieldset class="mt-4 border-t border-stone-200 pt-3">
          <legend class="sr-only">Bậc {l.label}</legend>
          <p aria-hidden="true" class="text-lg font-bold">
            {l.label}
          </p>
          <div class="md:grid md:grid-cols-2 md:gap-4">
            <DateField
              id={`${l.code}_on`}
              label="Ngày lên bậc"
              value={p.v[`${l.code}_on`] ?? ""}
              error={p.e[`${l.code}_on`]}
            />
            <DateField
              id={`${l.code}_exam`}
              label="Ngày trúng cách"
              value={p.v[`${l.code}_exam`] ?? ""}
              error={p.e[`${l.code}_exam`]}
            />
          </div>
        </fieldset>
      ))}
      {CAMPS.filter((k) => k.branch === b.b).map((k) => (
        <fieldset class="mt-4 border-t border-stone-200 pt-3">
          <legend class="sr-only">Trại {k.label}</legend>
          <p aria-hidden="true" class="text-lg font-bold">
            Trại {k.label}
          </p>
          <div class="md:grid md:grid-cols-2 md:items-end md:gap-4">
            <Field id={`${k.code}_year`} label="Năm dự trại" error={p.e[`${k.code}_year`]}>
              <input
                id={`${k.code}_year`}
                name={`${k.code}_year`}
                type="text"
                inputmode="numeric"
                maxlength={4}
                placeholder="yyyy"
                autocomplete="off"
                value={p.v[`${k.code}_year`]}
                class={inputCls(p.e[`${k.code}_year`])}
                aria-invalid={p.e[`${k.code}_year`] ? "true" : undefined}
              />
            </Field>
            <label class="mt-3 flex min-h-12 items-center gap-3 md:mt-0">
              <input
                type="checkbox"
                name={`${k.code}_passed`}
                value="1"
                checked={p.v[`${k.code}_passed`] === "1"}
                class="size-5"
              />
              Trúng cách
            </label>
          </div>
        </fieldset>
      ))}
    </div>
  );
  return (
    <Layout title="Quá trình tu học" loggedIn>
      <PageTitle eyebrow={p.m.fullName}>Quá trình tu học</PageTitle>
      <p class="mt-2 text-stone-600">Bậc hoặc trại chưa có thì để trống.</p>
      {Object.keys(p.e).length > 0 && (
        <p role="alert" class={`${notice} mt-4 md:max-w-2xl`}>
          Chưa lưu được. Hãy sửa các ô báo đỏ.
        </p>
      )}
      <form
        method="post"
        action={`${detail(p.c, p.m)}/tu-hoc`}
        novalidate
        class="mt-2 md:max-w-2xl"
      >
        {order.map((b, i) => (
          <details
            class="mt-4 rounded-2xl border border-stone-200 px-4"
            open={i === 0 || filled(b) || hasError(b)}
          >
            <summary class="flex min-h-14 cursor-pointer items-center text-xl font-bold">
              Ngành {BRANCH_LABEL[b]}
            </summary>
            <BranchBody b={b} />
          </details>
        ))}
        <div class="mt-8 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            Lưu
          </button>
          <a href={detail(p.c, p.m)} class={`${btnSecondary} w-full md:w-auto`}>
            Hủy
          </a>
        </div>
      </form>
      <script>{raw(DATE_SCRIPT)}</script>
    </Layout>
  );
};

doanSinhActions.get("/don-vi/:unit/doan-sinh/:id/tu-hoc", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  if (!canEditMember(c.var.unit.roles, f.m.troopId)) return forbidden(c, detail(c, f.m));
  return c.html(<TuHocPage c={c} m={f.m} t={f.t} v={valuesOf(tuHocOf(f.m))} e={{}} />);
});

doanSinhActions.post("/don-vi/:unit/doan-sinh/:id/tu-hoc", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  const { m, t } = f;
  if (!canEditMember(c.var.unit.roles, m.troopId)) return forbidden(c, detail(c, m));
  const parsed = parseTuHoc(await c.req.parseBody());
  const e = { ...tuHocErrors(parsed.t, m.birthDate ?? "1900-01-01", todayVN()), ...parsed.e };
  if (Object.keys(e).length > 0)
    return c.html(<TuHocPage c={c} m={m} t={t} v={parsed.v} e={e} />, 422);

  const set: Record<string, unknown> = {};
  for (const l of LEVELS) {
    const r = parsed.t.levels[l.code];
    set[levelOnCol(l.code)] = r?.on ?? null;
    set[levelExamCol(l.code)] = r?.exam ?? null;
  }
  for (const k of CAMPS) {
    const r = parsed.t.camps[k.code];
    set[campYearCol(k.code)] = r?.year ?? null;
    set[campPassedCol(k.code)] = r?.year !== undefined && r.passed;
  }
  await c.var.unit.tx.update(member).set(set).where(eq(member.id, m.id));

  const current = isLevel(m.currentLevel) ? m.currentLevel : null;
  const proposal = proposeLevel(tuHocOf(m), parsed.t, current);
  if (!proposal) return c.redirect(detail(c, m), 303);
  // Saved; the bậc đang học changes only if the person confirms (AC L4).
  return c.html(
    <Layout title="Bậc đang học" loggedIn>
      <PageTitle eyebrow={m.fullName}>Đổi bậc đang học thành {levelLabel(proposal)}?</PageTitle>
      <p role="status" class={banner}>
        Đã lưu quá trình tu học.
      </p>
      {current && <p class="mt-4 text-stone-700">Bậc đang học hiện là {levelLabel(current)}.</p>}
      <form
        method="post"
        action={`${detail(c, m)}/bac-dang-hoc`}
        class="mt-6 flex flex-col gap-3 md:flex-row"
      >
        <input type="hidden" name="level" value={proposal} />
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Đổi thành {levelLabel(proposal)}
        </button>
        <a href={detail(c, m)} class={`${btnSecondary} w-full md:w-auto`}>
          {current ? `Giữ ${levelLabel(current)}` : "Không đổi"}
        </a>
      </form>
    </Layout>,
  );
});

doanSinhActions.post("/don-vi/:unit/doan-sinh/:id/bac-dang-hoc", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  if (!canEditMember(c.var.unit.roles, f.m.troopId)) return forbidden(c, detail(c, f.m));
  const level = clean((await c.req.parseBody()).level);
  if (isLevel(level))
    await c.var.unit.tx
      .update(member)
      .set({ currentLevel: level as LevelCode })
      .where(eq(member.id, f.m.id));
  return c.redirect(detail(c, f.m), 303);
});

// ---- Status and delete (T7) ----

const STATUS_FROM = {
  nghi: "inactive",
  "chuyen-di": "transferred",
  "sinh-hoat": "active",
} as const;

doanSinhActions.post("/don-vi/:unit/doan-sinh/:id/trang-thai", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  const { m } = f;
  if (!canEditMember(c.var.unit.roles, m.troopId)) return forbidden(c, detail(c, m));
  const asked = clean((await c.req.parseBody())["trang-thai"]);
  const status = STATUS_FROM[asked as keyof typeof STATUS_FROM];
  if (status && status !== m.status)
    await c.var.unit.tx
      .update(member)
      // Leaving gives up a trưởng/phó role, so the group can name another (the Đội stays).
      .set(status === "active" ? { status } : { status, squadRole: null })
      .where(eq(member.id, m.id));
  return c.redirect(detail(c, m), 303);
});

doanSinhActions.get("/don-vi/:unit/doan-sinh/:id/xoa", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  const { m } = f;
  return c.html(
    <Layout title="Xóa hẳn Đoàn sinh?" loggedIn>
      <PageTitle eyebrow={m.fullName}>Xóa hẳn Đoàn sinh?</PageTitle>
      <p class="mt-4 text-stone-700">
        Hồ sơ và quá trình tu học của {m.fullName} sẽ mất, không hoàn lại được. Chỉ xóa khi nhập
        nhầm.
      </p>
      {m.status === "active" && (
        <p class="mt-3 text-stone-700">
          Đoàn sinh nghỉ hoặc chuyển đi thì nên đánh dấu "Đã nghỉ" hoặc "Đã chuyển đi" để giữ hồ sơ.
        </p>
      )}
      <form
        method="post"
        action={`${detail(c, m)}/xoa`}
        class="mt-6 flex flex-col gap-3 md:flex-row"
      >
        <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
          Xóa hẳn
        </button>
        <a href={detail(c, m)} class={`${btnSecondary} w-full md:w-auto`}>
          Hủy
        </a>
      </form>
    </Layout>,
  );
});

doanSinhActions.post("/don-vi/:unit/doan-sinh/:id/xoa", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  // The tu học is columns of the row, so nothing of the person is left (AC S2).
  await c.var.unit.tx
    .delete(member)
    .where(and(eq(member.id, f.m.id), eq(member.kind, "doan_sinh")));
  return c.redirect(
    `${base(c)}/doan-sinh${f.m.status === "active" ? "" : "?trang-thai=da-nghi"}`,
    303,
  );
});

// ---- Chuyển Đoàn (T8) ----

/** Groups of the new Đoàn the member may join: Đội for nam, Chúng for nữ, any Đàn (AC E10). */
const fits = (s: Squad, gender: string | null) =>
  s.kind === "dan" || (s.kind === "doi" ? gender === "nam" : gender === "nu");

const findTroop = async (c: Ctx, id: string) =>
  UUID.test(id) ? (await c.var.unit.tx.select().from(troop).where(eq(troop.id, id)))[0] : undefined;

const TransferForm = (p: { c: Ctx; m: DoanSinh; to: Troop; groups: Squad[]; error?: string }) => {
  const age = p.m.birthDate ? ageOf(p.m.birthDate, todayVN()) : undefined;
  // Gender always fits here (troopFits); only the age band can differ (AC E7).
  const warnings = [age !== undefined ? ageWarning(p.to.branch, age) : undefined].filter(
    (w): w is string => !!w,
  );
  return (
    <Layout title="Chuyển Đoàn" loggedIn>
      <PageTitle eyebrow={p.m.fullName}>Chuyển sang {p.to.name}</PageTitle>
      <p class="mt-2 text-stone-600">{branchWithGender(p.to.branch, p.to.gender)}</p>
      {warnings.map((w) => (
        <p role="status" class={`${notice} mt-4`}>
          {w} Vẫn chuyển được.
        </p>
      ))}
      <form method="post" action={`${detail(p.c, p.m)}/chuyen-doan`} class="md:max-w-xl">
        <input type="hidden" name="doan" value={p.to.id} />
        {p.groups.length > 0 && (
          <Field id="squad" label="Đội / Chúng / Đàn" error={p.error}>
            <select id="squad" name="squad" class={inputCls(p.error)}>
              <option value="">Chưa xếp</option>
              {p.groups.map((s) => (
                <option value={s.id}>
                  {SQUAD_LABEL[s.kind]} {s.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {p.m.squadRole && (
          <p class="mt-4 text-stone-700">
            Vai trò {p.m.squadRole === "leader" ? "trưởng" : "phó"} ở Đội/Chúng/Đàn cũ sẽ được bỏ.
          </p>
        )}
        <div class="mt-8 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            Chuyển Đoàn
          </button>
          <a href={detail(p.c, p.m)} class={`${btnSecondary} w-full md:w-auto`}>
            Hủy
          </a>
        </div>
      </form>
    </Layout>
  );
};

/** Only a Đoàn sinh đang sinh hoạt is moved (the button shows for them only). */
const restingRefused = (c: Ctx, m: DoanSinh) =>
  c.html(
    <Layout title="Chưa chuyển được" loggedIn>
      <PageTitle eyebrow={m.fullName}>Chưa chuyển được</PageTitle>
      <p class="mt-4 text-stone-700">Hãy đưa Đoàn sinh lại sinh hoạt trước khi chuyển Đoàn.</p>
      <a href={detail(c, m)} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
    409,
  );

/** Chuyển Đoàn goes only to a Đoàn of the member's gender or a Chung one (PO, 08/12/2026; AC E14). */
const troopFits = (t: Troop, gender: string | null) => t.gender === "chung" || t.gender === gender;

const groupsFor = async (c: Ctx, to: Troop, gender: string | null) =>
  (await c.var.unit.tx.select().from(squad).where(eq(squad.troopId, to.id)))
    .filter((s) => fits(s, gender))
    .sort((a, b) => collator.compare(a.name, b.name));

doanSinhActions.get("/don-vi/:unit/doan-sinh/:id/chuyen-doan", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  const { m } = f;
  if (!canTransfer(c.var.unit.roles)) return forbidden(c, detail(c, m));
  if (m.status !== "active") return restingRefused(c, m);
  const others = (await c.var.unit.tx.select().from(troop))
    .filter((t) => t.id !== m.troopId && troopFits(t, m.gender))
    .sort((a, b) => collator.compare(a.name, b.name));
  const to = others.find((t) => t.id === c.req.query("doan"));
  if (to)
    return c.html(<TransferForm c={c} m={m} to={to} groups={await groupsFor(c, to, m.gender)} />);
  return c.html(
    <Layout title="Chuyển Đoàn" loggedIn>
      <PageTitle eyebrow={m.fullName}>Chuyển sang Đoàn nào?</PageTitle>
      {others.length === 0 ? (
        <p class="mt-6 text-lg font-semibold">
          Đơn vị chưa có Đoàn {m.gender === "nu" ? "Nữ" : "Nam"} hoặc Đoàn Chung nào khác.
        </p>
      ) : (
        <nav class="mt-4">
          {others.map((t) => (
            <NavRow href={`${detail(c, m)}/chuyen-doan?doan=${t.id}`}>
              <span class="min-w-0 flex-1">
                {t.name}
                <span class="block text-base font-normal text-stone-600">
                  {branchWithGender(t.branch, t.gender)}
                </span>
              </span>
            </NavRow>
          ))}
        </nav>
      )}
      <a href={detail(c, m)} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Hủy
      </a>
    </Layout>,
  );
});

doanSinhActions.post("/don-vi/:unit/doan-sinh/:id/chuyen-doan", async (c) => {
  const f = await find(c);
  if (!f) return notFound(c);
  const { m } = f;
  if (!canTransfer(c.var.unit.roles)) return forbidden(c, detail(c, m));
  if (m.status !== "active") return restingRefused(c, m);
  const body = await c.req.parseBody();
  const to = await findTroop(c, clean(body.doan));
  if (!to || to.id === m.troopId) return notFound(c);
  if (!troopFits(to, m.gender))
    return c.html(
      <Layout title="Chưa chuyển được" loggedIn>
        <PageTitle eyebrow={m.fullName}>Chưa chuyển được</PageTitle>
        <p class="mt-4 text-stone-700">
          Chỉ chuyển được sang Đoàn {m.gender === "nu" ? "Nữ" : "Nam"} hoặc Đoàn Chung.
        </p>
        <a href={`${detail(c, m)}/chuyen-doan`} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
          Chọn Đoàn khác
        </a>
      </Layout>,
      409,
    );
  const groups = await groupsFor(c, to, m.gender);
  const squadId = clean(body.squad);
  const group = squadId ? groups.find((s) => s.id === squadId) : undefined;
  if (squadId && !group)
    return c.html(
      <TransferForm
        c={c}
        m={m}
        to={to}
        groups={groups}
        error="Hãy chọn Đội/Chúng/Đàn của Đoàn này."
      />,
      422,
    );
  // The role never follows to the new Đoàn; the tu học and bậc đang học stay (AC E12, L3).
  await c.var.unit.tx
    .update(member)
    .set({ troopId: to.id, squadId: group?.id ?? null, squadRole: null })
    .where(eq(member.id, m.id));
  return c.redirect(detail(c, m), 303);
});
