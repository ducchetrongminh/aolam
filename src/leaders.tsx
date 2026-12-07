import { eq, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { POSITION_LABEL, RANK_LABEL } from "./create-unit";
import type { Tx } from "./db/client";
import { leader, position, THUONG_VU, troop, troopAssignment } from "./db/schema";
import { managersOnly } from "./invite";
import {
  Avatar,
  btnDanger,
  btnPrimary,
  btnSecondary,
  card,
  Layout,
  linkBtn,
  lozenge,
  notice,
  PageTitle,
} from "./layout";
import type { UnitEnv } from "./unit";

type Ctx = Context<UnitEnv>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Active managers other than `exceptId`; a change that leaves none is refused (spec 002, P8). */
export async function otherManagers(tx: Tx, exceptId: string): Promise<number> {
  const kinds = sql.join(
    THUONG_VU.map((k) => sql`${k}`),
    sql`, `,
  );
  const r = await tx.execute(sql`
    select count(*)::int as n from leader l
    where l.status = 'active' and l.id <> ${exceptId}
      and (l.is_admin or exists (select 1 from "position" p where p.leader_id = l.id and p.kind in (${kinds})))`);
  return Number(r.rows[0]?.n ?? 0);
}

const NIL = "00000000-0000-0000-0000-000000000000";
export const managerCount = (tx: Tx) => otherManagers(tx, NIL);

class NoManager extends Error {}
/**
 * Runs `change` in a savepoint and undoes it when no active manager would be left (AC P8).
 * The caller holds the unit lock. Returns false when refused.
 */
export async function keepsManager(tx: Tx, change: (t: Tx) => Promise<void>): Promise<boolean> {
  try {
    await tx.transaction(async (t) => {
      await change(t as unknown as Tx);
      if ((await managerCount(t as unknown as Tx)) === 0) throw new NoManager();
    });
    return true;
  } catch (e) {
    if (e instanceof NoManager) return false;
    throw e;
  }
}

/** Đã nghỉ: access ends, positions, giao tạm and admin go, the profile stays (AC R4). */
export async function retire(tx: Tx, id: string) {
  await tx.delete(position).where(eq(position.leaderId, id));
  await tx.delete(troopAssignment).where(eq(troopAssignment.leaderId, id));
  await tx.update(leader).set({ status: "inactive", isAdmin: false }).where(eq(leader.id, id));
}

export const leaders = new Hono<UnitEnv>();
for (const path of [
  "huynh-truong/da-nghi",
  "huynh-truong/:id/nghi",
  "huynh-truong/:id/dua-lai",
  "huynh-truong/:id/xoa",
])
  leaders.use(`/don-vi/:unit/${path}`, managersOnly);

/** The leader's own page is open to them; everyone else's is for managers (spec 002, R3). */
export const managerOrSelf = createMiddleware<UnitEnv>(async (c, next) => {
  if (c.var.unit.roles.isManager || c.req.param("id") === c.var.unit.leader.id) return next();
  return managersOnly(c, next);
});

export const Page = (p: {
  c: Ctx;
  title: string;
  back: string;
  noBack?: boolean;
  children?: unknown;
}) => (
  <Layout title={p.title} loggedIn>
    <PageTitle eyebrow={p.c.var.unit.unitName}>{p.title}</PageTitle>
    {p.children as never}
    {!p.noBack && (
      <a href={p.back} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    )}
  </Layout>
);

export const refuse = (c: Ctx, text: string, back: string) =>
  c.html(
    <Page c={c} title="Chưa làm được" back={back}>
      <p class="mt-3 mb-6 text-stone-700">{text}</p>
    </Page>,
    409,
  );

export const LAST_MANAGER =
  "Đơn vị phải còn ít nhất một người quản lý đang sinh hoạt. Hãy gán người quản lý khác trước.";

export const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
export const list = (c: Ctx) => `${base(c)}/huynh-truong`;

export async function find(c: Ctx) {
  const id = c.req.param("id") ?? "";
  return UUID.test(id)
    ? (await c.var.unit.tx.select().from(leader).where(eq(leader.id, id)))[0]
    : undefined;
}
export const missing = (c: Ctx) =>
  c.html(
    <Page c={c} title="Không tìm thấy" back={list(c)}>
      <p class="mt-3 mb-6 text-stone-700">Không có Huynh trưởng này trong đơn vị.</p>
    </Page>,
    404,
  );

const collator = new Intl.Collator("vi");
/** Given name (last word) first, then the rest, like spec 001. */
const byGivenName = (a: { fullName: string }, b: { fullName: string }) => {
  const key = (n: string) => {
    const w = n.trim().split(/\s+/);
    return [w.at(-1) ?? "", w.slice(0, -1).join(" ")] as const;
  };
  const [ag, af] = key(a.fullName);
  const [bg, bf] = key(b.fullName);
  return collator.compare(ag, bg) || collator.compare(af, bf);
};

leaders.get("/don-vi/:unit/huynh-truong", async (c) => {
  const u = c.var.unit;
  const rows = (await u.tx.select().from(leader)).filter((l) => l.status === "active");
  rows.sort(byGivenName);
  const troops = new Map((await u.tx.select().from(troop)).map((t) => [t.id, t.name]));
  const positions = await u.tx.select().from(position);
  const given = await u.tx.select().from(troopAssignment);
  const rolesOf = (id: string) => [
    ...positions
      .filter((p) => p.leaderId === id)
      .map((p) =>
        p.kind in POSITION_LABEL
          ? POSITION_LABEL[p.kind as keyof typeof POSITION_LABEL]
          : `${RANK_LABEL[p.kind as keyof typeof RANK_LABEL]}${p.troopId ? ` ${troops.get(p.troopId) ?? ""}` : ""}`,
      ),
    ...given.filter((g) => g.leaderId === id).map((g) => `Giao tạm ${troops.get(g.troopId) ?? ""}`),
  ];
  return c.html(
    <Layout title="Huynh trưởng" loggedIn>
      <div class="flex items-baseline justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>Huynh trưởng</PageTitle>
        {u.roles.isManager && (
          <a href={`${list(c)}/da-nghi`} class="py-2 font-semibold text-brand-700 underline">
            Đã nghỉ
          </a>
        )}
      </div>
      <ul class="mt-4">
        {rows.map((l) => {
          const roles = [...(l.isAdmin ? ["Quản trị viên"] : []), ...rolesOf(l.id)];
          const mine = l.id === u.leader.id;
          // A manager opens anyone; others open only themselves (to edit their name).
          const href = u.roles.isManager || mine ? `${list(c)}/${l.id}` : undefined;
          const body = (
            <>
              <Avatar name={l.fullName} muted={roles.length === 0} />
              <div class="min-w-0">
                <p class="text-lg font-semibold">
                  {l.fullName}
                  {mine && <span class="ml-2 text-base font-semibold text-stone-600">· Bạn</span>}
                </p>
                {l.dharmaName && <p class="text-stone-600">{l.dharmaName}</p>}
                {roles.length === 0 ? (
                  <p class="text-stone-500">Chưa có chức vụ</p>
                ) : (
                  <p class="mt-1 flex flex-wrap gap-2">
                    {roles.map((r) => (
                      <span class={lozenge}>{r}</span>
                    ))}
                  </p>
                )}
              </div>
              {href && (
                <span aria-hidden="true" class="ml-auto pl-2 text-2xl text-stone-500">
                  ›
                </span>
              )}
            </>
          );
          const row = "flex items-center gap-4 border-b border-stone-200 px-1 py-4";
          return (
            <li class={mine ? "bg-brand-50" : ""}>
              {href ? (
                <a href={href} class={`${row} hover:bg-stone-50`}>
                  {body}
                </a>
              ) : (
                <div class={row}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Layout>,
  );
});

leaders.get("/don-vi/:unit/huynh-truong/da-nghi", async (c) => {
  const rows = (await c.var.unit.tx.select().from(leader)).filter((l) => l.status === "inactive");
  rows.sort(byGivenName);
  return c.html(
    <Page c={c} title="Đã nghỉ" back={list(c)}>
      {rows.length === 0 ? (
        <p class="mt-6 mb-6 text-stone-600">Chưa có ai nghỉ.</p>
      ) : (
        <ul class="mt-6 mb-3 grid gap-3">
          {rows.map((l) => (
            <li class={`${card} md:flex md:items-center md:justify-between md:gap-6`}>
              <div class="min-w-0">
                <p class="text-lg font-semibold">{l.fullName}</p>
                {l.dharmaName && <p class="text-stone-600">{l.dharmaName}</p>}
                <p class="break-all text-stone-600">{l.email}</p>
              </div>
              <div class="mt-4 flex flex-col gap-3 md:mt-0 md:flex-row">
                <form method="post" action={`${list(c)}/${l.id}/dua-lai`}>
                  <button type="submit" class={`${btnPrimary} w-full`}>
                    Đưa lại
                  </button>
                </form>
                <a href={`${list(c)}/${l.id}/xoa`} class={btnSecondary}>
                  Xóa
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>,
  );
});

leaders.post("/don-vi/:unit/huynh-truong/:id/dua-lai", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  // Back as a leader without positions: retiring removed them (AC R2).
  await c.var.unit.tx.update(leader).set({ status: "active" }).where(eq(leader.id, l.id));
  return c.redirect(`${list(c)}/da-nghi`, 303);
});

leaders.post("/don-vi/:unit/huynh-truong/:id/nghi", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const tx = c.var.unit.tx;
  await tx.execute(sql`select id from unit for update`); // two managers cannot both pass the guard
  if (l.status === "active") {
    if ((await otherManagers(tx, l.id)) === 0) return refuse(c, LAST_MANAGER, list(c));
    await retire(tx, l.id);
  }
  return c.redirect(list(c), 303);
});

/** Delete confirmation, or why it cannot be done (last manager, AC P8). */
const Delete = (p: {
  c: Ctx;
  l: { id: string; fullName: string; dharmaName: string | null; email: string; status: string };
  blocked?: boolean;
  status?: number;
}) => {
  const back = p.l.status === "active" ? `${list(p.c)}/${p.l.id}` : `${list(p.c)}/da-nghi`;
  const self = p.l.id === p.c.var.unit.leader.id;
  return (
    <Page c={p.c} title={p.blocked ? "Chưa xóa được" : "Xóa hẳn Huynh trưởng?"} back={back} noBack>
      <div class="mt-6 flex items-center gap-4 rounded-2xl border border-stone-200 p-4">
        <Avatar name={p.l.fullName} />
        <div class="min-w-0">
          <p class="text-lg font-semibold">{p.l.fullName}</p>
          {p.l.dharmaName && <p class="text-stone-600">{p.l.dharmaName}</p>}
          <p class="break-all text-stone-600">{p.l.email}</p>
        </div>
      </div>
      {p.blocked ? (
        <>
          <div class={`${notice} mt-5`}>
            {p.l.fullName} là người quản lý duy nhất đang sinh hoạt. Hãy gán chức vụ quản lý cho một
            Huynh trưởng khác trước.
          </div>
          <a href={back} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
            Quay lại
          </a>
        </>
      ) : (
        <>
          <p class="mt-5 text-stone-700">
            {p.l.status === "active"
              ? "Hồ sơ và chức vụ của họ sẽ mất, không hoàn lại được. Chỉ xóa khi nhập nhầm."
              : "Hồ sơ của họ sẽ mất, không hoàn lại được. Người đã nghỉ nên giữ hồ sơ; chỉ xóa khi nhập nhầm."}
          </p>
          {self && (
            <div class={`${notice} mt-5`}>
              Đây là tài khoản của bạn. Xóa xong, bạn không vào được đơn vị này nữa.
            </div>
          )}
          <form
            method="post"
            action={`${list(p.c)}/${p.l.id}/xoa`}
            class="mt-6 flex flex-col gap-3 md:flex-row"
          >
            <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
              Xóa hẳn
            </button>
            <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
              Hủy
            </a>
          </form>
          {p.l.status === "active" && !self && (
            <form method="post" action={`${list(p.c)}/${p.l.id}/nghi`} class="mt-2">
              <button type="submit" class={`${linkBtn} -ml-3`}>
                Cho nghỉ thay vì xóa
              </button>
            </form>
          )}
        </>
      )}
    </Page>
  );
};

leaders.get("/don-vi/:unit/huynh-truong/:id/xoa", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const blocked = l.status === "active" && (await otherManagers(c.var.unit.tx, l.id)) === 0;
  return c.html(<Delete c={c} l={l} blocked={blocked} />, blocked ? 409 : 200);
});

leaders.post("/don-vi/:unit/huynh-truong/:id/xoa", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const tx = c.var.unit.tx;
  await tx.execute(sql`select id from unit for update`);
  if (l.status === "active" && (await otherManagers(tx, l.id)) === 0)
    return c.html(<Delete c={c} l={l} blocked />, 409);
  await tx.delete(leader).where(eq(leader.id, l.id)); // positions go with it (cascade)
  return c.redirect(l.status === "active" ? list(c) : `${list(c)}/da-nghi`, 303);
});

// Leaving is the same as being set Đã nghỉ (AC D1); open to every active leader.
leaders.get("/don-vi/:unit/roi", (c) =>
  c.html(
    <Page c={c} title="Rời đơn vị?" back={`${base(c)}/`}>
      <p class="mt-3 text-stone-600">
        Bạn sẽ không vào được đơn vị này nữa. Người quản lý đưa bạn lại được khi cần.
      </p>
      <form method="post" action={`${base(c)}/roi`}>
        <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          Rời đơn vị
        </button>
      </form>
    </Page>,
  ),
);

leaders.post("/don-vi/:unit/roi", async (c) => {
  const u = c.var.unit;
  await u.tx.execute(sql`select id from unit for update`);
  if ((await otherManagers(u.tx, u.leader.id)) === 0) return refuse(c, LAST_MANAGER, `${base(c)}/`);
  await retire(u.tx, u.leader.id);
  return c.redirect("/don-vi-cua-toi", 303);
});
