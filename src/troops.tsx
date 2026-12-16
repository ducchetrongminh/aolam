import { asc, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { BRANCH_LABEL, GENDER_LABEL } from "./create-unit";
import { asset, type BRANCHES, squad, troop } from "./db/schema";
import { parseId } from "./ids";
import { managersOnly } from "./invite";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  linkBtn,
  lozenge,
  notice,
  PageTitle,
} from "./layout";
import { canEditMember, canManageStructure } from "./member-access";
import { activeCounts, countInSquad, countInTroop, countOtherGender } from "./member-queries";
import { NAME_MAX, nameTaken } from "./name-taken";
import {
  addLabel,
  type Branch,
  type Gender,
  genderChoices,
  kindAfterGender,
  SQUAD_LABEL,
  type SquadKind,
  squadKindsFor,
  squadNoun,
} from "./squads";
import type { UnitEnv } from "./unit";

type Ctx = Context<UnitEnv>;
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");
const collator = new Intl.Collator("vi");
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;

export const troops = new Hono<UnitEnv>();
// Manager-only screens and posts (A3). Group create and rename check `canEditMember` for the
// group's own Đoàn inside the handler.
troops.use("/don-vi/:unit/doan/them", managersOnly);
troops.use("/don-vi/:unit/doan/:id/sua", managersOnly);
troops.use("/don-vi/:unit/doan/:id/xoa", managersOnly);
troops.use("/don-vi/:unit/nhom/:id/xoa", managersOnly);

type Troop = typeof troop.$inferSelect;
type Squad = typeof squad.$inferSelect;

async function findTroop(c: Ctx): Promise<Troop | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  return (await c.var.unit.tx.select().from(troop).where(eq(troop.id, id)))[0];
}
async function findSquad(c: Ctx): Promise<(Squad & { troop: Troop }) | undefined> {
  const id = parseId(c.req.param("id"));
  if (!id) return undefined;
  const s = (await c.var.unit.tx.select().from(squad).where(eq(squad.id, id)))[0];
  if (!s) return undefined;
  const t = (await c.var.unit.tx.select().from(troop).where(eq(troop.id, s.troopId)))[0];
  return t && { ...s, troop: t };
}

const Page = (p: { c: Ctx; title: string; eyebrow?: string; children?: unknown }) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={p.eyebrow ?? p.c.var.unit.unitName}>{p.title}</PageTitle>
    {p.children as never}
  </Layout>
);

const missing = (c: Ctx, what: "Đoàn" | "squad") =>
  c.html(
    <Page c={c} title="Không tìm thấy">
      <p class="mt-3 mb-6 text-stone-700">
        Không có {what === "Đoàn" ? "Đoàn" : "Đội, Chúng, Đàn"} này trong đơn vị.
      </p>
      <a href={`${base(c)}/doan`} class={`${btnSecondary} w-full md:w-auto`}>
        Về danh sách Đoàn
      </a>
    </Page>,
    404,
  );

const forbidden = (c: Ctx, back: string) =>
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

const Err = (p: { children?: unknown }) =>
  p.children ? (
    <p role="alert" class="mt-1 text-base text-red-700">
      {p.children as never}
    </p>
  ) : null;

const Select = (p: {
  id: string;
  label: string;
  value: string;
  options: Record<string, string>;
  blank?: string;
  error?: string;
}) => (
  <Field id={p.id} label={p.label} error={p.error}>
    <select
      id={p.id}
      name={p.id}
      class={`${input} ${p.error ? "border-2 border-red-600" : ""}`}
      aria-invalid={p.error ? "true" : undefined}
    >
      {p.blank !== undefined && (
        <option value="" selected={p.value === ""}>
          {p.blank}
        </option>
      )}
      {Object.entries(p.options).map(([v, l]) => (
        <option value={v} selected={p.value === v}>
          {l}
        </option>
      ))}
    </select>
  </Field>
);

const NameField = (p: { label: string; value: string; error?: string }) => (
  <Field id="name" label={p.label} error={p.error}>
    <input
      id="name"
      name="name"
      value={p.value}
      maxlength={NAME_MAX}
      class={`${input} ${p.error ? "border-2 border-red-600" : ""}`}
      aria-invalid={p.error ? "true" : undefined}
    />
  </Field>
);

const Actions = (p: { children: unknown; back: string; backLabel?: string }) => (
  <div class="mt-6 flex flex-col gap-3 md:flex-row">
    {p.children as never}
    <a href={p.back} class={`${btnSecondary} w-full md:w-auto`}>
      {p.backLabel ?? "Hủy"}
    </a>
  </div>
);

const desc = (t: { branch: string; gender: string }) =>
  `${BRANCH_LABEL[t.branch as Branch]} · ${GENDER_LABEL[t.gender as Gender]}`;

/** Is `name` already used (ignoring case and extra spaces, like the unique index) in `scope`? */
// ---- Đoàn list and create ----

troops.get("/don-vi/:unit/doan", async (c) => {
  const u = c.var.unit;
  const rows = (await u.tx.select().from(troop)).sort((a, b) => collator.compare(a.name, b.name));
  const counts = await activeCounts(u.tx);
  const canAdd = canManageStructure(u.roles);
  return c.html(
    <Layout title="Đoàn" loggedIn wide>
      <PageTitle eyebrow={u.unitName}>Đoàn</PageTitle>
      {rows.length === 0 ? (
        <div class="mt-6">
          <p class="text-lg font-semibold">Đơn vị chưa có Đoàn nào.</p>
          <p class="mt-2 text-base text-stone-500">
            {canAdd ? "Thêm Đoàn đầu tiên của đơn vị." : "Hãy nhờ Thường vụ thêm Đoàn."}
          </p>
        </div>
      ) : (
        <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table class="w-full min-w-[40rem] border-collapse text-left text-base">
            <thead>
              <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                <th class="w-12 px-3 py-3 font-semibold">STT</th>
                <th class="px-3 py-3 font-semibold">Tên Đoàn</th>
                <th class="px-3 py-3 font-semibold">Ngành · Giới tính</th>
                <th class="w-32 px-3 py-3 font-semibold">Sĩ số</th>
                <th class="w-64 px-3 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200">
              {rows.map((t, i) => {
                const canEnter =
                  u.roles.isManager || u.inChargeTroops.some((it) => it.id === t.id);
                return (
                  <tr class="hover:bg-stone-50/70">
                    <td class="px-3 py-3 tabular-nums text-stone-500">{i + 1}</td>
                    <td class="px-3 py-3 font-semibold">
                      <a
                        href={`${base(c)}/doan/${t.id}`}
                        class="text-brand-800 hover:underline"
                      >
                        {t.name}
                      </a>
                    </td>
                    <td class="px-3 py-3 whitespace-nowrap">
                      <span class={lozenge}>{desc(t)}</span>
                    </td>
                    <td class="px-3 py-3 whitespace-nowrap tabular-nums text-stone-700">
                      {counts.get(t.id) ?? 0} Đoàn sinh
                    </td>
                    <td class="px-3 py-3 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-2">
                        {canEnter && (
                          <form method="post" action={`${base(c)}/che-do`}>
                            <input type="hidden" name="scope" value={String(t.id)} />
                            <button
                              type="submit"
                              class="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl border border-brand-600/40 bg-brand-50 px-3 text-sm font-semibold text-brand-800 hover:bg-brand-100"
                            >
                              <span aria-hidden="true">⇄</span>
                              <span>Vào trang Đoàn</span>
                            </button>
                          </form>
                        )}
                        <a
                          href={`${base(c)}/doan/${t.id}`}
                          class="inline-flex min-h-10 items-center rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
                        >
                          Đội / Chúng ›
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {canAdd && (
        <a href={`${base(c)}/doan/them`} class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          Thêm Đoàn
        </a>
      )}
      <a href={`${base(c)}/`} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
});

type NewTroop = { name: string; branch: string; gender: string };
const NewForm = (p: { c: Ctx; v: NewTroop; e: Record<string, string> }) => (
  <Page c={p.c} title="Thêm Đoàn">
    <form method="post" action={`${base(p.c)}/doan/them`} novalidate>
      <NameField label="Tên Đoàn" value={p.v.name} error={p.e.name} />
      <Select
        id="branch"
        label="Ngành"
        value={p.v.branch}
        options={BRANCH_LABEL}
        blank="Chọn ngành"
        error={p.e.branch}
      />
      <Select
        id="gender"
        label="Giới tính"
        value={p.v.gender}
        options={GENDER_LABEL}
        blank="Chọn giới tính"
        error={p.e.gender}
      />
      <Actions back={`${base(p.c)}/doan`}>
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Thêm Đoàn
        </button>
      </Actions>
    </form>
  </Page>
);

troops.get("/don-vi/:unit/doan/them", (c) =>
  c.html(<NewForm c={c} v={{ name: "", branch: "", gender: "" }} e={{}} />),
);

troops.post("/don-vi/:unit/doan/them", async (c) => {
  const tx = c.var.unit.tx;
  const body = await c.req.parseBody();
  const v = {
    name: clean(body.name),
    branch: clean(body.branch),
    gender: clean(body.gender),
  };
  const e: Record<string, string> = {};
  if (!v.name) e.name = "Hãy nhập tên Đoàn.";
  else if (v.name.length > NAME_MAX) e.name = `Tên Đoàn dài tối đa ${NAME_MAX} ký tự.`;
  if (!(v.branch in BRANCH_LABEL)) e.branch = "Hãy chọn ngành.";
  if (!(v.gender in GENDER_LABEL)) e.gender = "Hãy chọn giới tính.";
  if (!e.name && (await nameTaken(tx, troop, v.name))) e.name = "Đã có Đoàn tên này.";
  if (Object.keys(e).length > 0) return c.html(<NewForm c={c} v={v} e={e} />, 422);
  const made = await tx
    .insert(troop)
    .values({
      unitId: c.var.unit.unitId,
      name: v.name,
      branch: v.branch as (typeof BRANCHES)[number],
      gender: v.gender as Gender,
    })
    .onConflictDoNothing()
    .returning({ id: troop.id });
  if (!made[0]) return c.html(<NewForm c={c} v={v} e={{ name: "Đã có Đoàn tên này." }} />, 422);
  return c.redirect(`${base(c)}/doan/${made[0].id}`, 303);
});

// ---- One Đoàn ----

troops.get("/don-vi/:unit/doan/:id", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  const u = c.var.unit;
  const groups = (
    await u.tx.select().from(squad).where(eq(squad.troopId, t.id)).orderBy(asc(squad.name))
  ).sort((a, b) => collator.compare(a.name, b.name));
  const mixed = squadKindsFor(t.branch, t.gender).length > 1; // only then does a row's kind tell anything
  const canGroups = canEditMember(u.roles, t.id);
  const manage = canManageStructure(u.roles);
  return c.html(
    <Layout title={t.name} loggedIn>
      <PageTitle eyebrow={u.unitName}>{t.name}</PageTitle>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <span class={lozenge}>{desc(t)}</span>
        {(u.roles.isManager || u.inChargeTroops.some((it) => it.id === t.id)) && (
          <form method="post" action={`${base(c)}/che-do`}>
            <input type="hidden" name="scope" value={String(t.id)} />
            <button
              type="submit"
              class="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-brand-600/40 bg-brand-50 px-3.5 text-sm font-semibold text-brand-800 hover:bg-brand-100"
            >
              <span aria-hidden="true">⇄</span>
              <span>Vào trang Đoàn {t.name}</span>
            </button>
          </form>
        )}
      </div>
      <h2 class="mt-8 text-xl font-bold">{squadNoun(t.branch, t.gender)}</h2>
      {groups.length === 0 ? (
        <p class="mt-2 text-base text-stone-500">
          Đoàn chưa có {squadNoun(t.branch, t.gender)} nào.
        </p>
      ) : (
        <ul class="mt-2">
          {groups.map((g) => (
            <li class="border-b border-stone-200">
              {canGroups ? (
                <a
                  href={`${base(c)}/nhom/${g.id}`}
                  class="flex min-h-14 items-center gap-3 px-1 py-3 hover:bg-stone-50"
                >
                  <span class="min-w-0 flex-1 text-lg font-semibold">{g.name}</span>
                  {mixed && <span class={lozenge}>{SQUAD_LABEL[g.kind]}</span>}
                  <span aria-hidden="true" class="text-2xl text-stone-500">
                    ›
                  </span>
                </a>
              ) : (
                <div class="flex min-h-14 items-center gap-3 px-1 py-3">
                  <span class="min-w-0 flex-1 text-lg font-semibold">{g.name}</span>
                  {mixed && <span class={lozenge}>{SQUAD_LABEL[g.kind]}</span>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canGroups && (
        <a href={`${base(c)}/doan/${t.id}/nhom`} class={`${btnPrimary} mt-5 w-full md:w-auto`}>
          {addLabel(t.branch, t.gender)}
        </a>
      )}
      {manage && (
        <div class="mt-8 flex flex-col gap-3 border-t border-stone-200 pt-6 md:flex-row">
          <a href={`${base(c)}/doan/${t.id}/sua`} class={`${btnSecondary} w-full md:w-auto`}>
            Sửa Đoàn
          </a>
          <a href={`${base(c)}/doan/${t.id}/xoa`} class={`${linkBtn} md:ml-auto`}>
            Xóa Đoàn
          </a>
        </div>
      )}
      <a href={`${base(c)}/doan`} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
});

// Rename, and change gender after a confirming step that names the effect (AC Q2).
const EditForm = (p: {
  c: Ctx;
  t: Troop;
  v: { name: string; gender: string };
  e: Record<string, string>;
}) => (
  <Page c={p.c} title="Sửa Đoàn" eyebrow={p.t.name}>
    <form method="post" action={`${base(p.c)}/doan/${p.t.id}/sua`} novalidate>
      <NameField label="Tên Đoàn" value={p.v.name} error={p.e.name} />
      <Select
        id="gender"
        label="Giới tính"
        value={p.v.gender}
        options={Object.fromEntries(genderChoices(p.t.gender).map((g) => [g, GENDER_LABEL[g]]))}
        error={p.e.gender}
      />
      <Actions back={`${base(p.c)}/doan/${p.t.id}`}>
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Lưu
        </button>
      </Actions>
    </form>
  </Page>
);

troops.get("/don-vi/:unit/doan/:id/sua", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  return c.html(<EditForm c={c} t={t} v={{ name: t.name, gender: t.gender }} e={{}} />);
});

troops.post("/don-vi/:unit/doan/:id/sua", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  const tx = c.var.unit.tx;
  const body = await c.req.parseBody();
  const v = { name: clean(body.name), gender: clean(body.gender) };
  const e: Record<string, string> = {};
  if (!v.name) e.name = "Hãy nhập tên Đoàn.";
  else if (v.name.length > NAME_MAX) e.name = `Tên Đoàn dài tối đa ${NAME_MAX} ký tự.`;
  else if (await nameTaken(tx, troop, v.name, t.id)) e.name = "Đã có Đoàn tên này.";
  if (!(genderChoices(t.gender) as string[]).includes(v.gender)) e.gender = "Hãy chọn giới tính.";
  if (Object.keys(e).length > 0) return c.html(<EditForm c={c} t={t} v={v} e={e} />, 422);

  const gender = v.gender as Gender;
  if (gender !== t.gender && clean(body["xac-nhan"]) !== "1") {
    const other = await countOtherGender(tx, t.id, gender);
    return c.html(
      <Page c={c} title="Đổi giới tính của Đoàn?" eyebrow={t.name}>
        <p class="mt-4 text-stone-700">
          {t.gender === "chung" ? "Đoàn đang là Chung" : `Đoàn đang là ${GENDER_LABEL[t.gender]}`},
          sẽ đổi sang {GENDER_LABEL[gender]}.
          {t.branch !== "dong" &&
            (gender === "nam"
              ? " Các Chúng của Đoàn sẽ thành Đội."
              : gender === "nu"
                ? " Các Đội của Đoàn sẽ thành Chúng."
                : " Các Đội, Chúng hiện có giữ nguyên.")}
        </p>
        {other > 0 && <p class={`${notice} mt-4`}>{other} Đoàn sinh sẽ khác giới tính với Đoàn.</p>}
        <form method="post" action={`${base(c)}/doan/${t.id}/sua`}>
          <input type="hidden" name="name" value={v.name} />
          <input type="hidden" name="gender" value={v.gender} />
          <input type="hidden" name="xac-nhan" value="1" />
          <Actions back={`${base(c)}/doan/${t.id}/sua`}>
            <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
              Đổi giới tính
            </button>
          </Actions>
        </form>
      </Page>,
    );
  }

  await tx.update(troop).set({ name: v.name, gender }).where(eq(troop.id, t.id));
  if (gender !== t.gender) {
    const groups = await tx.select().from(squad).where(eq(squad.troopId, t.id));
    for (const g of groups) {
      const kind = kindAfterGender(g.kind, gender);
      if (kind !== g.kind) await tx.update(squad).set({ kind }).where(eq(squad.id, g.id));
    }
  }
  return c.redirect(`${base(c)}/doan/${t.id}`, 303);
});

// Deleting a Đoàn deletes its groups, positions and giao tạm (cascade, AC P10). It is refused
// while the Đoàn has any Đoàn sinh, whatever their status (AC Q4; the foreign key is the backstop).
const Blocked = (p: { c: Ctx; title: string; why: string; back: string; eyebrow: string }) => (
  <Page c={p.c} title={p.title} eyebrow={p.eyebrow}>
    <p class="mt-4 text-stone-700">{p.why}</p>
    <a href={p.back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
      Quay lại
    </a>
  </Page>
);
const DeleteTroop = (p: { c: Ctx; t: Troop; assets: number; others: Troop[]; error?: string }) => (
  <Page c={p.c} title="Xóa Đoàn?" eyebrow={p.t.name}>
    <p class="mt-4 text-stone-700">
      Các Đội, Chúng, Đàn, chức vụ Đoàn trưởng, Đoàn phó và việc giao tạm của Đoàn này cũng mất.
      Không hoàn lại được.
    </p>
    <form method="post" action={`${base(p.c)}/doan/${p.t.id}/xoa`}>
      {p.assets > 0 && (
        <Field
          id="chuyen_den"
          label={`Chuyển ${p.assets} khí mãnh sang`}
          hint="Khí mãnh của Đoàn không bị xóa."
          error={p.error}
        >
          <select id="chuyen_den" name="chuyen_den" class={input}>
            <option value="">Cả đơn vị</option>
            {p.others.map((o) => (
              <option value={o.id}>{o.name}</option>
            ))}
          </select>
        </Field>
      )}
      <Actions back={`${base(p.c)}/doan/${p.t.id}`}>
        <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
          Xóa Đoàn
        </button>
      </Actions>
    </form>
  </Page>
);

async function deleteInfo(c: Ctx, t: Troop) {
  const tx = c.var.unit.tx;
  const assets = (await tx.select({ id: asset.id }).from(asset).where(eq(asset.troopId, t.id)))
    .length;
  const others = (await tx.select({ id: troop.id, name: troop.name }).from(troop))
    .filter((o) => o.id !== t.id)
    .sort((a, b) => collator.compare(a.name, b.name));
  return { assets, others: others as Troop[] };
}

const troopBlocked = (c: Ctx, t: Troop, n: number) =>
  c.html(
    <Blocked
      c={c}
      title="Chưa xóa được Đoàn"
      eyebrow={t.name}
      why={`Đoàn còn ${n} Đoàn sinh (kể cả đã nghỉ, đã chuyển đi). Hãy chuyển hoặc xóa hẳn họ trước.`}
      back={`${base(c)}/doan/${t.id}`}
    />,
    409,
  );

troops.get("/don-vi/:unit/doan/:id/xoa", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  const n = await countInTroop(c.var.unit.tx, t.id);
  return n > 0
    ? troopBlocked(c, t, n)
    : c.html(<DeleteTroop c={c} t={t} {...(await deleteInfo(c, t))} />);
});

troops.post("/don-vi/:unit/doan/:id/xoa", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  const n = await countInTroop(c.var.unit.tx, t.id);
  if (n > 0) return troopBlocked(c, t, n);
  const info = await deleteInfo(c, t);
  // Khí mãnh move first (spec 011): to Cả đơn vị (empty) or another Đoàn of this unit.
  const body = await c.req.parseBody();
  const to = clean(body.chuyen_den);
  const target = to === "" ? null : info.others.find((o) => String(o.id) === to)?.id;
  if (target === undefined)
    return c.html(
      <DeleteTroop c={c} t={t} {...info} error="Chọn Cả đơn vị hoặc một Đoàn khác của đơn vị." />,
      400,
    );
  await c.var.unit.tx.update(asset).set({ troopId: target }).where(eq(asset.troopId, t.id));
  await c.var.unit.tx.delete(troop).where(eq(troop.id, t.id));
  return c.redirect(`${base(c)}/doan`, 303);
});

// ---- Đội / Chúng / Đàn ----

const GroupForm = (p: {
  c: Ctx;
  t: Troop;
  action: string;
  title: string;
  submit: string;
  v: { name: string; kind: string };
  kinds?: SquadKind[]; // the choice, when the Đoàn is Chung
  e: Record<string, string>;
  back: string;
  children?: unknown;
}) => (
  <Page c={p.c} title={p.title} eyebrow={p.t.name}>
    <form method="post" action={p.action} novalidate>
      <NameField label="Tên" value={p.v.name} error={p.e.name} />
      {p.kinds && (
        <fieldset class="mt-5">
          <legend class="font-semibold">Loại</legend>
          {p.kinds.map((k) => (
            <label class="flex min-h-12 items-center gap-3">
              <input type="radio" name="kind" value={k} checked={p.v.kind === k} class="size-5" />
              {SQUAD_LABEL[k]}
            </label>
          ))}
          <Err>{p.e.kind}</Err>
        </fieldset>
      )}
      <Actions back={p.back}>
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          {p.submit}
        </button>
      </Actions>
    </form>
    {p.children as never}
  </Page>
);

const NEED_RIGHT = (c: Ctx, t: Troop) =>
  canEditMember(c.var.unit.roles, t.id) ? undefined : forbidden(c, `${base(c)}/doan/${t.id}`);

troops.get("/don-vi/:unit/doan/:id/nhom", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  const no = NEED_RIGHT(c, t);
  if (no) return no;
  const kinds = squadKindsFor(t.branch, t.gender);
  return c.html(
    <GroupForm
      c={c}
      t={t}
      action={`${base(c)}/doan/${t.id}/nhom`}
      title={addLabel(t.branch, t.gender)}
      submit="Thêm"
      v={{ name: "", kind: "" }}
      kinds={kinds.length > 1 ? kinds : undefined}
      e={{}}
      back={`${base(c)}/doan/${t.id}`}
    />,
  );
});

troops.post("/don-vi/:unit/doan/:id/nhom", async (c) => {
  const t = await findTroop(c);
  if (!t) return missing(c, "Đoàn");
  const no = NEED_RIGHT(c, t);
  if (no) return no;
  const tx = c.var.unit.tx;
  const allowed = squadKindsFor(t.branch, t.gender);
  const body = await c.req.parseBody();
  const v = { name: clean(body.name), kind: clean(body.kind) };
  const e: Record<string, string> = {};
  if (!v.name) e.name = "Hãy nhập tên.";
  else if (v.name.length > NAME_MAX) e.name = `Tên dài tối đa ${NAME_MAX} ký tự.`;
  else if (await nameTaken(tx, squad, v.name, undefined, eq(squad.troopId, t.id)))
    e.name = "Đoàn này đã có Đội/Chúng/Đàn tên này.";
  const kind =
    allowed.length === 1
      ? allowed[0]
      : (allowed as string[]).includes(v.kind)
        ? (v.kind as SquadKind)
        : undefined;
  if (!kind) e.kind = "Hãy chọn Đội hoặc Chúng.";
  if (Object.keys(e).length > 0 || !kind)
    return c.html(
      <GroupForm
        c={c}
        t={t}
        action={`${base(c)}/doan/${t.id}/nhom`}
        title={addLabel(t.branch, t.gender)}
        submit="Thêm"
        v={v}
        kinds={allowed.length > 1 ? allowed : undefined}
        e={e}
        back={`${base(c)}/doan/${t.id}`}
      />,
      422,
    );
  const made = await tx
    .insert(squad)
    .values({ unitId: c.var.unit.unitId, troopId: t.id, name: v.name, kind })
    .onConflictDoNothing()
    .returning({ id: squad.id });
  if (!made[0])
    return c.html(
      <GroupForm
        c={c}
        t={t}
        action={`${base(c)}/doan/${t.id}/nhom`}
        title={addLabel(t.branch, t.gender)}
        submit="Thêm"
        v={v}
        kinds={allowed.length > 1 ? allowed : undefined}
        e={{ name: "Đoàn này đã có Đội/Chúng/Đàn tên này." }}
        back={`${base(c)}/doan/${t.id}`}
      />,
      422,
    );
  return c.redirect(`${base(c)}/doan/${t.id}`, 303);
});

const RenameGroup = (p: {
  c: Ctx;
  g: Squad & { troop: Troop };
  name: string;
  error?: string;
  status?: number;
}) => (
  <GroupForm
    c={p.c}
    t={p.g.troop}
    action={`${base(p.c)}/nhom/${p.g.id}`}
    title={`Sửa ${SQUAD_LABEL[p.g.kind]}`}
    submit="Lưu"
    v={{ name: p.name, kind: p.g.kind }}
    e={{ name: p.error ?? "" }}
    back={`${base(p.c)}/doan/${p.g.troopId}`}
  >
    {canManageStructure(p.c.var.unit.roles) && (
      <a href={`${base(p.c)}/nhom/${p.g.id}/xoa`} class={`${linkBtn} mt-6 -ml-3`}>
        Xóa {SQUAD_LABEL[p.g.kind]}
      </a>
    )}
  </GroupForm>
);

troops.get("/don-vi/:unit/nhom/:id", async (c) => {
  const g = await findSquad(c);
  if (!g) return missing(c, "squad");
  const no = NEED_RIGHT(c, g.troop);
  if (no) return no;
  return c.html(<RenameGroup c={c} g={g} name={g.name} />);
});

troops.post("/don-vi/:unit/nhom/:id", async (c) => {
  const g = await findSquad(c);
  if (!g) return missing(c, "squad");
  const no = NEED_RIGHT(c, g.troop);
  if (no) return no;
  const tx = c.var.unit.tx;
  const name = clean((await c.req.parseBody()).name);
  let error = "";
  if (!name) error = "Hãy nhập tên.";
  else if (name.length > NAME_MAX) error = `Tên dài tối đa ${NAME_MAX} ký tự.`;
  else if (await nameTaken(tx, squad, name, g.id, eq(squad.troopId, g.troopId)))
    error = "Đoàn này đã có Đội/Chúng/Đàn tên này.";
  if (error) return c.html(<RenameGroup c={c} g={g} name={name} error={error} />, 422);
  await tx.update(squad).set({ name }).where(eq(squad.id, g.id));
  return c.redirect(`${base(c)}/doan/${g.troopId}`, 303);
});

// Refused while the group has any Đoàn sinh, whatever their status (AC Q4).
const squadBlocked = (c: Ctx, g: Squad & { troop: Troop }, n: number) =>
  c.html(
    <Blocked
      c={c}
      title={`Chưa xóa được ${SQUAD_LABEL[g.kind]}`}
      eyebrow={g.troop.name}
      why={`${SQUAD_LABEL[g.kind]} ${g.name} còn ${n} Đoàn sinh (kể cả đã nghỉ, đã chuyển đi). Hãy xếp họ sang Đội/Chúng/Đàn khác trước.`}
      back={`${base(c)}/nhom/${g.id}`}
    />,
    409,
  );

troops.get("/don-vi/:unit/nhom/:id/xoa", async (c) => {
  const g = await findSquad(c);
  if (!g) return missing(c, "squad");
  const n = await countInSquad(c.var.unit.tx, g.id);
  if (n > 0) return squadBlocked(c, g, n);
  return c.html(
    <Page c={c} title={`Xóa ${SQUAD_LABEL[g.kind]} ${g.name}?`} eyebrow={g.troop.name}>
      <form method="post" action={`${base(c)}/nhom/${g.id}/xoa`}>
        <Actions back={`${base(c)}/nhom/${g.id}`}>
          <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
            Xóa {SQUAD_LABEL[g.kind]}
          </button>
        </Actions>
      </form>
    </Page>,
  );
});

troops.post("/don-vi/:unit/nhom/:id/xoa", async (c) => {
  const g = await findSquad(c);
  if (!g) return missing(c, "squad");
  const n = await countInSquad(c.var.unit.tx, g.id);
  if (n > 0) return squadBlocked(c, g, n);
  await c.var.unit.tx.delete(squad).where(eq(squad.id, g.id));
  return c.redirect(`${base(c)}/doan/${g.troopId}`, 303);
});
