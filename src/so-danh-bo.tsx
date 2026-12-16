import { and, eq } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { POSITION_LABEL, RANK_LABEL } from "./create-unit";
import { account, member, position, squad, troop } from "./db/schema";
import { parseId } from "./ids";
import { btnPrimary, btnSecondary, Layout, lozenge, PageTitle } from "./layout";
import { levelLabel } from "./levels";
import { canManageDirectory } from "./member-access";
import { ageOf, compareNames, formatDate, matchesQuery, STATUS_LABEL, todayVN } from "./member-rules";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";

// Sổ danh bộ (chuyên trách của Thư ký, mọi Huynh trưởng đều xem được):
// - Tab 1: Sổ danh bộ Đoàn sinh (bảng ngang chi tiết đầy đủ cột kèm Mã định danh / Số danh bộ từng em).
// - Tab 2: Sổ danh bộ Huynh trưởng (bảng ngang chi tiết kèm Mã định danh, chức vụ, cấp bậc, liên hệ).

type Ctx = Context<UnitEnv>;
export const soDanhBoRoutes = new Hono<UnitEnv>();

const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const listPath = (c: Ctx) => `${base(c)}/so-danh-bo`;
const collator = new Intl.Collator("vi");
const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");
const GENDER_LABEL = { nam: "Nam", nu: "Nữ" } as const;

soDanhBoRoutes.get("/don-vi/:unit/so-danh-bo", async (c) => {
  const u = c.var.unit;
  const tab = c.req.query("loai") === "huynh-truong" ? "huynh-truong" : "doan-sinh";
  const q = clean(c.req.query("q")).slice(0, 100);
  const troopFilter = parseId(c.req.query("doan"));
  const showResting = c.req.query("trang-thai") === "tat-ca";
  const today = todayVN();
  const canEdit = canManageDirectory(u.roles);

  const troops = (await u.tx.select().from(troop)).sort((a, b) => collator.compare(a.name, b.name));
  const troopById = new Map(troops.map((t) => [t.id, t]));
  const squads = await u.tx.select().from(squad);
  const squadById = new Map(squads.map((s) => [s.id, s]));

  if (tab === "huynh-truong") {
    const allLeaders = await u.tx
      .select({ m: member, email: account.email, isAdmin: account.isAdmin })
      .from(member)
      .leftJoin(account, and(eq(account.unitId, member.unitId), eq(account.memberId, member.id)))
      .where(eq(member.kind, "huynh_truong"));
    const allPos = await u.tx.select().from(position);

    const posText = (memberId: number, isAdmin: boolean | null) => {
      const held = allPos.filter((p) => p.memberId === memberId);
      const parts: string[] = [];
      for (const p of held) {
        if (p.kind === "troop_leader" && p.troopId) {
          parts.push(`Đoàn trưởng · ${troopById.get(p.troopId)?.name ?? ""}`);
        } else if (p.kind === "assistant_troop_leader" && p.troopId) {
          parts.push(`Đoàn phó · ${troopById.get(p.troopId)?.name ?? ""}`);
        } else if (p.kind === "trainee_leader") {
          parts.push(RANK_LABEL.trainee_leader);
        } else if (p.kind in POSITION_LABEL) {
          parts.push(POSITION_LABEL[p.kind as keyof typeof POSITION_LABEL]);
        }
      }
      if (isAdmin && parts.length === 0) parts.push("Quản trị viên");
      return parts.join(", ") || "Huynh trưởng";
    };

    const rows = allLeaders
      .filter((r) => showResting || r.m.status === "active")
      .filter(
        (r) =>
          !q ||
          matchesQuery(q, r.m.fullName, r.m.dharmaName) ||
          (r.m.familyRegisterNo ?? "").toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi")) ||
          (r.email ?? "").toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi")),
      )
      .sort((a, b) => compareNames(a.m.fullName, b.m.fullName));

    return c.html(
      <Layout title="Sổ danh bộ · Huynh trưởng" loggedIn wide>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <PageTitle eyebrow={u.unitName}>Sổ danh bộ</PageTitle>
          {canEdit && (
            <a href={`${base(c)}/moi`} class={`${btnPrimary} whitespace-nowrap`}>
              + Mời Huynh trưởng
            </a>
          )}
        </div>
        <p class="mt-1.5 text-sm text-stone-600">
          Danh sách chi tiết kèm mã định danh (số danh bộ) của từng Đoàn sinh và Huynh trưởng.
        </p>

        <nav aria-label="Phần sổ danh bộ" class="mt-4 flex flex-wrap gap-2">
          <a
            href={listPath(c)}
            class="inline-flex min-h-10 items-center justify-center rounded-full border border-stone-300 bg-white px-4 text-center text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Sổ danh bộ Đoàn sinh
          </a>
          <a
            href={`${listPath(c)}?loai=huynh-truong`}
            aria-current="page"
            class="inline-flex min-h-10 items-center justify-center rounded-full border border-brand-700 bg-brand-100 px-4 text-center text-sm font-semibold text-brand-800"
          >
            Sổ danh bộ Huynh trưởng ({rows.length})
          </a>
        </nav>

        <form method="get" action={listPath(c)} class="mt-3 flex flex-wrap items-center gap-2">
          <input type="hidden" name="loai" value="huynh-truong" />
          <input
            type="search"
            name="q"
            value={q}
            aria-label="Tìm kiếm Huynh trưởng trong sổ danh bộ"
            placeholder="Tìm mã định danh, họ tên, pháp danh, email..."
            class="min-h-10 min-w-56 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 text-base"
          />
          <select
            name="trang-thai"
            aria-label="Trạng thái"
            class="min-h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
          >
            <option value="" selected={!showResting}>
              Đang sinh hoạt
            </option>
            <option value="tat-ca" selected={showResting}>
              Tất cả (gồm đã nghỉ)
            </option>
          </select>
          <button type="submit" class={btnSecondary}>
            Lọc
          </button>
        </form>

        <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table class="w-full min-w-max border-collapse text-left text-base">
            <thead>
              <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                <th class="w-12 px-3 py-3 text-center font-semibold">STT</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Mã định danh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Họ và tên</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Pháp danh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Chức vụ</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Ngày sinh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Ngày gia nhập</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Số BHD</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Email</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Địa chỉ</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                {canEdit && <th class="px-3 py-3 text-right font-semibold">Hồ sơ</th>}
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200">
              {rows.map((r, i) => (
                <tr class="hover:bg-stone-50/70">
                  <td class="px-3 py-2.5 text-center tabular-nums text-stone-500">{i + 1}</td>
                  <td class="px-3 py-2.5 font-mono text-sm font-semibold text-brand-800 whitespace-nowrap">
                    {r.m.familyRegisterNo || "Chưa cấp"}
                  </td>
                  <td class="px-3 py-2.5 font-semibold whitespace-nowrap">
                    <a
                      href={`${base(c)}/huynh-truong/${r.m.id}`}
                      class="text-brand-800 hover:underline"
                    >
                      {r.m.fullName}
                    </a>
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap">{r.m.dharmaName || "—"}</td>
                  <td class="px-3 py-2.5 text-sm text-stone-700">
                    {posText(r.m.id, r.isAdmin)}
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">
                    {r.m.birthDate ? formatDate(r.m.birthDate) : "—"}
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">
                    {r.m.joinedOn ? formatDate(r.m.joinedOn) : "—"}
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap font-mono text-sm">
                    {r.m.bhdRegisterNo || "—"}
                  </td>
                  <td class="px-3 py-2.5 text-sm text-stone-600">{r.email || "—"}</td>
                  <td class="px-3 py-2.5 text-sm text-stone-600">{r.m.address || "—"}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap">
                    <span class={lozenge}>{STATUS_LABEL[r.m.status]}</span>
                  </td>
                  {canEdit && (
                    <td class="px-3 py-2.5 text-right whitespace-nowrap">
                      <a
                        href={`${base(c)}/huynh-truong/${r.m.id}/ly-lich`}
                        class="inline-flex min-h-10 items-center justify-center rounded-lg px-2.5 text-center text-sm font-semibold text-brand-700 hover:bg-brand-50"
                      >
                        Sửa lý lịch
                      </a>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Layout>,
    );
  }

  // Tab 1: Sổ danh bộ Đoàn sinh
  const allStudents = await u.tx.select().from(member).where(eq(member.kind, "doan_sinh"));
  const rows = allStudents
    .filter((m) => showResting || m.status === "active")
    .filter((m) => !troopFilter || m.troopId === troopFilter)
    .filter(
      (m) =>
        !q ||
        matchesQuery(q, m.fullName, m.dharmaName) ||
        (m.familyRegisterNo ?? "").toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi")) ||
        (m.guardianPhone ?? "").includes(q),
    )
    .sort((a, b) => compareNames(a.fullName, b.fullName));

  return c.html(
    <Layout title="Sổ danh bộ · Đoàn sinh" loggedIn wide>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <PageTitle eyebrow={u.unitName}>Sổ danh bộ</PageTitle>
        {canEdit && (
          <a
            href={`${base(c)}/doan-sinh/them${troopFilter ? `?doan=${troopFilter}` : ""}`}
            class={`${btnPrimary} whitespace-nowrap`}
          >
            + Thêm Đoàn sinh
          </a>
        )}
      </div>
      <p class="mt-1.5 text-sm text-stone-600">
        Danh sách chi tiết kèm mã định danh (số danh bộ) của từng Đoàn sinh và trang riêng dành cho
        Huynh trưởng.
      </p>

      <nav aria-label="Phần sổ danh bộ" class="mt-4 flex flex-wrap gap-2">
        <a
          href={listPath(c)}
          aria-current="page"
          class="inline-flex min-h-10 items-center justify-center rounded-full border border-brand-700 bg-brand-100 px-4 text-center text-sm font-semibold text-brand-800"
        >
          Sổ danh bộ Đoàn sinh ({rows.length})
        </a>
        <a
          href={`${listPath(c)}?loai=huynh-truong`}
          class="inline-flex min-h-10 items-center justify-center rounded-full border border-stone-300 bg-white px-4 text-center text-sm font-semibold text-stone-800 hover:bg-stone-50"
        >
          Sổ danh bộ Huynh trưởng
        </a>
      </nav>

      <form method="get" action={listPath(c)} class="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          name="q"
          value={q}
          aria-label="Tìm kiếm Đoàn sinh trong sổ danh bộ"
          placeholder="Tìm mã định danh, họ tên, pháp danh, SĐT phụ huynh..."
          class="min-h-10 min-w-56 flex-1 rounded-xl border border-stone-300 bg-white px-3.5 text-base"
        />
        <select
          name="doan"
          aria-label="Lọc theo Đoàn"
          class="min-h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="">Tất cả các Đoàn</option>
          {troops.map((t) => (
            <option value={t.id} selected={troopFilter === t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          name="trang-thai"
          aria-label="Trạng thái"
          class="min-h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="" selected={!showResting}>
            Đang sinh hoạt
          </option>
          <option value="tat-ca" selected={showResting}>
            Tất cả (gồm đã nghỉ)
          </option>
        </select>
        <button type="submit" class={btnSecondary}>
          Lọc
        </button>
      </form>

      {rows.length === 0 ? (
        <div class="mt-5 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-stone-700">
          <p class="font-semibold">Chưa có Đoàn sinh nào khớp bộ lọc.</p>
        </div>
      ) : (
        <div class="mt-4 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table class="w-full min-w-max border-collapse text-left text-base">
            <thead>
              <tr class="border-b border-stone-200 bg-stone-50 text-sm text-stone-600">
                <th class="w-12 px-3 py-3 text-center font-semibold">STT</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Mã định danh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Họ và tên</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Pháp danh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Ngày sinh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Tuổi</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Giới tính</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Đoàn</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Đội / Chúng / Đàn</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Bậc đang học</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Ngày gia nhập</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Phát nguyện</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Phụ huynh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">SĐT phụ huynh</th>
                <th class="px-3 py-3 font-semibold whitespace-nowrap">Địa chỉ</th>
                {canEdit && <th class="px-3 py-3 text-right font-semibold">Thao tác</th>}
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-200">
              {rows.map((m, i) => {
                const sq = m.squadId ? squadById.get(m.squadId) : undefined;
                return (
                  <tr class="hover:bg-stone-50/70">
                    <td class="px-3 py-2.5 text-center tabular-nums text-stone-500">{i + 1}</td>
                    <td class="px-3 py-2.5 font-mono text-sm font-semibold text-brand-800 whitespace-nowrap">
                      {m.familyRegisterNo || "Chưa cấp"}
                    </td>
                    <td class="px-3 py-2.5 font-semibold whitespace-nowrap">
                      <a
                        href={`${base(c)}/doan-sinh/${m.id}`}
                        class="text-brand-800 hover:underline"
                      >
                        {m.fullName}
                      </a>
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">{m.dharmaName || "—"}</td>
                    <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {m.birthDate ? formatDate(m.birthDate) : "—"}
                    </td>
                    <td class="px-3 py-2.5 text-center tabular-nums">
                      {m.birthDate ? ageOf(m.birthDate, today) : "—"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">
                      {m.gender ? GENDER_LABEL[m.gender] : "—"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">
                      {m.troopId ? (troopById.get(m.troopId)?.name ?? "—") : "—"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">
                      {sq ? `${SQUAD_LABEL[sq.kind]} ${sq.name}` : "Chưa xếp"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">
                      {m.currentLevel ? levelLabel(m.currentLevel) : "—"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {m.joinedOn ? formatDate(m.joinedOn) : "—"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {m.vowOn ? formatDate(m.vowOn) : "—"}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">{m.guardianName || "—"}</td>
                    <td class="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {m.guardianPhone || "—"}
                    </td>
                    <td class="px-3 py-2.5 text-sm text-stone-600">{m.address || "—"}</td>
                    {canEdit && (
                      <td class="px-3 py-2.5 text-right whitespace-nowrap">
                        <a
                          href={`${base(c)}/doan-sinh/${m.id}/sua`}
                          class="inline-flex min-h-10 items-center justify-center rounded-lg px-2.5 text-center text-sm font-semibold text-brand-700 hover:bg-brand-50"
                        >
                          Sửa
                        </a>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Layout>,
  );
});
