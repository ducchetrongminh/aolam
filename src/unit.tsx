import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./auth";
import { requireLogin } from "./auth";
import { type Tx, withDb, withUnit } from "./db/client";
import { leader, position, THUONG_VU, troopAssignment } from "./db/schema";
import { invite } from "./invite";
import { btnPrimary, btnSecondary, card, Layout, linkBtn, notice, PageTitle } from "./layout";
import { leaders, managerCount } from "./leaders";
import { positions } from "./positions";
import { pendingCount, requests } from "./requests";
import { unitInfo } from "./unit-info";

export type Roles = { isManager: boolean; canGrantKeyRoles: boolean; troopsInCharge: string[] };

/**
 * The only role checks (plan 002); later specs reuse them, never recompute them.
 * `is_manager`: Thường vụ position or admin. `can_grant_key_roles`: Gia trưởng, Liên Đoàn
 * trưởng, Thư ký or admin. `troops_in_charge`: the Đoàn (ids) the person is Đoàn trưởng or Đoàn
 * phó of, or has been given giao tạm (spec 001 "phụ trách").
 */
export function rolesOf(
  isAdmin: boolean,
  kinds: string[],
  troopIds: (string | null)[] = [],
): Roles {
  const some = (ks: readonly string[]) => kinds.some((k) => ks.includes(k));
  return {
    isManager: isAdmin || some(THUONG_VU),
    canGrantKeyRoles: isAdmin || some(["unit_head", "head_leader", "secretary"]),
    troopsInCharge: [...new Set(troopIds.filter((t): t is string => !!t))],
  };
}

export type UnitContext = {
  tx: Tx;
  unitId: string;
  unitName: string;
  leader: { id: string; fullName: string };
  roles: Roles;
};
export type UnitEnv = {
  Bindings: AppEnv["Bindings"];
  Variables: AppEnv["Variables"] & { unit: UnitContext };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Rollback extends Error {}

// One answer for every reason the user cannot enter (no such unit, never a member, Đã nghỉ,
// deleted), so nothing tells them which (AC I2, L5).
export const NO_ACCESS = "/don-vi-cua-toi?thong-bao=khong-vao-duoc";

/**
 * Guards every `/don-vi/<unit>/…` route, pages and form posts alike (plan 002). The unit comes
 * from the URL only; the request runs in one transaction with `app.unit_id` set, so
 * row-level security hides other units. The session's email must be an active leader there.
 * Roles are read from the database on every request, never cached.
 */
export const unitGuard = createMiddleware<UnitEnv>(async (c, next) => {
  const unitId = c.req.param("unit") ?? "";
  if (!UUID.test(unitId)) return c.redirect(NO_ACCESS);
  const email = c.var.email;
  if (!email) return c.redirect(NO_ACCESS);
  let denied = false;
  try {
    await withDb(c.var.env.DATABASE_URL, (db) =>
      withUnit(db, unitId.toLowerCase(), async (tx) => {
        const me = (
          await tx
            .select({ id: leader.id, fullName: leader.fullName, isAdmin: leader.isAdmin })
            .from(leader)
            .where(sql`${leader.email} = ${email} and ${leader.status} = 'active'`)
        )[0];
        const unit = (await tx.execute(sql`select name from unit`)).rows[0];
        if (!me || !unit) {
          denied = true;
          throw new Rollback();
        }
        const held = await tx
          .select({ kind: position.kind, troopId: position.troopId })
          .from(position)
          .where(eq(position.leaderId, me.id));
        const given = await tx
          .select({ troopId: troopAssignment.troopId })
          .from(troopAssignment)
          .where(eq(troopAssignment.leaderId, me.id));
        c.set("unit", {
          tx,
          unitId: unitId.toLowerCase(),
          unitName: String(unit.name),
          leader: { id: me.id, fullName: me.fullName },
          roles: rolesOf(
            me.isAdmin,
            held.map((h) => h.kind),
            [...held.map((h) => h.troopId), ...given.map((g) => g.troopId)],
          ),
        });
        await next();
        if (c.error) throw new Rollback(); // handler failed: undo its writes
      }),
    );
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  if (denied) return c.redirect(NO_ACCESS);
});

type MyUnit = {
  kind: "member" | "pending";
  unit_id: string;
  unit_name: string;
  request_id: string | null;
};
async function myUnits(c: { var: AppEnv["Variables"] }): Promise<MyUnit[]> {
  const th = c.var.tokenHash;
  if (!th) return [];
  return withDb(
    c.var.env.DATABASE_URL,
    async (db) =>
      (await db.execute(sql`select kind, unit_id, unit_name, request_id from my_units(${th})`))
        .rows as MyUnit[],
  );
}

export const units = new Hono<UnitEnv>();

// Landing after login (AC L2): the most recent unit on this device where the person is still
// active → the only unit → "Đơn vị của tôi".
units.get("/", requireLogin, async (c) => {
  const mine = (await myUnits(c)).filter((m) => m.kind === "member");
  const recent = (getCookie(c, "recent_units") ?? "").split(",");
  const unit =
    recent.map((id) => mine.find((m) => m.unit_id === id)).find(Boolean) ??
    (mine.length === 1 ? mine[0] : undefined);
  return c.redirect(unit ? `/don-vi/${unit.unit_id}/` : "/don-vi-cua-toi");
});

units.get("/don-vi-cua-toi", requireLogin, async (c) => {
  const all = await myUnits(c);
  const mine = all.filter((m) => m.kind === "member");
  const pending = all.filter((m) => m.kind === "pending");
  return c.html(
    <Layout title="Đơn vị của tôi" loggedIn>
      <PageTitle>Đơn vị của tôi</PageTitle>
      <p class="mt-2 text-base text-stone-500">Đã đăng nhập: {c.var.email}</p>
      {c.req.query("thong-bao") === "khong-vao-duoc" && (
        <p role="alert" class={`${notice} mt-6`}>
          Bạn không vào được đơn vị đó. Hãy chọn một đơn vị trong danh sách, hoặc mở link do Huynh
          trưởng của đơn vị gửi.
        </p>
      )}
      {mine.length > 0 ? (
        <ul class="mt-6 grid gap-3 md:grid-cols-2">
          {mine.map((m) => (
            <li>
              <a
                href={`/don-vi/${m.unit_id}/`}
                class="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-3 font-semibold shadow-sm transition-colors hover:border-brand-600 hover:bg-brand-50"
              >
                <span>{m.unit_name}</span>
                <span aria-hidden="true" class="text-2xl text-brand-700">
                  ›
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : pending.length === 0 ? (
        <div class={`${card} mt-6 bg-brand-50`}>
          <p>Mở link đơn vị do Huynh trưởng của đơn vị bạn gửi.</p>
          <p class="mt-1 text-base text-stone-600">Hoặc tạo một đơn vị mới cho Gia đình của bạn.</p>
        </div>
      ) : null}
      {pending.length > 0 && (
        <section class="mt-8">
          <h2 class="text-xl font-bold">Đang chờ duyệt</h2>
          <ul class="mt-3 grid gap-3 md:grid-cols-2">
            {pending.map((m) => (
              <li class="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-3">
                <span class="font-semibold">{m.unit_name}</span>
                <form method="post" action={`/yeu-cau/${m.request_id}/huy`}>
                  <button type="submit" class={btnSecondary}>
                    Hủy yêu cầu
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <a
        href="/tao-don-vi"
        class={`${mine.length > 0 ? btnSecondary : btnPrimary} mt-8 w-full md:w-auto`}
      >
        Tạo đơn vị mới
      </a>
    </Layout>,
  );
});

units.use("/don-vi/:unit/*", requireLogin, unitGuard);
units.use("/don-vi/:unit", requireLogin, unitGuard);
units.route("/", invite);
units.route("/", requests);
units.route("/", leaders);
units.route("/", positions);
units.route("/", unitInfo);

const home = async (c: import("hono").Context<UnitEnv>) => {
  const u = c.var.unit;
  const pending = u.roles.isManager ? await pendingCount(u.tx) : 0;
  const alone = u.roles.isManager && (await managerCount(u.tx)) === 1;
  return c.html(
    <Layout title={u.unitName} loggedIn>
      <PageTitle eyebrow="Đơn vị">{u.unitName}</PageTitle>
      <div class={`${card} mt-6 bg-brand-50`}>
        <p class="text-stone-600">Xin chào,</p>
        <p class="text-xl font-semibold">{u.leader.fullName}</p>
      </div>
      {alone && (
        <p class={`${notice} mt-6`}>
          Đơn vị chỉ có một người quản lý. Nếu bạn mất tài khoản Google, đơn vị sẽ không ai quản lý
          được. Hãy gán thêm một người.
        </p>
      )}
      {pending > 0 && (
        <a
          href={`/don-vi/${u.unitId}/yeu-cau`}
          class={`${card} mt-6 block border-brand-600 bg-brand-50 font-semibold`}
        >
          {pending} yêu cầu tham gia đang chờ duyệt
        </a>
      )}
      <div class="mt-6 flex flex-col gap-3 md:flex-row">
        <a href={`/don-vi/${u.unitId}/huynh-truong`} class={`${btnSecondary} w-full md:w-auto`}>
          Huynh trưởng
        </a>
        {u.roles.isManager && (
          <>
            <a href={`/don-vi/${u.unitId}/moi`} class={`${btnSecondary} w-full md:w-auto`}>
              Mời Huynh trưởng
            </a>
            <a href={`/don-vi/${u.unitId}/thong-tin`} class={`${btnSecondary} w-full md:w-auto`}>
              Thông tin đơn vị
            </a>
          </>
        )}
      </div>
      <a href={`/don-vi/${u.unitId}/roi`} class={`${linkBtn} mt-6`}>
        Rời đơn vị
      </a>
    </Layout>,
  );
};
units.get("/don-vi/:unit", home);
units.get("/don-vi/:unit/", home);
