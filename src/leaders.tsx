import { and, eq, inArray, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { POSITION_LABEL, RANK_LABEL } from "./create-unit";
import type { Tx } from "./db/client";
import { account, member, position, THUONG_VU, troop, troopAssignment } from "./db/schema";
import { parseId } from "./ids";
import { managersOnly } from "./invite";
import {
  Avatar,
  banner,
  btnDanger,
  btnOutline,
  btnPrimary,
  btnSecondary,
  Layout,
  linkBtn,
  lozenge,
  notice,
  PageTitle,
} from "./layout";
import { mayEditLeader } from "./leader-actions";
import { LEADER_LEVELS, leaderLevelOnCol } from "./levels";
import { countDoanSinh } from "./member-queries";
import { matchesQuery } from "./member-rules";
import type { UnitEnv } from "./unit";

type Ctx = Context<UnitEnv>;

/** Active managers other than `exceptId`; a change that leaves none is refused (spec 002, P8). */
export async function otherManagers(tx: Tx, exceptId: number): Promise<number> {
  const kinds = sql.join(
    THUONG_VU.map((k) => sql`${k}`),
    sql`, `,
  );
  const r = await tx.execute(sql`
    select count(*)::int as n from member m
    join account a on a.unit_id = m.unit_id and a.member_id = m.id
    where m.kind = 'huynh_truong' and m.status = 'active' and m.id <> ${exceptId}
      and (a.is_admin or exists (select 1 from "position" p where p.member_id = m.id and p.kind in (${kinds})))`);
  return Number(r.rows[0]?.n ?? 0);
}

// Ids start at 1 (ADR 0015), so 0 excludes no one.
export const managerCount = (tx: Tx) => otherManagers(tx, 0);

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
export async function retire(tx: Tx, id: number) {
  await tx.delete(position).where(eq(position.memberId, id));
  await tx.delete(troopAssignment).where(eq(troopAssignment.memberId, id));
  await tx
    .update(account)
    .set({ isAdmin: false })
    .where(and(eq(account.memberId, id), inArray(account.memberId, huynhTruongIds(tx))));
  await tx
    .update(member)
    .set({ status: "inactive" })
    .where(and(eq(member.id, id), eq(member.kind, "huynh_truong")));
}

/** Back as a leader without positions: retiring removed them (AC R2). */
export async function returnToActive(tx: Tx, id: number) {
  await tx
    .update(member)
    .set({ status: "active" })
    .where(and(eq(member.id, id), eq(member.kind, "huynh_truong")));
}

/** Ids of the unit's Huynh trưởng (never a Đoàn sinh). */
const huynhTruongIds = (tx: Tx) =>
  tx.select({ id: member.id }).from(member).where(eq(member.kind, "huynh_truong"));

/** A Huynh trưởng: the member joined with their account (ADR 0011). Reads only `huynh_truong`. */
const leaderFields = {
  id: member.id,
  fullName: member.fullName,
  dharmaName: member.dharmaName,
  status: member.status,
  email: account.email,
  isAdmin: account.isAdmin,
};
export const selectLeaders = (tx: Tx) =>
  tx
    .select(leaderFields)
    .from(member)
    .innerJoin(account, and(eq(account.unitId, member.unitId), eq(account.memberId, member.id)));
export const leaderWhere = (...more: (ReturnType<typeof eq> | undefined)[]) =>
  and(eq(member.kind, "huynh_truong"), ...more);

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
  const id = parseId(c.req.param("id"));
  if (id && mayEditLeader(c.var.unit.roles, id, c.var.unit.leader.id)) return next();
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

export const refuse = (c: Ctx, text: string, back: string, title = "Chưa làm được") =>
  c.html(
    <Page c={c} title={title} back={back}>
      <p class="mt-3 mb-6 text-stone-700">{text}</p>
    </Page>,
    409,
  );

export const LAST_MANAGER =
  "Đơn vị phải còn ít nhất một người quản lý đang sinh hoạt. Hãy gán người quản lý khác trước.";
const LAST_MANAGER_HINT = "Hãy gán chức vụ quản lý cho một Huynh trưởng khác trước.";

export const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
export const list = (c: Ctx) => `${base(c)}/huynh-truong`;

export type Leader = NonNullable<Awaited<ReturnType<typeof find>>>;
export async function find(c: Ctx) {
  const id = parseId(c.req.param("id"));
  return id
    ? (await selectLeaders(c.var.unit.tx).where(leaderWhere(eq(member.id, id))))[0]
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
export const byGivenName = (a: { fullName: string }, b: { fullName: string }) => {
  const key = (n: string) => {
    const w = n.trim().split(/\s+/);
    return [w.at(-1) ?? "", w.slice(0, -1).join(" ")] as const;
  };
  const [ag, af] = key(a.fullName);
  const [bg, bf] = key(b.fullName);
  return collator.compare(ag, bg) || collator.compare(af, bf);
};

/** What `leaderRoles` reads: every Đoàn, position, giao tạm and admin of the unit. */
export type RoleData = {
  troops: Map<number, string>;
  positions: { memberId: number; kind: string; troopId: number | null }[];
  given: { memberId: number; troopId: number }[];
  admins: Set<number>;
};

export async function roleData(tx: Tx): Promise<RoleData> {
  const troops = new Map((await tx.select().from(troop)).map((t) => [t.id, t.name]));
  const positions = await tx.select().from(position);
  const given = await tx.select().from(troopAssignment);
  const admins = new Set(
    (await selectLeaders(tx).where(leaderWhere(eq(account.isAdmin, true)))).map((l) => l.id),
  );
  return { troops, positions, given, admins };
}

/**
 * A leader's roles, worded once for the screens and the export (spec 006): `positions` as
 * "Liên Đoàn trưởng", "Đoàn trưởng Oanh Vũ Nam"; `given` the giao tạm Đoàn; `inCharge` the Đoàn
 * they are Đoàn trưởng or phó of or were given (spec 002 "phụ trách"), without repeats.
 */
export function leaderRoles(d: RoleData, id: number) {
  const name = (t: number | null) => (t ? (d.troops.get(t) ?? "") : "");
  const held = d.positions.filter((p) => p.memberId === id);
  const given = d.given.filter((g) => g.memberId === id).map((g) => name(g.troopId));
  return {
    admin: d.admins.has(id),
    positions: held.map((p) =>
      p.kind in POSITION_LABEL
        ? POSITION_LABEL[p.kind as keyof typeof POSITION_LABEL]
        : `${RANK_LABEL[p.kind as keyof typeof RANK_LABEL]}${p.troopId ? ` ${name(p.troopId)}` : ""}`,
    ),
    given,
    inCharge: [
      ...new Set([...held.filter((p) => p.troopId).map((p) => name(p.troopId)), ...given]),
    ],
  };
}

/** Position labels, Quản trị viên and giao tạm of every leader, keyed by leader id. */
export async function rolesByLeader(tx: Tx) {
  const d = await roleData(tx);
  return (id: number) => {
    const r = leaderRoles(d, id);
    return [
      ...(r.admin ? ["Quản trị viên"] : []),
      ...r.positions,
      ...r.given.map((n) => `Giao tạm ${n}`),
    ];
  };
}

/** The leader named by a `?param=<id>` flash, only if they are in `status` (nothing else is echoed). */
async function flashed(c: Ctx, param: string, status: "active" | "inactive") {
  const id = parseId(c.req.query(param));
  if (!id) return undefined;
  const l = (await selectLeaders(c.var.unit.tx).where(leaderWhere(eq(member.id, id))))[0];
  return l?.status === status ? l : undefined;
}

/** A button that looks like the link inside a banner. */
const bannerAction =
  "ml-1 inline-flex min-h-11 items-center px-1 font-semibold text-brand-700 underline";

const ONE_YEAR = 60 * 60 * 24 * 365;

const selectLeaderDirectory = (tx: Tx) =>
  tx
    .select({
      ...leaderFields,
      familyRegisterNo: member.familyRegisterNo,
      bhdRegisterNo: member.bhdRegisterNo,
      address: member.address,
      leader_lv_kien_on: member.leader_lv_kien_on,
      leader_lv_tri_on: member.leader_lv_tri_on,
      leader_lv_dinh_on: member.leader_lv_dinh_on,
      leader_lv_luc_on: member.leader_lv_luc_on,
    })
    .from(member)
    .innerJoin(account, and(eq(account.unitId, member.unitId), eq(account.memberId, member.id)));

type LeaderDirRow = Awaited<ReturnType<typeof selectLeaderDirectory>>[number];

function highestLeaderLevel(l: LeaderDirRow): string {
  for (let i = LEADER_LEVELS.length - 1; i >= 0; i--) {
    const lv = LEADER_LEVELS[i];
    if (lv && l[leaderLevelOnCol(lv.code)]) return `Bậc ${lv.label}`;
  }
  return "";
}

const DirIcon = (p: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    class="size-6"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d={p.d} />
  </svg>
);

const DIR_ICON = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  table: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
};

leaders.get("/don-vi/:unit/huynh-truong", async (c) => {
  const u = c.var.unit;
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  const picked = c.req.query("dang");
  if (picked === "bang" || picked === "ds") {
    setCookie(c, "ht-dang", picked, {
      path: "/",
      maxAge: ONE_YEAR,
      sameSite: "Lax",
      httpOnly: true,
    });
  }
  const view = (picked ?? getCookie(c, "ht-dang")) === "bang" ? "bang" : "ds";

  const all = await selectLeaderDirectory(u.tx).where(leaderWhere());
  const active = all.filter((l) => l.status === "active");
  const retired = all.length - active.length;
  active.sort(byGivenName);
  const rolesOf = await rolesByLeader(u.tx);
  const rows = q
    ? active.filter((l) => {
        const roles = rolesOf(l.id);
        const lv = highestLeaderLevel(l);
        return matchesQuery(
          q,
          l.fullName,
          l.dharmaName,
          l.familyRegisterNo,
          l.bhdRegisterNo,
          l.address,
          l.email,
          lv,
          ...roles,
        );
      })
    : active;
  const justRetired = u.roles.isManager ? await flashed(c, "da-nghi", "inactive") : undefined;

  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, ...extra })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${list(c)}?${s}` : list(c);
  };
  const toggleBtn = (label: string, key: "ds" | "bang", d: string) => (
    <a
      href={qs({ dang: key })}
      aria-label={label}
      title={label}
      aria-current={view === key ? "true" : undefined}
      class={`inline-flex size-12 items-center justify-center ${
        view === key ? "bg-brand-700 text-white" : "bg-white text-stone-700 hover:bg-stone-50"
      }`}
    >
      <DirIcon d={d} />
    </a>
  );

  const listEl = (
    <ul class="mt-4">
      {rows.map((l) => {
        const roles = rolesOf(l.id);
        const lv = highestLeaderLevel(l);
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
              {(lv || l.familyRegisterNo || l.bhdRegisterNo) && (
                <p class="text-base text-stone-600">
                  {[
                    lv,
                    l.familyRegisterNo && `Số GĐ: ${l.familyRegisterNo}`,
                    l.bhdRegisterNo && `Số BHD: ${l.bhdRegisterNo}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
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
  );

  const tableEl = (
    <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
      <table class="w-full min-w-[52rem] border-collapse text-left text-base">
        <thead>
          <tr class="border-b border-stone-200 bg-stone-50 text-base text-stone-700">
            <th class="px-3 py-3 font-semibold">Họ và tên</th>
            <th class="px-3 py-3 font-semibold">Pháp danh</th>
            <th class="px-3 py-3 font-semibold">Số danh bộ Gia đình</th>
            <th class="px-3 py-3 font-semibold">Số danh bộ BHD</th>
            <th class="px-3 py-3 font-semibold">Bậc học HT</th>
            <th class="px-3 py-3 font-semibold">Chức vụ</th>
            <th class="px-3 py-3 font-semibold">Địa chỉ</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-200">
          {rows.map((l) => {
            const roles = rolesOf(l.id);
            const lv = highestLeaderLevel(l);
            const mine = l.id === u.leader.id;
            const href = u.roles.isManager || mine ? `${list(c)}/${l.id}` : undefined;
            return (
              <tr class={mine ? "bg-brand-50/70" : "hover:bg-stone-50/70"}>
                <th scope="row" class="px-3 py-3 font-semibold text-stone-900">
                  {href ? (
                    <a
                      href={href}
                      class="inline-flex min-h-12 items-center font-semibold text-brand-700 underline"
                    >
                      {l.fullName}
                    </a>
                  ) : (
                    <span>{l.fullName}</span>
                  )}
                  {mine && <span class="ml-2 text-base font-semibold text-stone-600">· Bạn</span>}
                </th>
                <td class="px-3 py-3 text-stone-700">{l.dharmaName || "—"}</td>
                <td class="px-3 py-3 font-mono text-stone-800">{l.familyRegisterNo || "—"}</td>
                <td class="px-3 py-3 font-mono text-stone-800">{l.bhdRegisterNo || "—"}</td>
                <td class="px-3 py-3 whitespace-nowrap text-stone-800">{lv || "—"}</td>
                <td class="px-3 py-3">
                  {roles.length === 0 ? (
                    <span class="text-stone-500">Chưa có chức vụ</span>
                  ) : (
                    <div class="flex flex-wrap gap-1.5">
                      {roles.map((r) => (
                        <span class={lozenge}>{r}</span>
                      ))}
                    </div>
                  )}
                </td>
                <td class="px-3 py-3 text-stone-700 break-words">{l.address || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return c.html(
    <Layout title="Huynh trưởng" loggedIn wide={view === "bang"}>
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>Huynh trưởng</PageTitle>
        {u.roles.isManager && retired > 0 && (
          <a
            href={`${list(c)}/da-nghi`}
            class="inline-flex min-h-12 items-center py-2 font-semibold text-brand-700 underline"
          >
            Đã nghỉ · {retired}
          </a>
        )}
      </div>
      {justRetired && (
        <div role="status" class={banner}>
          Đã cho {justRetired.fullName} nghỉ.
          <form method="post" action={`${list(c)}/${justRetired.id}/dua-lai`} class="inline">
            <button type="submit" class={bannerAction}>
              Đưa lại
            </button>
          </form>
        </div>
      )}
      <div class="mt-4 flex flex-col gap-2 md:flex-row md:items-center">
        <form
          method="get"
          action={list(c)}
          class="flex flex-wrap items-center gap-2 md:min-w-0 md:flex-1"
        >
          <input type="hidden" name="dang" value={view} />
          <input
            type="search"
            name="q"
            value={q}
            aria-label="Tìm Huynh trưởng theo tên, pháp danh, số danh bộ, bậc học, chức vụ"
            placeholder="Tìm tên, pháp danh, số danh bộ, bậc, chức vụ"
            maxlength={100}
            class="min-h-12 w-full basis-full rounded-xl border border-stone-300 bg-white px-4 text-base sm:basis-48 sm:flex-1"
          />
          <button type="submit" class={`${btnSecondary} flex-none whitespace-nowrap`}>
            Tìm
          </button>
          {q && (
            <a href={qs({ q: "" })} class={`${btnSecondary} flex-none whitespace-nowrap`}>
              Xóa tìm
            </a>
          )}
        </form>
        <nav
          aria-label="Cách xem"
          class="hidden flex-none overflow-hidden rounded-xl border border-stone-300 md:inline-flex"
        >
          {toggleBtn("Dạng danh sách", "ds", DIR_ICON.list)}
          {toggleBtn("Dạng bảng", "bang", DIR_ICON.table)}
        </nav>
      </div>
      {rows.length === 0 ? (
        <p class="mt-6 text-lg font-semibold text-stone-700">
          {q
            ? `Không có Huynh trưởng nào khớp “${q}”.`
            : "Chưa có Huynh trưởng nào đang sinh hoạt."}
        </p>
      ) : view === "bang" ? (
        <>
          <div class="hidden md:block">{tableEl}</div>
          <div class="md:hidden">{listEl}</div>
        </>
      ) : (
        listEl
      )}
    </Layout>,
  );
});

leaders.get("/don-vi/:unit/huynh-truong/da-nghi", async (c) => {
  const rows = await selectLeaders(c.var.unit.tx).where(leaderWhere(eq(member.status, "inactive")));
  rows.sort(byGivenName);
  const back = await flashed(c, "da-dua-lai", "active");
  return c.html(
    <Page c={c} title="Đã nghỉ" back={list(c)}>
      {back && (
        <div role="status" class={banner}>
          Đã đưa {back.fullName} lại sinh hoạt, chưa có chức vụ.{" "}
          <a href={`${list(c)}/${back.id}`} class={`${bannerAction} ml-0`}>
            Gán chức vụ
          </a>
        </div>
      )}
      {rows.length === 0 ? (
        <>
          <p class="mt-6 text-stone-600">Chưa có ai nghỉ.</p>
          <p class="mt-1 mb-6 text-stone-600">
            Huynh trưởng nghỉ hoặc rời đơn vị sẽ hiện ở đây, và bạn đưa họ lại sinh hoạt được.
          </p>
        </>
      ) : (
        <ul class="mt-4 mb-3">
          {rows.map((l) => (
            <li class="border-b border-stone-200 px-1 py-4 md:flex md:items-center md:gap-4">
              <a href={`${list(c)}/${l.id}`} class="flex min-w-0 flex-1 items-center gap-4">
                <Avatar name={l.fullName} muted />
                <div class="min-w-0">
                  <p class="text-lg font-semibold">{l.fullName}</p>
                  {l.dharmaName && <p class="text-stone-600">{l.dharmaName}</p>}
                  <p class="break-all text-base text-stone-600">{l.email}</p>
                </div>
                <span aria-hidden="true" class="ml-auto pl-2 text-2xl text-stone-500">
                  ›
                </span>
              </a>
              <form
                method="post"
                action={`${list(c)}/${l.id}/dua-lai`}
                class="mt-3 pl-16 md:mt-0 md:pl-0"
              >
                <button type="submit" class={`${btnOutline} w-full md:w-auto`}>
                  Đưa lại
                </button>
              </form>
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
  await returnToActive(c.var.unit.tx, l.id);
  return c.redirect(`${list(c)}/da-nghi?da-dua-lai=${l.id}`, 303);
});

/** Confirm first: leaving out loses positions, so say which and who can't be set Đã nghỉ. */
leaders.get("/don-vi/:unit/huynh-truong/:id/nghi", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const tx = c.var.unit.tx;
  if (l.status === "active" && (await otherManagers(tx, l.id)) === 0)
    return c.html(
      <Page c={c} title="Chưa cho nghỉ được" back={`${list(c)}/${l.id}`}>
        <p class={`${notice} mt-4 mb-2`}>
          {l.fullName} là người quản lý đang sinh hoạt cuối cùng. {LAST_MANAGER_HINT}
        </p>
      </Page>,
      409,
    );
  const roles = (await rolesByLeader(tx))(l.id);
  return c.html(
    <Page c={c} title={`Cho ${l.fullName} nghỉ?`} back={`${list(c)}/${l.id}`}>
      <p class="mt-3 text-stone-600">
        {roles.length > 0
          ? "Họ sẽ không vào được đơn vị này nữa và mất:"
          : "Họ sẽ không vào được đơn vị này nữa."}
      </p>
      {roles.length > 0 && (
        <p class="mt-3 flex flex-wrap gap-2">
          {roles.map((r) => (
            <span class={lozenge}>{r}</span>
          ))}
        </p>
      )}
      <p class="mt-4 text-stone-600">
        Hồ sơ vẫn còn. Bạn đưa họ lại được{roles.length > 0 ? ", nhưng chức vụ phải gán lại" : ""}.
      </p>
      <form method="post" action={`${list(c)}/${l.id}/nghi`}>
        <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          Cho nghỉ
        </button>
      </form>
    </Page>,
  );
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
  return c.redirect(`${list(c)}?da-nghi=${l.id}`, 303);
});

/** Delete confirmation, or why it cannot be done (last manager, AC P8). */
const Delete = (p: {
  c: Ctx;
  l: { id: number; fullName: string; dharmaName: string | null; email: string; status: string };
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
            <a href={`${list(p.c)}/${p.l.id}/nghi`} class={`${linkBtn} mt-2 -ml-3`}>
              Cho nghỉ thay vì xóa
            </a>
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
  await tx.delete(member).where(and(eq(member.id, l.id), eq(member.kind, "huynh_truong"))); // account, positions and giao tạm go with it (cascade)
  return c.redirect(l.status === "active" ? list(c) : `${list(c)}/da-nghi`, 303);
});

// Leaving is the same as being set Đã nghỉ (AC D1); open to every active leader.
// The last active manager cannot leave (AC P8): say so on the page itself instead of after the
// button, and point to the step that unblocks it (invite someone when alone, else pick a manager).
const Actions = (p: { c: Ctx; children: unknown }) => (
  <div class="mt-6 flex flex-col gap-3 md:flex-row">
    {p.children as never}
    <a href={`${base(p.c)}/`} class={`${btnSecondary} w-full md:w-auto`}>
      Quay lại
    </a>
  </div>
);

async function leaveBlocked(c: Ctx, status: 200 | 409) {
  const u = c.var.unit;
  const active = (
    await u.tx
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.kind, "huynh_truong"), eq(member.status, "active")))
  ).length;
  const alone = active <= 1;
  const noDoanSinh = (await countDoanSinh(u.tx)) === 0;
  return c.html(
    <Layout title="Chưa rời được" loggedIn>
      <PageTitle eyebrow={u.unitName}>Chưa rời được</PageTitle>
      <p class="mt-3 text-lg text-stone-700">
        {alone
          ? "Bạn là Huynh trưởng duy nhất của đơn vị. Hãy mời một Huynh trưởng khác tham gia và làm người quản lý, rồi quay lại."
          : "Bạn là người quản lý đang sinh hoạt cuối cùng. Hãy gán một Huynh trưởng khác làm người quản lý, rồi quay lại."}
      </p>
      <Actions c={c}>
        <a href={alone ? `${base(c)}/moi` : list(c)} class={`${btnPrimary} w-full md:w-auto`}>
          {alone ? "Mời Huynh trưởng" : "Chọn người quản lý"}
        </a>
        {noDoanSinh && (
          <a href={`${base(c)}/xoa`} class={`${btnSecondary} w-full md:w-auto`}>
            Xóa đơn vị
          </a>
        )}
      </Actions>
    </Layout>,
    status,
  );
}

leaders.get("/don-vi/:unit/roi", async (c) => {
  const u = c.var.unit;
  if ((await otherManagers(u.tx, u.leader.id)) === 0) return leaveBlocked(c, 200);
  const [pos, assigned, me] = await Promise.all([
    u.tx.select({ id: position.id }).from(position).where(eq(position.memberId, u.leader.id)),
    u.tx
      .select({ id: troopAssignment.memberId })
      .from(troopAssignment)
      .where(eq(troopAssignment.memberId, u.leader.id)),
    u.tx.select({ a: account.isAdmin }).from(account).where(eq(account.memberId, u.leader.id)),
  ]);
  const holds = pos.length > 0 || assigned.length > 0 || me[0]?.a === true;
  return c.html(
    <Layout title="Rời đơn vị?" loggedIn>
      <PageTitle eyebrow={u.unitName}>Rời đơn vị?</PageTitle>
      <p class="mt-3 text-lg text-stone-600">
        Bạn sẽ không vào được đơn vị này nữa. Người quản lý đưa bạn lại được khi cần.
      </p>
      {holds && (
        <p class="mt-3 text-lg text-stone-600">Chức vụ và Đoàn phụ trách của bạn cũng được gỡ.</p>
      )}
      <Actions c={c}>
        <form method="post" action={`${base(c)}/roi`} class="contents">
          <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
            Rời đơn vị
          </button>
        </form>
      </Actions>
    </Layout>,
  );
});

leaders.post("/don-vi/:unit/roi", async (c) => {
  const u = c.var.unit;
  await u.tx.execute(sql`select id from unit for update`);
  if ((await otherManagers(u.tx, u.leader.id)) === 0) return leaveBlocked(c, 409);
  await retire(u.tx, u.leader.id);
  return c.redirect("/don-vi-cua-toi?thong-bao=da-roi", 303);
});
