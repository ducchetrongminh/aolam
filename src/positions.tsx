import { and, eq, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { activityLimit, ProfileActivities, profileActivities } from "./activity-profile";
import { aiTouched } from "./ai-touch";
import { POSITION_LABEL, RANK_LABEL } from "./create-unit";
import { account, member, position, THUONG_VU, TRAINEE, troop, troopAssignment } from "./db/schema";
import { parseId } from "./ids";
import { managersOnly } from "./invite";
import {
  AiMark,
  Avatar,
  btnOutline,
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  linkBtn,
  lozenge,
} from "./layout";
import { leaderNameChange, mayEditLeader } from "./leader-actions";
import {
  find,
  keepsManager,
  LAST_MANAGER,
  type Leader,
  list,
  managerOrSelf,
  missing,
  Page,
  refuse,
} from "./leaders";
import { formatDate } from "./member-rules";
import { doanSinhEntries, EntryList, InfoRow, leaderEntries, ProfileRows } from "./record-view";
import type { UnitEnv } from "./unit";

type Kind = (typeof THUONG_VU)[number] | typeof TRAINEE;
const KINDS: readonly Kind[] = [...THUONG_VU, TRAINEE];
// Granting and removing these, and Quản trị viên, takes Gia trưởng, Liên Đoàn trưởng, Thư ký or
// an admin (`canGrantKeyRoles`, spec 002 "Quyền").
const KEY: readonly string[] = ["unit_head", "head_leader", "secretary", "admin"];
const SINGLE: readonly string[] = ["unit_head", "head_leader", "secretary", "treasurer"];
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");
const label = (k: Kind) => (k === TRAINEE ? RANK_LABEL.trainee_leader : POSITION_LABEL[k]);

export const positions = new Hono<UnitEnv>();
positions.use("/don-vi/:unit/huynh-truong/:id", managerOrSelf);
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

/** A Huynh trưởng with the login data (email, admin flag) of their account. */
const huynhTruong = (id: number) => and(eq(member.id, id), eq(member.kind, "huynh_truong"));

type Naming = { fullName: string; dharmaName: string; error?: string };

/** The leader's page: identity with inline name edit, positions, and the manager's actions. */
async function detail(c: Ctx, l: Leader, naming?: Naming, status = 200) {
  const u = c.var.unit;
  const isManager = u.roles.isManager;
  const own = l.id === u.leader.id;
  const everyone = await u.tx
    .select({
      kind: position.kind,
      troopId: position.troopId,
      memberId: position.memberId,
      name: member.fullName,
    })
    .from(position)
    .innerJoin(member, eq(member.id, position.memberId));
  const troops = (await u.tx.select().from(troop)).sort((a, b) =>
    a.name.localeCompare(b.name, "vi"),
  );
  const troopName = new Map(troops.map((t) => [t.id, t.name]));
  const given = await u.tx.select().from(troopAssignment).where(eq(troopAssignment.memberId, l.id));
  const here = `${list(c)}/${l.id}`;
  const row = (await u.tx.select().from(member).where(huynhTruong(l.id)))[0];
  const mayEditRecord = isManager || own;
  const keyRights = u.roles.canGrantKeyRoles;
  // Only people without key rights are barred from giving themselves a position (spec 002).
  const noSelf = l.id === u.leader.id && !keyRights;

  // What the person holds now, each with a Gỡ button; what is not held is offered in one drop-down.
  type Held = { text: string; kind: string; troop?: number; role?: TroopRole; key: boolean };
  const holds: Held[] = [
    ...(l.isAdmin ? [{ text: "Quản trị viên", kind: "admin", key: true }] : []),
    ...everyone
      .filter((h) => h.memberId === l.id && !h.troopId)
      .map((h) => ({ text: label(h.kind as Kind), kind: h.kind, key: KEY.includes(h.kind) })),
    ...everyone
      .filter((h) => h.memberId === l.id && h.troopId)
      .map((h) => ({
        text: `${TROOP_ROLE_LABEL[h.kind as TroopRole]} · ${troopName.get(h.troopId as number)}`,
        kind: h.kind,
        troop: h.troopId as number,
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
    everyone.some((h) => h.kind === k && h.memberId === l.id && !h.troopId);
  for (const k of KINDS) {
    if (mine(k) || (KEY.includes(k) && !keyRights)) continue;
    const other = SINGLE.includes(k)
      ? everyone.find((h) => h.kind === k && h.memberId !== l.id)?.name
      : undefined;
    general.push({ value: k, text: label(k), off: other && `đang là ${other}` });
  }
  if (!l.isAdmin && keyRights) general.push({ value: "admin", text: "Quản trị viên" });
  const perTroop = troops.map((t) => {
    const here_ = everyone.filter((h) => h.troopId === t.id);
    const mineHere =
      here_.some((h) => h.memberId === l.id) || given.some((g) => g.troopId === t.id);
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
  const editable =
    isManager && l.status === "active" && (canAdd || holds.some((h) => !h.key || keyRights));
  const editing = editable && c.req.query("sua") === "1";
  const edit = `${here}?sua=1`;
  const chip =
    "inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 py-0.5 pl-4 pr-0.5 font-semibold text-brand-800";

  const eyebrow = (
    <p class="text-sm font-semibold tracking-wide text-brand-700 uppercase">{u.unitName}</p>
  );
  if (naming)
    return c.html(
      <Layout title={`Sửa tên ${l.fullName}`} loggedIn>
        {eyebrow}
        <h1 class="sr-only">Sửa tên</h1>
        <div class="mt-1 flex items-center gap-4">
          <Avatar name={l.fullName} size="lg" />
          <p class="min-w-0 break-all text-stone-600">{l.email}</p>
        </div>
        <form method="post" action={`${here}/sua`} novalidate>
          <Field id="fullName" label="Họ và tên" error={naming.error}>
            <input
              class={`${input} ${naming.error ? "border-red-600" : ""}`}
              name="fullName"
              id="fullName"
              value={naming.fullName}
              maxlength={200}
              aria-invalid={naming.error ? "true" : undefined}
            />
          </Field>
          <Field id="dharmaName" label="Pháp danh">
            <input
              class={input}
              name="dharmaName"
              id="dharmaName"
              value={naming.dharmaName}
              maxlength={200}
            />
          </Field>
          <div class="mt-6 flex gap-3">
            <button type="submit" class={`${btnPrimary} flex-1 md:flex-none`}>
              Lưu
            </button>
            <a href={here} class={`${btnSecondary} flex-1 md:flex-none`}>
              Hủy
            </a>
          </div>
        </form>
      </Layout>,
      status as 200,
    );

  return c.html(
    <Layout title={l.fullName} loggedIn>
      {eyebrow}
      <div class="mt-1 flex items-start gap-4">
        <Avatar name={l.fullName} size="lg" />
        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h1 class="text-2xl font-extrabold tracking-tight">
              {l.fullName}
              {(await aiTouched(u.tx, "member", l.id)) && <AiMark />}
            </h1>
            <a href={`${here}?sua=ten`} class={`${linkBtn} -mt-2 -mr-3 flex-none`}>
              Sửa tên
            </a>
          </div>
          {l.dharmaName && <p class="text-stone-600">{l.dharmaName}</p>}
          <p class="break-all text-stone-600">{l.email}</p>
        </div>
      </div>
      {row && (
        <section class="mt-8">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-xl font-bold">Lý lịch</h2>
            {mayEditRecord && (
              <a href={`${here}/ly-lich`} class={linkBtn}>
                Sửa
              </a>
            )}
          </div>
          <dl class="mt-2 border-t border-stone-200">
            {row.birthDate && <InfoRow label="Ngày sinh">{formatDate(row.birthDate)}</InfoRow>}
            {row.joinedOn && <InfoRow label="Ngày gia nhập">{formatDate(row.joinedOn)}</InfoRow>}
            {row.vowOn && <InfoRow label="Ngày phát nguyện">{formatDate(row.vowOn)}</InfoRow>}
            <ProfileRows m={row} />
          </dl>
          {!row.birthDate &&
            !row.joinedOn &&
            !row.vowOn &&
            !row.familyRegisterNo &&
            !row.birthPlace &&
            !row.address && <p class="mt-2 text-stone-600">Chưa có lý lịch.</p>}
        </section>
      )}
      {row && (
        <section class="mt-8">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-xl font-bold">Quá trình tu học</h2>
            {mayEditRecord && (
              <a href={`${here}/tu-hoc`} class={linkBtn}>
                Sửa
              </a>
            )}
          </div>
          {leaderEntries(row).length + doanSinhEntries(row).length === 0 ? (
            <p class="mt-2 text-stone-600">Chưa ghi bậc hoặc trại nào.</p>
          ) : (
            <>
              <EntryList entries={leaderEntries(row)} />
              <EntryList entries={doanSinhEntries(row)} />
            </>
          )}
        </section>
      )}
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
      <ProfileActivities
        data={await profileActivities(u.tx, l.id, activityLimit(c))}
        unitId={u.unitId}
        here={`${list(c)}/${l.id}`}
      />
      {isManager && !own && (
        <div class="mt-8 flex flex-col gap-2 md:flex-row md:items-center">
          {l.status === "active" && (
            <a href={`${here}/nghi`} class={`${btnSecondary} w-full md:w-auto`}>
              Cho nghỉ
            </a>
          )}
          <a href={`${here}/xoa`} class={`${linkBtn} text-red-700`}>
            Xóa hẳn
          </a>
        </div>
      )}
      {own && l.status === "active" && (
        <a href={`/don-vi/${u.unitId}/roi`} class={`${linkBtn} mt-6 -ml-3`}>
          Rời đơn vị
        </a>
      )}
      <a href={`${here}/xuat-ho-so`} class={`${btnOutline} mt-6 w-full md:w-auto`}>
        Xuất hồ sơ
      </a>
      <a href={list(c)} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
}

positions.get("/don-vi/:unit/huynh-truong/:id", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  const naming =
    c.req.query("sua") === "ten" && mayEdit(c, l.id)
      ? { fullName: l.fullName, dharmaName: l.dharmaName ?? "" }
      : undefined;
  return detail(c, l, naming);
});

// Editing a name happens on the leader's page (`?sua=ten`); the old address leads there.
const mayEdit = (c: Ctx, id: number) => mayEditLeader(c.var.unit.roles, id, c.var.unit.leader.id);
const forbidden = (c: Ctx) =>
  c.html(
    <Page c={c} title="Không có quyền" back={list(c)}>
      <p class="mt-3 mb-6 text-stone-700">Bạn chỉ xem và sửa được hồ sơ của chính mình.</p>
    </Page>,
    403,
  );

positions.get("/don-vi/:unit/huynh-truong/:id/sua", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  if (!mayEdit(c, l.id)) return forbidden(c);
  return c.redirect(`${list(c)}/${l.id}?sua=ten`, 303);
});

positions.post("/don-vi/:unit/huynh-truong/:id/sua", async (c) => {
  const l = await find(c);
  if (!l) return missing(c);
  if (!mayEdit(c, l.id)) return forbidden(c);
  const body = await c.req.parseBody();
  const fullName = clean(body.fullName);
  const dharmaName = clean(body.dharmaName);
  const change = leaderNameChange(fullName, dharmaName);
  if ("error" in change) return detail(c, l, { fullName, dharmaName, error: change.error }, 400);
  await c.var.unit.tx.update(member).set(change.set).where(huynhTruong(l.id));
  return c.redirect(`${list(c)}/${l.id}`, 303);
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
  const current = (await tx.select().from(member).where(huynhTruong(l.id)))[0];
  if (current?.status !== "active")
    return refuse(c, "Huynh trưởng này đã nghỉ, không gán được chức vụ.", here);

  if (body.act !== "go" && body.act !== "gan") return c.redirect(here, 303);
  if (body.act === "go") {
    const ok = await keepsManager(tx, async (t) => {
      if (isAdmin)
        await t.update(account).set({ isAdmin: false }).where(eq(account.memberId, l.id));
      else
        await t
          .delete(position)
          .where(and(eq(position.memberId, l.id), eq(position.kind, kind as Kind)));
    });
    return ok ? c.redirect(here, 303) : refuse(c, LAST_MANAGER, here);
  }

  if (l.id === u.leader.id && !u.roles.canGrantKeyRoles)
    return refuse(c, "Bạn không tự gán chức vụ hoặc quyền này cho chính mình được.", here);
  if (isAdmin) await tx.update(account).set({ isAdmin: true }).where(eq(account.memberId, l.id));
  else {
    if (SINGLE.includes(kind)) {
      const holder = (
        await tx
          .select({ name: member.fullName })
          .from(position)
          .innerJoin(member, eq(member.id, position.memberId))
          .where(and(eq(position.kind, kind as Kind)))
      )[0];
      if (
        holder &&
        !(
          await tx
            .select()
            .from(position)
            .where(and(eq(position.memberId, l.id), eq(position.kind, kind as Kind)))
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
      .values({ unitId: u.unitId, memberId: l.id, kind: kind as Kind })
      .onConflictDoNothing({
        target: [position.memberId, position.kind],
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
  const troopId = parseId(body.troop);
  if (!role || !act || !troopId) return c.redirect(here, 303);
  const tx = u.tx;
  await tx.execute(sql`select id from unit for update`); // holders, the 2-Đoàn-phó count
  const current = (await tx.select().from(member).where(huynhTruong(l.id)))[0];
  if (current?.status !== "active")
    return refuse(c, "Huynh trưởng này đã nghỉ, không gán được chức vụ.", here);
  const t = (await tx.select().from(troop).where(eq(troop.id, troopId)))[0];
  if (!t) return refuse(c, "Đoàn này không còn nữa.", here);

  const mine = and(eq(position.memberId, l.id), eq(position.troopId, t.id));
  if (act === "go") {
    if (role === "temp")
      await tx
        .delete(troopAssignment)
        .where(and(eq(troopAssignment.memberId, l.id), eq(troopAssignment.troopId, t.id)));
    else await tx.delete(position).where(and(mine, eq(position.kind, role)));
    return c.redirect(here, 303);
  }

  if (l.id === u.leader.id && !u.roles.canGrantKeyRoles)
    return refuse(c, "Bạn không tự gán chức vụ cho chính mình được.", here);
  const inTroop = await tx
    .select({ kind: position.kind, memberId: position.memberId, name: member.fullName })
    .from(position)
    .innerJoin(member, eq(member.id, position.memberId))
    .where(eq(position.troopId, t.id));
  const myKind = inTroop.find((h) => h.memberId === l.id)?.kind;
  const hasTemp = (
    await tx
      .select()
      .from(troopAssignment)
      .where(and(eq(troopAssignment.memberId, l.id), eq(troopAssignment.troopId, t.id)))
  ).length;
  const stay = () => c.redirect(here, 303);

  if (role === "temp") {
    if (myKind || hasTemp)
      return refuse(c, `${l.fullName} đã phụ trách ${t.name}, không cần giao tạm.`, here);
    await tx.insert(troopAssignment).values({ unitId: u.unitId, memberId: l.id, troopId: t.id });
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
    .where(and(eq(troopAssignment.memberId, l.id), eq(troopAssignment.troopId, t.id)));
  await tx.insert(position).values({ unitId: u.unitId, memberId: l.id, kind: role, troopId: t.id });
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
