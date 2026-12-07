import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./auth";
import { requireLogin } from "./auth";
import { type Tx, withDb, withUnit } from "./db/client";
import { leader, position, THUONG_VU } from "./db/schema";
import { Layout } from "./layout";

export type Roles = { isManager: boolean; canGrantKeyRoles: boolean };

/**
 * The only role checks (plan 002); later specs reuse them, never recompute them.
 * `is_manager`: Thường vụ position or admin. `can_grant_key_roles`: Gia trưởng, Liên Đoàn
 * trưởng, Thư ký or admin. (`troops_in_charge` arrives with Đoàn in T9.)
 */
export function rolesOf(isAdmin: boolean, kinds: string[]): Roles {
  const some = (ks: readonly string[]) => kinds.some((k) => ks.includes(k));
  return {
    isManager: isAdmin || some(THUONG_VU),
    canGrantKeyRoles: isAdmin || some(["unit_head", "head_leader", "secretary"]),
  };
}

export type UnitContext = {
  tx: Tx;
  unitId: string;
  unitName: string;
  leader: { id: string; fullName: string };
  roles: Roles;
};
type UnitEnv = {
  Bindings: AppEnv["Bindings"];
  Variables: AppEnv["Variables"] & { unit: UnitContext };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Rollback extends Error {}

// One answer for every reason the user cannot enter (no such unit, never a member, Đã nghỉ,
// deleted), so nothing tells them which (AC I2, L5).
export const NO_ACCESS = "/don-vi-cua-toi?thong-bao=khong-vao-duoc";

/**
 * Guards every `/u/<unit>/…` route, pages and form posts alike (plan 002). The unit comes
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
        const kinds = (
          await tx
            .select({ kind: position.kind })
            .from(position)
            .where(eq(position.leaderId, me.id))
        ).map((r) => r.kind);
        c.set("unit", {
          tx,
          unitId: unitId.toLowerCase(),
          unitName: String(unit.name),
          leader: { id: me.id, fullName: me.fullName },
          roles: rolesOf(me.isAdmin, kinds),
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

type MyUnit = { unit_id: string; unit_name: string };
async function myUnits(c: { var: AppEnv["Variables"] }): Promise<MyUnit[]> {
  const th = c.var.tokenHash;
  if (!th) return [];
  return withDb(
    c.var.env.DATABASE_URL,
    async (db) =>
      (await db.execute(sql`select unit_id, unit_name from my_units(${th})`)).rows as MyUnit[],
  );
}

export const units = new Hono<UnitEnv>();

// Landing after login (AC L2): the most recent unit on this device where the person is still
// active → the only unit → "Đơn vị của tôi".
units.get("/", requireLogin, async (c) => {
  const mine = await myUnits(c);
  const recent = (getCookie(c, "recent_units") ?? "").split(",");
  const unit =
    recent.map((id) => mine.find((m) => m.unit_id === id)).find(Boolean) ??
    (mine.length === 1 ? mine[0] : undefined);
  return c.redirect(unit ? `/u/${unit.unit_id}/` : "/don-vi-cua-toi");
});

units.get("/don-vi-cua-toi", requireLogin, async (c) => {
  const mine = await myUnits(c);
  return c.html(
    <Layout title="Đơn vị của tôi" loggedIn>
      <h1 class="text-2xl font-bold">Đơn vị của tôi</h1>
      <p class="mt-1 text-base text-stone-600">Đã đăng nhập: {c.var.email}</p>
      {c.req.query("thong-bao") === "khong-vao-duoc" && (
        <p role="alert" class="mt-4 rounded border-2 border-amber-600 bg-white p-3">
          Bạn không vào được đơn vị đó. Hãy chọn một đơn vị trong danh sách, hoặc mở link do Huynh
          trưởng của đơn vị gửi.
        </p>
      )}
      {mine.length > 0 ? (
        <ul class="mt-4 space-y-2">
          {mine.map((m) => (
            <li>
              <a
                href={`/u/${m.unit_id}/`}
                class="flex min-h-11 items-center rounded border border-sky-800 bg-white px-4"
              >
                {m.unit_name}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p class="mt-4">Mở link đơn vị do Huynh trưởng của đơn vị bạn gửi.</p>
      )}
      <a
        href="/tao-don-vi"
        class="mt-6 inline-flex min-h-11 items-center rounded bg-sky-800 px-4 text-white"
      >
        Tạo đơn vị mới
      </a>
    </Layout>,
  );
});

units.use("/u/:unit/*", requireLogin, unitGuard);
units.use("/u/:unit", requireLogin, unitGuard);

const home = (c: import("hono").Context<UnitEnv>) => {
  const u = c.var.unit;
  return c.html(
    <Layout title={u.unitName} unitName={u.unitName} loggedIn>
      <h1 class="text-2xl font-bold">Xin chào, {u.leader.fullName}</h1>
    </Layout>,
  );
};
units.get("/u/:unit", home);
units.get("/u/:unit/", home);
