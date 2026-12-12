import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { activityRoutes } from "./activity";
import { assetRoutes } from "./assets";
import type { AppEnv } from "./auth";
import { requireLogin } from "./auth";
import { type Tx, withDb, withUnit } from "./db/client";
import { account, member, position, THUONG_VU, troopAssignment } from "./db/schema";
import { deleteUnit } from "./delete-unit";
import { doanSinh } from "./doan-sinh";
import { doanSinhActions } from "./doan-sinh-actions";
import { doanSinhForm } from "./doan-sinh-form";
import { driveConnect } from "./drive-connect";
import { driveFiles } from "./drive-files";
import { driveManage } from "./drive-manage";
import { driveView } from "./drive-view";
import { exportRoutes } from "./export";
import { headcountRoutes } from "./headcount";
import { parseId } from "./ids";
import { importRoutes, readUploadFirst } from "./import";
import { invite } from "./invite";
import { btnPrimary, btnSecondary, Layout, linkBtn, NavRow, notice, PageTitle } from "./layout";
import { leaderRecord } from "./leader-record";
import { leaders, managerCount } from "./leaders";
import { positions } from "./positions";
import { recordExport } from "./record-export";
import { pendingCount, requests } from "./requests";
import { rollCallRoutes } from "./roll-call";
import { troops } from "./troops";
import { unitInfo } from "./unit-info";

export type Roles = { isManager: boolean; canGrantKeyRoles: boolean; troopsInCharge: number[] };

/**
 * The only role checks (plan 002); later specs reuse them, never recompute them.
 * `is_manager`: Thường vụ position or admin. `can_grant_key_roles`: Gia trưởng, Liên Đoàn
 * trưởng, Thư ký or admin. `troops_in_charge`: the Đoàn (ids) the person is Đoàn trưởng or Đoàn
 * phó of, or has been given giao tạm (spec 001 "phụ trách").
 */
export function rolesOf(
  isAdmin: boolean,
  kinds: string[],
  troopIds: (number | null)[] = [],
): Roles {
  const some = (ks: readonly string[]) => kinds.some((k) => ks.includes(k));
  return {
    isManager: isAdmin || some(THUONG_VU),
    canGrantKeyRoles: isAdmin || some(["unit_head", "head_leader", "secretary"]),
    troopsInCharge: [...new Set(troopIds.filter((t): t is number => !!t))],
  };
}

export type UnitContext = {
  tx: Tx;
  unitId: number;
  unitName: string;
  /** Spec 005: when a manager asked to delete the unit; null = not asked. */
  deleteRequestedAt: Date | null;
  leader: { id: number; fullName: string };
  roles: Roles;
};
export const Suspended = (p: { name: string }) => (
  <Layout title="Đơn vị tạm ngưng" loggedIn>
    <PageTitle eyebrow={p.name}>Đơn vị tạm ngưng</PageTitle>
    <p class="mt-3 text-lg text-stone-700 md:max-w-xl">
      Đơn vị này đang chờ xóa. Hãy hỏi Thường vụ hoặc Quản trị viên của đơn vị.
    </p>
    <a href="/don-vi-cua-toi" class={`${btnSecondary} mt-6 w-full md:w-auto`}>
      Đơn vị của tôi
    </a>
  </Layout>
);

export type UnitEnv = {
  Bindings: AppEnv["Bindings"];
  Variables: AppEnv["Variables"] & { unit: UnitContext };
};

class Rollback extends Error {}

// One answer for every reason the user cannot enter (no such unit, never a member, Đã nghỉ,
// deleted), so nothing tells them which (AC I2, L5).
export const NO_ACCESS = "/don-vi-cua-toi?thong-bao=khong-vao-duoc";

/**
 * Guards every `/don-vi/<unit>/…` route, pages and form posts alike (plan 002). The unit comes
 * from the URL only; the request runs in one transaction with `app.unit_id` set, so
 * row-level security hides other units. The session's email must be an active Huynh trưởng (member with an account) there.
 * Roles are read from the database on every request, never cached.
 */
export const unitGuard = createMiddleware<UnitEnv>(async (c, next) => {
  const unitId = parseId(c.req.param("unit"));
  if (!unitId) return c.redirect(NO_ACCESS);
  const email = c.var.email;
  if (!email) return c.redirect(NO_ACCESS);
  let denied = false;
  let early: Response | undefined;
  try {
    await withDb(c.var.env.DATABASE_URL, (db) =>
      withUnit(db, unitId, async (tx) => {
        const me = (
          await tx
            .select({ id: member.id, fullName: member.fullName, isAdmin: account.isAdmin })
            .from(account)
            .innerJoin(
              member,
              and(eq(member.unitId, account.unitId), eq(member.id, account.memberId)),
            )
            .where(
              and(
                eq(account.email, email),
                eq(member.status, "active"),
                eq(member.kind, "huynh_truong"),
              ),
            )
        )[0];
        const unit = (await tx.execute(sql`select name, delete_requested_at from unit`)).rows[0];
        if (!me || !unit) {
          denied = true;
          throw new Rollback();
        }
        const held = await tx
          .select({ kind: position.kind, troopId: position.troopId })
          .from(position)
          .where(eq(position.memberId, me.id));
        const given = await tx
          .select({ troopId: troopAssignment.troopId })
          .from(troopAssignment)
          .where(eq(troopAssignment.memberId, me.id));
        const waiting = unit.delete_requested_at
          ? new Date(String(unit.delete_requested_at))
          : null;
        const roles = rolesOf(
          me.isAdmin,
          held.map((h) => h.kind),
          [...held.map((h) => h.troopId), ...given.map((g) => g.troopId)],
        );
        // Spec 005: a unit waiting to be deleted is closed. Managers reach only the delete pages
        // (to cancel) and the export pages; everyone else, and every other page, gets the "tạm ngưng" answer.
        if (waiting) {
          const home = `/don-vi/${unitId}`;
          const path = new URL(c.req.url).pathname.replace(/\/+$/, "");
          // Spec 006: they may also export the data first.
          const open = ["xoa", "xuat-du-lieu"].some(
            (p) => path === `${home}/${p}` || path.startsWith(`${home}/${p}/`),
          );
          if (!(roles.isManager && open)) {
            early = roles.isManager
              ? c.redirect(`${home}/xoa`, 303)
              : await c.html(<Suspended name={String(unit.name)} />, 423);
            throw new Rollback();
          }
        }
        c.set("unit", {
          tx,
          unitId,
          unitName: String(unit.name),
          deleteRequestedAt: waiting,
          leader: { id: me.id, fullName: me.fullName },
          roles,
        });
        await next();
        if (c.error) throw new Rollback(); // handler failed: undo its writes
      }),
    );
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  if (early) return early;
  if (denied) return c.redirect(NO_ACCESS);
});

type MyUnit = {
  kind: "member" | "pending";
  unit_id: number;
  unit_name: string;
  request_id: number | null;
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

// Landing after login and the intro page's "Đơn vị của tôi" button (AC L2, spec 004): the most recent unit on this device where the person is still
// active → the only unit → "Đơn vị của tôi".
units.get("/vao-don-vi", requireLogin, async (c) => {
  const mine = (await myUnits(c)).filter((m) => m.kind === "member");
  const recent = (getCookie(c, "recent_units") ?? "").split(",").map(parseId);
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
      {c.req.query("thong-bao") === "khong-vao-duoc" && (
        <p role="alert" class={`${notice} mt-6`}>
          Bạn không vào được đơn vị đó. Hãy chọn một đơn vị trong danh sách, hoặc mở link do Huynh
          trưởng của đơn vị gửi.
        </p>
      )}
      {c.req.query("thong-bao") === "da-roi" && (
        <p
          role="status"
          class="mt-6 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-base text-stone-800 md:max-w-xl"
        >
          Bạn đã rời đơn vị.
        </p>
      )}
      {c.req.query("thong-bao") === "da-xoa" && (
        <p
          role="status"
          class="mt-6 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-base text-stone-800 md:max-w-xl"
        >
          Đã xóa đơn vị.
        </p>
      )}
      {mine.length > 0 && (
        <nav class="mt-4 md:max-w-xl">
          {mine.map((m) => (
            <NavRow href={`/don-vi/${m.unit_id}/`}>{m.unit_name}</NavRow>
          ))}
        </nav>
      )}
      {mine.length === 0 && pending.length === 0 && (
        <div class="mt-6">
          <p class="text-lg font-semibold">Bạn chưa thuộc đơn vị nào.</p>
          <p class="mt-2 text-base text-stone-500">
            Mở link do Huynh trưởng của đơn vị gửi, hoặc tạo một đơn vị mới. Bạn đang đăng nhập bằng{" "}
            {c.var.email}.
          </p>
        </div>
      )}
      {pending.length > 0 && (
        <section class="mt-8 md:max-w-xl">
          <h2 class="text-xl font-bold">Đang chờ duyệt</h2>
          <ul class="mt-2">
            {pending.map((m) => (
              <li class="flex items-center justify-between gap-3 border-b border-stone-200 px-1 py-3">
                <div class="min-w-0">
                  <p class="text-lg font-semibold">{m.unit_name}</p>
                  <span class="mt-1 inline-block rounded-md bg-amber-100 px-2.5 py-1 text-base font-semibold text-amber-900">
                    Chờ duyệt
                  </span>
                </div>
                <form method="post" action={`/yeu-cau/${m.request_id}/huy`} class="shrink-0">
                  <button
                    type="submit"
                    class="min-h-11 cursor-pointer px-2 text-base font-semibold text-red-700 underline hover:text-red-900"
                  >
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
        class={`${mine.length + pending.length > 0 ? btnSecondary : btnPrimary} mt-8 w-full md:w-auto`}
      >
        Tạo đơn vị mới
      </a>
    </Layout>,
  );
});

units.use("/don-vi/:unit/*", requireLogin, readUploadFirst, unitGuard);
units.use("/don-vi/:unit", requireLogin, unitGuard);
units.route("/", invite);
units.route("/", requests);
units.route("/", leaders);
units.route("/", positions);
units.route("/", leaderRecord);
units.route("/", recordExport);
units.route("/", troops);
units.route("/", importRoutes);
units.route("/", doanSinhForm);
units.route("/", doanSinhActions);
units.route("/", doanSinh);
units.route("/", unitInfo);
units.route("/", deleteUnit);
units.route("/", driveConnect);
units.route("/", driveFiles);
units.route("/", driveView);
units.route("/", driveManage);
units.route("/", exportRoutes);
units.route("/", assetRoutes);
units.route("/", headcountRoutes);
units.route("/", rollCallRoutes);
units.route("/", activityRoutes);

const home = async (c: import("hono").Context<UnitEnv>) => {
  const u = c.var.unit;
  const pending = u.roles.isManager ? await pendingCount(u.tx) : 0;
  const alone = u.roles.isManager && (await managerCount(u.tx)) === 1;
  return c.html(
    <Layout title={u.unitName} loggedIn>
      <PageTitle>{u.unitName}</PageTitle>
      {alone && (
        <p class={`${notice} mt-4`}>
          Đơn vị chỉ có một người quản lý. Nếu bạn mất tài khoản Google, đơn vị sẽ không ai quản lý
          được. Hãy gán thêm một người.
        </p>
      )}
      <nav class="mt-4">
        {pending > 0 && (
          <NavRow href={`/don-vi/${u.unitId}/yeu-cau`} count={pending}>
            Yêu cầu tham gia
          </NavRow>
        )}
        <NavRow href={`/don-vi/${u.unitId}/si-so`}>Sĩ số</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/diem-danh`}>Điểm danh</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/khi-manh`}>Khí mãnh</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/hoat-dong`}>Hoạt động</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/huynh-truong`}>Huynh trưởng</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/doan-sinh`}>Đoàn sinh</NavRow>
        {u.roles.isManager && (
          <NavRow href={`/don-vi/${u.unitId}/nhap-doan-sinh`}>Nhập Đoàn sinh từ file</NavRow>
        )}
        <NavRow href={`/don-vi/${u.unitId}/doan`}>Đoàn</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/tep`}>Tệp</NavRow>
        <NavRow href={`/don-vi/${u.unitId}/drive`}>Google Drive</NavRow>
        {u.roles.isManager && (
          <>
            <NavRow href={`/don-vi/${u.unitId}/moi`}>Mời Huynh trưởng</NavRow>
            <NavRow href={`/don-vi/${u.unitId}/thong-tin`}>Thông tin đơn vị</NavRow>
          </>
        )}
      </nav>
      <a href={`/don-vi/${u.unitId}/roi`} class={`${linkBtn} mt-4 -ml-3`}>
        Rời đơn vị
      </a>
    </Layout>,
  );
};
units.get("/don-vi/:unit", home);
units.get("/don-vi/:unit/", home);
