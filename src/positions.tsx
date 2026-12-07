import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { POSITION_LABEL, RANK_LABEL } from "./create-unit";
import { leader, position, THUONG_VU, TRAINEE, troop, troopAssignment } from "./db/schema";
import { managersOnly } from "./invite";
import { btnPrimary, btnSecondary, card, Layout, PageTitle } from "./layout";
import { find, keepsManager, LAST_MANAGER, list, missing, Page, refuse } from "./leaders";
import type { UnitEnv } from "./unit";

type Kind = (typeof THUONG_VU)[number] | typeof TRAINEE;
const KINDS: readonly Kind[] = [...THUONG_VU, TRAINEE];
// Granting and removing these, and Quản trị viên, takes Gia trưởng, Liên Đoàn trưởng, Thư ký or
// an admin (`canGrantKeyRoles`, spec 002 "Quyền").
const KEY: readonly string[] = ["unit_head", "head_leader", "secretary", "admin"];
const SINGLE: readonly string[] = ["unit_head", "head_leader", "secretary", "treasurer"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const label = (k: Kind) => (k === TRAINEE ? RANK_LABEL.trainee_leader : POSITION_LABEL[k]);

export const positions = new Hono<UnitEnv>();
positions.use("/don-vi/:unit/huynh-truong/:id", managersOnly);
positions.use("/don-vi/:unit/huynh-truong/:id/chuc-vu", managersOnly);
positions.use("/don-vi/:unit/huynh-truong/:id/doan", managersOnly);

type TroopRole = "troop_leader" | "assistant_troop_leader" | "temp";
const TROOP_ROLES: readonly TroopRole[] = ["troop_leader", "assistant_troop_leader", "temp"];
const TROOP_ROLE_LABEL: Record<TroopRole, string> = {
  troop_leader: "Đoàn trưởng",
  assistant_troop_leader: "Đoàn phó",
  temp: "Giao tạm",
};
const MAX_ASSISTANTS = 2;

positions.get("/don-vi/:unit/huynh-truong/:id", async (c) => {
  const u = c.var.unit;
  const l = await find(c);
  if (!l) return missing(c);
  const held = await u.tx
    .select({ kind: position.kind, leaderId: position.leaderId, name: leader.fullName })
    .from(position)
    .innerJoin(leader, eq(leader.id, position.leaderId));
  const troops = (await u.tx.select().from(troop)).sort((a, b) =>
    a.name.localeCompare(b.name, "vi"),
  );
  const heldTroop = await u.tx
    .select({
      kind: position.kind,
      troopId: position.troopId,
      leaderId: position.leaderId,
      name: leader.fullName,
    })
    .from(position)
    .innerJoin(leader, eq(leader.id, position.leaderId))
    .where(sql`${position.troopId} is not null`);
  const given = await u.tx.select().from(troopAssignment).where(eq(troopAssignment.leaderId, l.id));
  const here = `${list(c)}/${l.id}`;
  // Only people without key rights are barred from giving themselves a position (spec 002).
  const noSelf = l.id === u.leader.id && !u.roles.canGrantKeyRoles;
  const keyHidden = !u.roles.canGrantKeyRoles;
  const Row = (p: { id: string; text: string; has: boolean; other?: string }) => {
    const key = KEY.includes(p.id);
    const canChange = (!key || u.roles.canGrantKeyRoles) && (p.has || !noSelf) && !p.other;
    return (
      <li class={`${card} flex items-center justify-between gap-3`}>
        <div>
          <p class="font-semibold">{p.text}</p>
          {p.other && <p class="text-base text-stone-600">Đang là {p.other}</p>}
        </div>
        {canChange && (
          <form method="post" action={`${here}/chuc-vu`}>
            <input type="hidden" name="kind" value={p.id} />
            <input type="hidden" name="act" value={p.has ? "go" : "gan"} />
            <button type="submit" class={p.has ? btnSecondary : btnPrimary}>
              {p.has ? "Gỡ" : "Gán"}
            </button>
          </form>
        )}
      </li>
    );
  };
  return c.html(
    <Layout title={l.fullName} loggedIn>
      <PageTitle eyebrow={u.unitName}>{l.fullName}</PageTitle>
      {l.dharmaName && <p class="mt-1 text-stone-600">{l.dharmaName}</p>}
      <p class="break-all text-stone-600">{l.email}</p>
      {l.status === "active" && (
        <section class="mt-6">
          <h2 class="text-xl font-bold">Chức vụ</h2>
          {noSelf && (
            <p class="mt-1 text-base text-stone-600">
              Bạn không tự gán chức vụ cho chính mình được.
            </p>
          )}
          {keyHidden && (
            <p class="mt-1 text-base text-stone-600">
              Gia trưởng, Liên Đoàn trưởng, Thư ký và Quản trị viên chỉ do Gia trưởng, Liên Đoàn
              trưởng, Thư ký hoặc Quản trị viên gán, gỡ.
            </p>
          )}
          <ul class="mt-3 grid gap-3">
            {KINDS.map((k) => {
              const mine = held.some((h) => h.kind === k && h.leaderId === l.id);
              const other = SINGLE.includes(k)
                ? held.find((h) => h.kind === k && h.leaderId !== l.id)?.name
                : undefined;
              return <Row id={k} text={label(k)} has={mine} other={other} />;
            })}
            <Row id="admin" text="Quản trị viên" has={l.isAdmin} />
          </ul>
        </section>
      )}
      {l.status === "active" && troops.length > 0 && (
        <section class="mt-8">
          <h2 class="text-xl font-bold">Phụ trách Đoàn</h2>
          <ul class="mt-3 grid gap-3">
            {troops.map((t) => {
              const inTroop = (kind: string) =>
                heldTroop.filter((h) => h.troopId === t.id && h.kind === kind);
              const sub = (role: TroopRole, has: boolean, other?: string) => {
                const canChange = (has || !noSelf) && !other;
                return (
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <p>{TROOP_ROLE_LABEL[role]}</p>
                      {other && <p class="text-base text-stone-600">{other}</p>}
                    </div>
                    {canChange && (
                      <form method="post" action={`${here}/doan`}>
                        <input type="hidden" name="troop" value={t.id} />
                        <input type="hidden" name="role" value={role} />
                        <input type="hidden" name="act" value={has ? "go" : "gan"} />
                        <button type="submit" class={has ? btnSecondary : btnPrimary}>
                          {has ? "Gỡ" : "Gán"}
                        </button>
                      </form>
                    )}
                  </div>
                );
              };
              const lead = inTroop("troop_leader")[0];
              const assist = inTroop("assistant_troop_leader");
              const myAssist = assist.some((a) => a.leaderId === l.id);
              const inCharge =
                lead?.leaderId === l.id || myAssist || given.some((g) => g.troopId === t.id);
              const hasTemp = given.some((g) => g.troopId === t.id);
              return (
                <li class={`${card} grid gap-3`}>
                  <p class="font-semibold">{t.name}</p>
                  {sub(
                    "troop_leader",
                    lead?.leaderId === l.id,
                    lead && lead.leaderId !== l.id ? `Đang là ${lead.name}` : undefined,
                  )}
                  {sub(
                    "assistant_troop_leader",
                    myAssist,
                    !myAssist && assist.length >= MAX_ASSISTANTS
                      ? `Đã đủ ${MAX_ASSISTANTS} người: ${assist.map((a) => a.name).join(", ")}`
                      : undefined,
                  )}
                  {sub(
                    "temp",
                    hasTemp,
                    !hasTemp && inCharge ? "Đang phụ trách Đoàn này" : undefined,
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div class="mt-8 flex flex-col gap-3 md:flex-row">
        <a href={`${here}/sua`} class={btnSecondary}>
          Sửa tên
        </a>
        {l.status === "active" && (
          <form method="post" action={`${here}/nghi`}>
            <button type="submit" class={`${btnSecondary} w-full`}>
              Cho nghỉ
            </button>
          </form>
        )}
        <a href={`${here}/xoa`} class={btnSecondary}>
          Xóa
        </a>
      </div>
      <a href={list(c)} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
});

positions.post("/don-vi/:unit/huynh-truong/:id/chuc-vu", async (c) => {
  const u = c.var.unit;
  const l = await find(c);
  if (!l) return missing(c);
  const here = `${list(c)}/${l.id}`;
  const body = await c.req.parseBody();
  const kind = typeof body.kind === "string" ? body.kind : "";
  const isAdmin = kind === "admin";
  if (!isAdmin && !KINDS.includes(kind as Kind)) return c.redirect(here, 303);
  if (KEY.includes(kind) && !u.roles.canGrantKeyRoles)
    return c.html(
      <Page c={c} title="Không có quyền" back={here}>
        <p class="mt-3 mb-6 text-stone-700">
          Chỉ Gia trưởng, Liên Đoàn trưởng, Thư ký hoặc Quản trị viên mới gán, gỡ được chức vụ này.
        </p>
      </Page>,
      403,
    );
  const tx = u.tx;
  await tx.execute(sql`select id from unit for update`); // holders and the manager count
  const current = (await tx.select().from(leader).where(eq(leader.id, l.id)))[0];
  if (current?.status !== "active")
    return refuse(c, "Huynh trưởng này đã nghỉ, không gán được chức vụ.", here);

  if (body.act !== "go" && body.act !== "gan") return c.redirect(here, 303);
  if (body.act === "go") {
    const ok = await keepsManager(tx, async (t) => {
      if (isAdmin) await t.update(leader).set({ isAdmin: false }).where(eq(leader.id, l.id));
      else
        await t
          .delete(position)
          .where(and(eq(position.leaderId, l.id), eq(position.kind, kind as Kind)));
    });
    return ok ? c.redirect(here, 303) : refuse(c, LAST_MANAGER, here);
  }

  if (l.id === u.leader.id && !u.roles.canGrantKeyRoles)
    return refuse(c, "Bạn không tự gán chức vụ hoặc quyền này cho chính mình được.", here);
  if (isAdmin) await tx.update(leader).set({ isAdmin: true }).where(eq(leader.id, l.id));
  else {
    if (SINGLE.includes(kind)) {
      const holder = (
        await tx
          .select({ name: leader.fullName })
          .from(position)
          .innerJoin(leader, eq(leader.id, position.leaderId))
          .where(and(eq(position.kind, kind as Kind)))
      )[0];
      if (
        holder &&
        !(
          await tx
            .select()
            .from(position)
            .where(and(eq(position.leaderId, l.id), eq(position.kind, kind as Kind)))
        ).length
      )
        return refuse(
          c,
          `${label(kind as Kind)} hiện là ${holder.name}. Hãy gỡ người đó trước rồi gán lại.`,
          here,
        );
    }
    await tx
      .insert(position)
      .values({ unitId: u.unitId, leaderId: l.id, kind: kind as Kind })
      .onConflictDoNothing({
        target: [position.leaderId, position.kind],
        where: sql`troop_id is null`,
      });
  }
  return c.redirect(here, 303);
});

// Đoàn trưởng, Đoàn phó and giao tạm of one Đoàn. Spec 002: one Đoàn trưởng, at most 2 Đoàn phó,
// no one both in the same Đoàn, giao tạm only for someone not already in charge. A new position
// replaces the person's giao tạm of that Đoàn, which would otherwise be left behind unseen.
positions.post("/don-vi/:unit/huynh-truong/:id/doan", async (c) => {
  const u = c.var.unit;
  const l = await find(c);
  if (!l) return missing(c);
  const here = `${list(c)}/${l.id}`;
  const body = await c.req.parseBody();
  const role = TROOP_ROLES.find((r) => r === body.role);
  const act = body.act === "gan" || body.act === "go" ? body.act : undefined;
  const troopId = typeof body.troop === "string" ? body.troop : "";
  if (!role || !act || !UUID.test(troopId)) return c.redirect(here, 303);
  const tx = u.tx;
  await tx.execute(sql`select id from unit for update`); // holders, the 2-Đoàn-phó count
  const current = (await tx.select().from(leader).where(eq(leader.id, l.id)))[0];
  if (current?.status !== "active")
    return refuse(c, "Huynh trưởng này đã nghỉ, không gán được chức vụ.", here);
  const t = (await tx.select().from(troop).where(eq(troop.id, troopId)))[0];
  if (!t) return refuse(c, "Đoàn này không còn nữa.", here);

  const mine = and(eq(position.leaderId, l.id), eq(position.troopId, t.id));
  if (act === "go") {
    if (role === "temp")
      await tx
        .delete(troopAssignment)
        .where(and(eq(troopAssignment.leaderId, l.id), eq(troopAssignment.troopId, t.id)));
    else await tx.delete(position).where(and(mine, eq(position.kind, role)));
    return c.redirect(here, 303);
  }

  if (l.id === u.leader.id && !u.roles.canGrantKeyRoles)
    return refuse(c, "Bạn không tự gán chức vụ cho chính mình được.", here);
  const inTroop = await tx
    .select({ kind: position.kind, leaderId: position.leaderId, name: leader.fullName })
    .from(position)
    .innerJoin(leader, eq(leader.id, position.leaderId))
    .where(eq(position.troopId, t.id));
  const myKind = inTroop.find((h) => h.leaderId === l.id)?.kind;
  const hasTemp = (
    await tx
      .select()
      .from(troopAssignment)
      .where(and(eq(troopAssignment.leaderId, l.id), eq(troopAssignment.troopId, t.id)))
  ).length;
  const stay = () => c.redirect(here, 303);

  if (role === "temp") {
    if (myKind || hasTemp)
      return refuse(c, `${l.fullName} đã phụ trách ${t.name}, không cần giao tạm.`, here);
    await tx.insert(troopAssignment).values({ unitId: u.unitId, leaderId: l.id, troopId: t.id });
    return stay();
  }
  if (myKind === role) return stay();
  if (myKind)
    return refuse(
      c,
      `${l.fullName} đang là ${TROOP_ROLE_LABEL[myKind as TroopRole]} của ${t.name}. Hãy gỡ chức vụ đó trước.`,
      here,
    );
  if (role === "troop_leader") {
    const holder = inTroop.find((h) => h.kind === "troop_leader");
    if (holder)
      return refuse(
        c,
        `Đoàn trưởng của ${t.name} hiện là ${holder.name}. Hãy gỡ người đó trước rồi gán lại.`,
        here,
      );
  } else {
    const others = inTroop.filter((h) => h.kind === "assistant_troop_leader");
    if (others.length >= MAX_ASSISTANTS)
      return refuse(
        c,
        `${t.name} đã đủ ${MAX_ASSISTANTS} Đoàn phó: ${others.map((h) => h.name).join(", ")}. Hãy gỡ một người trước rồi gán lại.`,
        here,
      );
  }
  await tx
    .delete(troopAssignment)
    .where(and(eq(troopAssignment.leaderId, l.id), eq(troopAssignment.troopId, t.id)));
  await tx.insert(position).values({ unitId: u.unitId, leaderId: l.id, kind: role, troopId: t.id });
  return stay();
});
