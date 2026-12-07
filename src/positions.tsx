import { and, eq, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { POSITION_LABEL, RANK_LABEL } from "./create-unit";
import { leader, position, THUONG_VU, TRAINEE, troop, troopAssignment } from "./db/schema";
import { managersOnly } from "./invite";
import { btnPrimary, btnSecondary, input, Layout } from "./layout";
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
positions.use("/don-vi/:unit/huynh-truong/:id/them", managersOnly);

type Ctx = Context<UnitEnv>;
type Body = Record<string, unknown>;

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
  const everyone = await u.tx
    .select({
      kind: position.kind,
      troopId: position.troopId,
      leaderId: position.leaderId,
      name: leader.fullName,
    })
    .from(position)
    .innerJoin(leader, eq(leader.id, position.leaderId));
  const troops = (await u.tx.select().from(troop)).sort((a, b) =>
    a.name.localeCompare(b.name, "vi"),
  );
  const troopName = new Map(troops.map((t) => [t.id, t.name]));
  const given = await u.tx.select().from(troopAssignment).where(eq(troopAssignment.leaderId, l.id));
  const here = `${list(c)}/${l.id}`;
  const keyRights = u.roles.canGrantKeyRoles;
  // Only people without key rights are barred from giving themselves a position (spec 002).
  const noSelf = l.id === u.leader.id && !keyRights;

  // What the person holds now, each with a Gỡ button; what is not held is offered in one drop-down.
  type Held = { text: string; kind: string; troop?: string; role?: TroopRole; key: boolean };
  const holds: Held[] = [
    ...(l.isAdmin ? [{ text: "Quản trị viên", kind: "admin", key: true }] : []),
    ...everyone
      .filter((h) => h.leaderId === l.id && !h.troopId)
      .map((h) => ({ text: label(h.kind as Kind), kind: h.kind, key: KEY.includes(h.kind) })),
    ...everyone
      .filter((h) => h.leaderId === l.id && h.troopId)
      .map((h) => ({
        text: `${TROOP_ROLE_LABEL[h.kind as TroopRole]} · ${troopName.get(h.troopId as string)}`,
        kind: h.kind,
        troop: h.troopId as string,
        role: h.kind as TroopRole,
        key: false,
      })),
    ...given.map((g) => ({
      text: `${TROOP_ROLE_LABEL.temp} · ${troopName.get(g.troopId)}`,
      kind: "temp",
      troop: g.troopId,
      role: "temp" as TroopRole,
      key: false,
    })),
  ];

  type Choice = { value: string; text: string; off?: string };
  const general: Choice[] = [];
  const mine = (k: string) =>
    everyone.some((h) => h.kind === k && h.leaderId === l.id && !h.troopId);
  for (const k of KINDS) {
    if (mine(k) || (KEY.includes(k) && !keyRights)) continue;
    const other = SINGLE.includes(k)
      ? everyone.find((h) => h.kind === k && h.leaderId !== l.id)?.name
      : undefined;
    general.push({ value: k, text: label(k), off: other && `đang là ${other}` });
  }
  if (!l.isAdmin && keyRights) general.push({ value: "admin", text: "Quản trị viên" });
  const perTroop = troops.map((t) => {
    const here_ = everyone.filter((h) => h.troopId === t.id);
    const mineHere =
      here_.some((h) => h.leaderId === l.id) || given.some((g) => g.troopId === t.id);
    const lead = here_.find((h) => h.kind === "troop_leader");
    const assist = here_.filter((h) => h.kind === "assistant_troop_leader");
    const choices: Choice[] = mineHere
      ? []
      : [
          {
            value: `troop_leader|${t.id}`,
            text: TROOP_ROLE_LABEL.troop_leader,
            off: lead && `đang là ${lead.name}`,
          },
          {
            value: `assistant_troop_leader|${t.id}`,
            text: TROOP_ROLE_LABEL.assistant_troop_leader,
            off:
              assist.length >= MAX_ASSISTANTS
                ? `đã đủ ${MAX_ASSISTANTS} người: ${assist.map((a) => a.name).join(", ")}`
                : undefined,
          },
          { value: `temp|${t.id}`, text: TROOP_ROLE_LABEL.temp },
        ];
    return { name: t.name, choices };
  });
  const canAdd =
    l.status === "active" &&
    !noSelf &&
    [...general, ...perTroop.flatMap((g) => g.choices)].some((o) => !o.off);
  const Opt = (o: Choice) => (
    <option value={o.value} disabled={!!o.off}>
      {o.text}
      {o.off ? ` (${o.off})` : ""}
    </option>
  );

  // Atlassian-style inline edit (skill `uiux`): the read view shows labels and "Sửa chức vụ"; the
  // edit view (`?sua=1`) shows removable chips and one drop-down. Variant on the pattern: each
  // change applies at once and the person leaves with "Xong", because Lưu/Hủy would suggest that
  // removing a chip can be cancelled.
  const editable = l.status === "active" && (canAdd || holds.some((h) => !h.key || keyRights));
  const editing = editable && c.req.query("sua") === "1";
  const edit = `${here}?sua=1`;
  const initials = (n: string) => {
    const w = n.trim().split(/\s+/);
    return ((w[0]?.[0] ?? "") + (w.length > 1 ? (w.at(-1)?.[0] ?? "") : "")).toUpperCase();
  };
  const lozenge =
    "inline-block rounded-md bg-brand-100 px-2.5 py-1 text-base font-semibold text-brand-800";
  const chip =
    "inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 py-0.5 pl-4 pr-0.5 font-semibold text-brand-800";

  return c.html(
    <Layout title={l.fullName} loggedIn>
      <p class="text-sm font-semibold tracking-wide text-brand-700 uppercase">{u.unitName}</p>
      <div class="mt-1 flex items-center gap-4">
        <span
          aria-hidden="true"
          class="grid h-14 w-14 flex-none place-items-center rounded-full bg-brand-700 text-xl font-bold text-white"
        >
          {initials(l.fullName)}
        </span>
        <div class="min-w-0">
          <h1 class="text-2xl font-extrabold tracking-tight">{l.fullName}</h1>
          {l.dharmaName && <p class="text-stone-600">{l.dharmaName}</p>}
          <p class="break-all text-stone-600">{l.email}</p>
        </div>
      </div>
      {l.status === "active" && (
        <section class="mt-8">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-xl font-bold">Chức vụ</h2>
            {editable && !editing && holds.length > 0 && (
              <a href={edit} class="py-2 font-semibold text-brand-700 underline">
                Sửa chức vụ
              </a>
            )}
          </div>
          {!editing && holds.length === 0 && (
            <div class="mt-3">
              <p class="text-stone-600">Chưa có chức vụ.</p>
              {editable && (
                <a href={edit} class={`${btnPrimary} mt-3 w-full md:w-auto`}>
                  Thêm chức vụ
                </a>
              )}
            </div>
          )}
          {!editing && holds.length > 0 && (
            <ul class="mt-3 flex flex-wrap gap-2">
              {holds.map((h) => (
                <li class={lozenge}>{h.text}</li>
              ))}
            </ul>
          )}
          {editing && (
            <>
              {holds.length === 0 && <p class="mt-3 text-stone-600">Chưa có chức vụ.</p>}
              <ul class="mt-3 flex flex-wrap gap-2">
                {holds.map((h) => (
                  <li class={chip}>
                    {h.text}
                    {!h.key || keyRights ? (
                      <form method="post" action={`${here}${h.troop ? "/doan" : "/chuc-vu"}?sua=1`}>
                        {h.troop ? (
                          <>
                            <input type="hidden" name="troop" value={h.troop} />
                            <input type="hidden" name="role" value={h.role} />
                          </>
                        ) : (
                          <input type="hidden" name="kind" value={h.kind} />
                        )}
                        <input type="hidden" name="act" value="go" />
                        <button
                          type="submit"
                          aria-label={`Gỡ ${h.text}`}
                          class="grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-xl leading-none"
                        >
                          ×
                        </button>
                      </form>
                    ) : (
                      <span class="w-3" />
                    )}
                  </li>
                ))}
              </ul>
              {noSelf && (
                <p class="mt-3 text-base text-stone-600">
                  Bạn không tự gán chức vụ cho chính mình được.
                </p>
              )}
              {!keyRights && (
                <p class="mt-3 text-base text-stone-600">
                  Gia trưởng, Liên Đoàn trưởng, Thư ký và Quản trị viên chỉ do Gia trưởng, Liên Đoàn
                  trưởng, Thư ký hoặc Quản trị viên gán, gỡ.
                </p>
              )}
              {canAdd && (
                <form method="post" action={`${here}/them?sua=1`} class="mt-5 grid gap-2">
                  <label class="font-semibold" for="choice">
                    Thêm chức vụ
                  </label>
                  <select name="choice" id="choice" class={input} required>
                    <option value="">Chọn chức vụ</option>
                    <optgroup label="Chức vụ chung">{general.map(Opt)}</optgroup>
                    {perTroop
                      .filter((g) => g.choices.length > 0)
                      .map((g) => (
                        <optgroup label={g.name}>{g.choices.map(Opt)}</optgroup>
                      ))}
                  </select>
                  <button type="submit" class={btnPrimary}>
                    Thêm
                  </button>
                </form>
              )}
              <a href={here} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
                Xong
              </a>
            </>
          )}
          {!editing && !keyRights && holds.length > 0 && editable && (
            <p class="mt-3 text-base text-stone-600">
              Gia trưởng, Liên Đoàn trưởng, Thư ký và Quản trị viên chỉ do Gia trưởng, Liên Đoàn
              trưởng, Thư ký hoặc Quản trị viên gán, gỡ.
            </p>
          )}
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

async function setPosition(c: Ctx, body: Body) {
  const u = c.var.unit;
  const l = await find(c);
  if (!l) return missing(c);
  const here = `${list(c)}/${l.id}${c.req.query("sua") === "1" ? "?sua=1" : ""}`;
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
}

// Đoàn trưởng, Đoàn phó and giao tạm of one Đoàn. Spec 002: one Đoàn trưởng, at most 2 Đoàn phó,
// no one both in the same Đoàn, giao tạm only for someone not already in charge. A new position
// replaces the person's giao tạm of that Đoàn, which would otherwise be left behind unseen.
async function setTroopRole(c: Ctx, body: Body) {
  const u = c.var.unit;
  const l = await find(c);
  if (!l) return missing(c);
  const here = `${list(c)}/${l.id}${c.req.query("sua") === "1" ? "?sua=1" : ""}`;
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
}

positions.post("/don-vi/:unit/huynh-truong/:id/chuc-vu", async (c) =>
  setPosition(c, await c.req.parseBody()),
);
positions.post("/don-vi/:unit/huynh-truong/:id/doan", async (c) =>
  setTroopRole(c, await c.req.parseBody()),
);
// The "Thêm chức vụ" drop-down: one value, `kind` or `role|troop`, always an assignment.
positions.post("/don-vi/:unit/huynh-truong/:id/them", async (c) => {
  const choice = String((await c.req.parseBody()).choice ?? "");
  const [what = "", troopId = ""] = choice.split("|");
  return troopId
    ? setTroopRole(c, { role: what, troop: troopId, act: "gan" })
    : setPosition(c, { kind: what, act: "gan" });
});
