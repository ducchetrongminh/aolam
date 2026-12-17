import { and, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { raw } from "hono/html";
import type { Tx } from "./db/client";
import { member, squad, troop } from "./db/schema";
import { branchWithGender } from "./doan-sinh";
import { parseId } from "./ids";
import {
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  NavRow,
  notice,
  PageTitle,
} from "./layout";
import { isLevel, type LevelCode, levelsOf, smallestLevel } from "./levels";
import { canAddMember, canEditMember } from "./member-access";
import {
  fromRow,
  type Squad,
  type Troop,
  type Values,
  validateMemberChange,
} from "./member-change";
import { formatDate, MIN_DATE, NAME_MAX, todayVN } from "./member-rules";
import { PROFILE_EMPTY, ProfileFields, profileFromBody } from "./profile-fields";
import { fillRegisterNo } from "./register-no";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";

// Spec 001 T4 (add) and T5 (edit): one profile form, the Đoàn fixed once chosen.
type Ctx = Context<UnitEnv>;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const collator = new Intl.Collator("vi");

export const doanSinhForm = new Hono<UnitEnv>();
// Adding & editing check `canAddMember` / `canEditMember`: managers for any Đoàn, Đoàn leader for own Đoàn only.

const EMPTY: Values = {
  ...PROFILE_EMPTY,
  name: "",
  dharma: "",
  birth: "",
  gender: "",
  squad: "",
  role: "",
  joined: "",
  vow: "",
  guardian: "",
  phone: "",
  level: "",
};

const fromBody = (b: Record<string, unknown>): Values => ({
  ...profileFromBody(b),
  name: clean(b.name),
  dharma: clean(b.dharma),
  birth: clean(b.birth),
  gender: clean(b.gender),
  squad: clean(b.squad),
  role: clean(b.role),
  joined: clean(b.joined),
  vow: clean(b.vow),
  guardian: clean(b.guardian),
  phone: clean(b.phone),
  level: clean(b.level),
});

export const inputCls = (e?: string) => `${input} ${e ? "border-2 border-red-600" : ""}`;

const Text = (p: {
  id: keyof Values;
  label: string;
  v: Values;
  e: Record<string, string>;
  type?: string;
  hint?: string;
  max?: number;
}) => (
  <Field id={p.id} label={p.label} error={p.e[p.id]} hint={p.hint}>
    <input
      id={p.id}
      name={p.id}
      type={p.type ?? "text"}
      value={p.v[p.id]}
      maxlength={p.max ?? NAME_MAX}
      class={inputCls(p.e[p.id])}
      aria-invalid={p.e[p.id] ? "true" : undefined}
    />
  </Field>
);

// A date is typed as dd/mm/yyyy, or picked from the browser's calendar (a button the script below
// reveals; without JavaScript the person just types). The field always shows dd/mm/yyyy; only the
// calendar popup itself follows the browser's language.
export const DateField = (p: { id: string; label: string; value: string; error?: string }) => (
  <Field id={p.id} label={p.label} error={p.error}>
    <div class="relative mt-1" data-date>
      <input
        id={p.id}
        name={p.id}
        type="text"
        inputmode="numeric"
        placeholder="dd/mm/yyyy"
        autocomplete="off"
        maxlength={10}
        value={p.value}
        class={`${inputCls(p.error)} mt-0 pr-14`}
        aria-invalid={p.error ? "true" : undefined}
      />
      <button
        type="button"
        hidden
        data-pick
        aria-label="Chọn ngày từ lịch"
        class="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-r-xl text-stone-600 hover:text-stone-900"
      >
        <svg
          viewBox="0 0 24 24"
          class="size-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>
      <input
        type="date"
        tabindex={-1}
        data-native
        min={MIN_DATE}
        max={todayVN()}
        class="pointer-events-none absolute right-0 bottom-0 h-12 w-12 opacity-0"
      />
    </div>
  </Field>
);

export const DATE_SCRIPT = `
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
}`;

const Form = (p: {
  c: Ctx;
  t: Troop;
  squads: Squad[];
  v: Values;
  e: Record<string, string>;
  action: string;
  title: string;
  submit: string;
  back: string;
  editing?: boolean;
  confirm?: string; // a warning that needs "Vẫn lưu"
}) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={p.t.name}>{p.title}</PageTitle>
    {p.confirm && (
      <p role="alert" class={`${notice} mt-4`}>
        {p.confirm}
      </p>
    )}
    <form method="post" action={p.action} novalidate class="md:max-w-xl">
      {p.confirm && <input type="hidden" name="xac-nhan" value="1" />}
      <input type="hidden" name="doan" value={p.t.id} />
      <Text id="name" label="Họ và tên" v={p.v} e={p.e} />
      <Text id="dharma" label="Pháp danh" v={p.v} e={p.e} />
      <DateField id="birth" label="Ngày sinh" value={p.v.birth} error={p.e.birth} />
      <fieldset class="mt-5">
        <legend class="font-semibold">Giới tính</legend>
        {(
          [
            ["nam", "Nam"],
            ["nu", "Nữ"],
          ] as const
        ).map(([val, label]) => (
          <label class="flex min-h-12 items-center gap-3">
            <input
              type="radio"
              name="gender"
              value={val}
              checked={p.v.gender === val}
              class="size-5"
            />
            {label}
          </label>
        ))}
        {p.e.gender && (
          <span role="alert" class="block text-base text-red-700">
            {p.e.gender}
          </span>
        )}
      </fieldset>
      {p.squads.length > 0 && (
        <>
          <Field id="squad" label="Đội / Chúng / Đàn" error={p.e.squad}>
            <select id="squad" name="squad" class={inputCls(p.e.squad)}>
              <option value="">Chưa xếp</option>
              {p.squads.map((s) => (
                <option value={s.id} selected={p.v.squad === String(s.id)}>
                  {SQUAD_LABEL[s.kind]} {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id="role"
            label="Vai trò trong Đội/Chúng/Đàn"
            error={p.e.role}
            hint={
              p.editing ? "Đổi Đội/Chúng/Đàn thì vai trò cũ được bỏ; chọn lại nếu cần." : undefined
            }
          >
            <select id="role" name="role" class={inputCls(p.e.role)}>
              <option value="">Không có</option>
              <option value="leader" selected={p.v.role === "leader"}>
                Trưởng
              </option>
              <option value="assistant" selected={p.v.role === "assistant"}>
                Phó
              </option>
            </select>
          </Field>
        </>
      )}
      <DateField id="joined" label="Ngày gia nhập" value={p.v.joined} error={p.e.joined} />
      <DateField id="vow" label="Ngày phát nguyện" value={p.v.vow} error={p.e.vow} />
      <Text id="guardian" label="Họ tên phụ huynh" v={p.v} e={p.e} />
      <Text id="phone" label="Số điện thoại phụ huynh" v={p.v} e={p.e} type="tel" max={20} />
      <h2 class="mt-8 text-xl font-bold">Lý lịch</h2>
      <ProfileFields v={p.v} e={p.e} parents />
      {p.editing && (
        <Field id="level" label="Bậc đang học" error={p.e.level}>
          <select id="level" name="level" class={inputCls(p.e.level)}>
            {[
              p.t.branch,
              ...(["dong", "thieu", "thanh"] as const).filter((b) => b !== p.t.branch),
            ].map((b) => (
              <optgroup
                label={b === "dong" ? "Ngành Đồng" : b === "thieu" ? "Ngành Thiếu" : "Ngành Thanh"}
              >
                {levelsOf(b).map((l) => (
                  <option value={l.code} selected={p.v.level === l.code}>
                    {l.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
      )}
      <div class="mt-8 flex flex-col gap-3 md:flex-row">
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          {p.confirm ? "Vẫn lưu" : p.submit}
        </button>
        <a href={p.back} class={`${btnSecondary} w-full md:w-auto`}>
          Hủy
        </a>
      </div>
    </form>
    <script>{raw(DATE_SCRIPT)}</script>
  </Layout>
);

const findTroop = async (tx: Tx, raw: string | number) => {
  const id = typeof raw === "number" ? raw : parseId(raw);
  return id ? (await tx.select().from(troop).where(eq(troop.id, id)))[0] : undefined;
};
const squadsOf = async (tx: Tx, troopId: number) =>
  (await tx.select().from(squad).where(eq(squad.troopId, troopId))).sort((a, b) =>
    collator.compare(a.name, b.name),
  );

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

export const forbidden = (c: Ctx, back: string) =>
  c.html(
    <Layout title="Không có quyền" loggedIn>
      <PageTitle>Bạn không có quyền làm việc này</PageTitle>
      <p class="mt-3 text-stone-600">
        Việc này dành cho Thường vụ, Quản trị viên và Huynh trưởng phụ trách Đoàn đó. Hãy nhờ một
        trong số họ.
      </p>
      <a href={back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
    403,
  );

// ---- Add (T4) ----

doanSinhForm.get("/don-vi/:unit/doan-sinh/them", async (c) => {
  const u = c.var.unit;
  if (!canAddMember(u.roles)) return forbidden(c, `${base(c)}/doan-sinh`);
  const tx = u.tx;
  const allTroops = (await tx.select().from(troop)).sort((a, b) =>
    collator.compare(a.name, b.name),
  );
  const askedId = parseId(c.req.query("doan"));
  if (askedId && allTroops.some((t) => t.id === askedId) && !canEditMember(u.roles, askedId)) {
    return forbidden(c, `${base(c)}/doan-sinh`);
  }
  const troops = allTroops.filter((t) => canEditMember(u.roles, t.id));
  const chosen =
    troops.find((t) => t.id === askedId) ?? (troops.length === 1 ? troops[0] : undefined);
  if (chosen)
    return c.html(
      <Form
        c={c}
        t={chosen}
        squads={await squadsOf(tx, chosen.id)}
        v={{ ...EMPTY, joined: formatDate(todayVN()) }}
        e={{}}
        action={`${base(c)}/doan-sinh/them`}
        title="Thêm Đoàn sinh"
        submit="Thêm"
        back={`${base(c)}/doan-sinh`}
      />,
    );
  return c.html(
    <Layout title="Thêm Đoàn sinh" loggedIn>
      <PageTitle eyebrow={u.unitName}>Thêm vào Đoàn nào?</PageTitle>
      {troops.length === 0 ? (
        <div class="mt-6">
          <p class="text-lg font-semibold">Đơn vị chưa có Đoàn nào.</p>
          {u.roles.isManager && (
            <a href={`${base(c)}/doan/them`} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
              Thêm Đoàn
            </a>
          )}
        </div>
      ) : (
        <nav class="mt-4">
          {troops.map((t) => (
            <NavRow href={`${base(c)}/doan-sinh/them?doan=${t.id}`}>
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
      <a href={`${base(c)}/doan-sinh`} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
        Hủy
      </a>
    </Layout>,
  );
});

doanSinhForm.post("/don-vi/:unit/doan-sinh/them", async (c) => {
  const u = c.var.unit;
  if (!canAddMember(u.roles)) return forbidden(c, `${base(c)}/doan-sinh`);
  const tx = u.tx;
  const body = await c.req.parseBody();
  const t = await findTroop(tx, clean(body.doan));
  if (!t) return notFound(c);
  if (!canEditMember(u.roles, t.id)) return forbidden(c, `${base(c)}/doan-sinh`);
  const v = fromBody(body);
  const { e, group, dates, columns } = await validateMemberChange(tx, t, v);
  if (Object.keys(e).length > 0)
    return c.html(
      <Form
        c={c}
        t={t}
        squads={await squadsOf(tx, t.id)}
        v={v}
        e={e}
        action={`${base(c)}/doan-sinh/them`}
        title="Thêm Đoàn sinh"
        submit="Thêm"
        back={`${base(c)}/doan-sinh`}
      />,
      422,
    );
  const made = await tx
    .insert(member)
    .values({
      unitId: c.var.unit.unitId,
      kind: "doan_sinh",
      fullName: v.name,
      dharmaName: v.dharma || null,
      birthDate: dates.birth,
      gender: v.gender as "nam" | "nu",
      troopId: t.id,
      squadId: group?.id ?? null,
      squadRole: group && v.role ? (v.role as "leader" | "assistant") : null,
      joinedOn: dates.joined ?? null,
      vowOn: dates.vow ?? null,
      guardianName: v.guardian || null,
      guardianPhone: v.phone || null,
      currentLevel: smallestLevel(t.branch),
      ...columns,
    })
    .returning({ id: member.id });
  if (made[0]) await fillRegisterNo(tx, c.var.unit.unitId, made[0].id);
  return c.redirect(`${base(c)}/doan-sinh/${made[0]?.id}`, 303);
});

// ---- Edit (T5) ----

async function loadForEdit(c: Ctx) {
  const id = parseId(c.req.param("id"));
  const tx = c.var.unit.tx;
  const m = id
    ? (
        await tx
          .select()
          .from(member)
          .where(and(eq(member.id, id), eq(member.kind, "doan_sinh")))
      )[0]
    : undefined;
  const t = m?.troopId ? await findTroop(tx, m.troopId) : undefined;
  return m && t ? { m, t } : undefined;
}

doanSinhForm.get("/don-vi/:unit/doan-sinh/:id/sua", async (c) => {
  const f = await loadForEdit(c);
  if (!f) return notFound(c);
  const back = `${base(c)}/doan-sinh/${f.m.id}`;
  if (!canEditMember(c.var.unit.roles, f.t.id)) return forbidden(c, back);
  return c.html(
    <Form
      c={c}
      t={f.t}
      squads={await squadsOf(c.var.unit.tx, f.t.id)}
      v={fromRow(f.m)}
      e={{}}
      action={`${back}/sua`}
      title="Sửa hồ sơ"
      submit="Lưu"
      back={back}
      editing
    />,
  );
});

doanSinhForm.post("/don-vi/:unit/doan-sinh/:id/sua", async (c) => {
  const f = await loadForEdit(c);
  if (!f) return notFound(c);
  const { m, t } = f;
  const back = `${base(c)}/doan-sinh/${m.id}`;
  if (!canEditMember(c.var.unit.roles, t.id)) return forbidden(c, back);
  const tx = c.var.unit.tx;
  const body = await c.req.parseBody();
  const v = fromBody(body);
  // The Đoàn is fixed: moving to another Đoàn is "Chuyển Đoàn".
  const groupChanged = v.squad !== (m.squadId ? String(m.squadId) : "");
  const genderChanged = v.gender !== m.gender;
  const wasInSquad = !!m.squadId && !groupChanged;
  const level = isLevel(v.level) ? v.level : (m.currentLevel as LevelCode | null);
  // The old role does not follow to a new group; a role picked afresh together with it does.
  if (groupChanged && v.role === (m.squadRole ?? "")) v.role = "";
  const { e, group, dates, columns } = await validateMemberChange(tx, t, v, m.id);
  const squads = await squadsOf(tx, t.id);
  const page = (extra: { confirm?: string } = {}, status: 200 | 422 = 422) =>
    c.html(
      <Form
        c={c}
        t={t}
        squads={squads}
        v={v}
        e={e}
        action={`${back}/sua`}
        title="Sửa hồ sơ"
        submit="Lưu"
        back={back}
        editing
        {...extra}
      />,
      status,
    );

  // Changing gender while in an Đội or Chúng: the squad no longer fits (AC E11). Check against
  // the stored group first, so the gender change is not reported as a group error.
  const old = m.squadId ? squads.find((s) => s.id === m.squadId) : undefined;
  const dropsGroup = genderChanged && wasInSquad && old !== undefined && old.kind !== "dan";
  if (dropsGroup) {
    delete e.squad;
    delete e.role;
  }
  if (Object.keys(e).length > 0) return page();
  if (dropsGroup && clean(body["xac-nhan"]) !== "1")
    return page(
      {
        confirm: `Đổi giới tính thì ${m.fullName} sẽ về mục "Chưa xếp" và mất vai trò trong ${SQUAD_LABEL[old.kind]} ${old.name}.`,
      },
      200,
    );
  const toSquad = dropsGroup ? null : group;
  await tx
    .update(member)
    .set({
      fullName: v.name,
      dharmaName: v.dharma || null,
      birthDate: dates.birth,
      gender: v.gender as "nam" | "nu",
      squadId: toSquad?.id ?? null,
      squadRole: toSquad && v.role ? (v.role as "leader" | "assistant") : null,
      joinedOn: dates.joined ?? null,
      vowOn: dates.vow ?? null,
      guardianName: v.guardian || null,
      guardianPhone: v.phone || null,
      currentLevel: level,
      ...columns,
    })
    .where(eq(member.id, m.id));
  await fillRegisterNo(tx, c.var.unit.unitId, m.id);
  return c.redirect(back, 303);
});
