import { and, eq, inArray } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { BRANCH_LABEL } from "./create-unit";
import { member, squad, troop } from "./db/schema";
import { btnPrimary, btnSecondary, Layout, lozenge, notice, PageTitle } from "./layout";
import { CAMPS, LEVELS, levelLabel, levelOnCol } from "./levels";
import { canEditMember, canManageStructure } from "./member-access";
import {
  ageOf,
  ageWarning,
  compareNames,
  formatDate,
  genderWarning,
  matchesQuery,
  needsVowReminder,
  todayVN,
} from "./member-rules";
import { SQUAD_LABEL } from "./squads";
import type { UnitEnv } from "./unit";

type Ctx = Context<UnitEnv>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const base = (c: Ctx) => `/don-vi/${c.var.unit.unitId}`;
const collator = new Intl.Collator("vi");

export const doanSinh = new Hono<UnitEnv>();

export type DoanSinh = typeof member.$inferSelect;
type Troop = typeof troop.$inferSelect;

/** "Thiếu Nữ", "Nam Oanh Vũ", "Thanh Chung" (NQ III.15.4.e): ngành with gender. */
export function branchWithGender(branch: Troop["branch"], gender: string): string {
  const g = gender === "nam" ? "Nam" : gender === "nu" ? "Nữ" : "Chung";
  return branch === "dong" ? `${g} Oanh Vũ` : `${BRANCH_LABEL[branch]} ${g}`;
}

const GENDER_WORD = { nam: "Nam", nu: "Nữ" } as const;

async function findDoanSinh(c: Ctx): Promise<DoanSinh | undefined> {
  const id = c.req.param("id") ?? "";
  if (!UUID.test(id)) return undefined;
  return (
    await c.var.unit.tx
      .select()
      .from(member)
      .where(and(eq(member.id, id), eq(member.kind, "doan_sinh")))
  )[0];
}

const notFound = (c: Ctx) =>
  c.html(
    <Layout title="Không tìm thấy" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Không tìm thấy</PageTitle>
      <p class="mt-3 mb-6 text-stone-700">Không có Đoàn sinh này trong đơn vị.</p>
      <a href={`${base(c)}/doan-sinh`} class={`${btnSecondary} w-full md:w-auto`}>
        Về danh sách Đoàn sinh
      </a>
    </Layout>,
    404,
  );

const RESTING = ["inactive", "transferred"] as const;
const STATUS_LABEL = {
  active: "Đang sinh hoạt",
  inactive: "Đã nghỉ",
  transferred: "Đã chuyển đi",
} as const;

// ---- List ----

doanSinh.get("/don-vi/:unit/doan-sinh", async (c) => {
  const u = c.var.unit;
  const q = (c.req.query("q") ?? "").slice(0, 100);
  const resting = c.req.query("trang-thai") === "da-nghi";
  const today = todayVN();
  const troops = (await u.tx.select().from(troop)).sort((a, b) => collator.compare(a.name, b.name));
  const filter = troops.find((t) => t.id === c.req.query("doan"))?.id ?? "";
  const squads = await u.tx.select().from(squad);
  const all = await u.tx
    .select()
    .from(member)
    .where(
      and(
        eq(member.kind, "doan_sinh"),
        resting ? inArray(member.status, [...RESTING]) : eq(member.status, "active"),
      ),
    );
  const shown = all.filter(
    (m) => (!filter || m.troopId === filter) && matchesQuery(q, m.fullName, m.dharmaName),
  );
  const groups = troops
    .map((t) => {
      const inTroop = shown.filter((m) => m.troopId === t.id);
      const parts = squads
        .filter((s) => s.troopId === t.id)
        .sort((a, b) => collator.compare(a.name, b.name))
        .map((s) => ({
          key: s.id,
          title: `${SQUAD_LABEL[s.kind]} ${s.name}`,
          rows: inTroop.filter((m) => m.squadId === s.id),
        }))
        .concat([{ key: "none", title: "Chưa xếp", rows: inTroop.filter((m) => !m.squadId) }])
        .filter((p) => p.rows.length > 0);
      return { t, n: inTroop.length, parts };
    })
    .filter((g) => g.n > 0);
  const hrefBase = `${base(c)}/doan-sinh`;
  return c.html(
    <Layout title={resting ? "Đã nghỉ / chuyển đi" : "Đoàn sinh"} loggedIn>
      <PageTitle eyebrow={u.unitName}>{resting ? "Đã nghỉ / chuyển đi" : "Đoàn sinh"}</PageTitle>
      <form method="get" action={hrefBase} class="mt-4 flex flex-col gap-3 md:flex-row">
        {resting && <input type="hidden" name="trang-thai" value="da-nghi" />}
        <input
          type="search"
          name="q"
          value={q}
          aria-label="Tìm theo tên hoặc pháp danh"
          placeholder="Tìm theo tên hoặc pháp danh"
          maxlength={100}
          class="block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base md:flex-1"
        />
        {troops.length > 1 && (
          <select
            name="doan"
            aria-label="Đoàn"
            class="block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base md:w-56"
          >
            <option value="">Tất cả các Đoàn</option>
            {troops.map((t) => (
              <option value={t.id} selected={t.id === filter}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <button type="submit" class={`${btnSecondary} w-full md:w-auto`}>
          Tìm
        </button>
      </form>
      {groups.length === 0 ? (
        <div class="mt-6">
          <p class="text-lg font-semibold">
            {q || filter
              ? "Không có Đoàn sinh nào khớp."
              : resting
                ? "Chưa có Đoàn sinh nào nghỉ hoặc chuyển đi."
                : "Chưa có Đoàn sinh nào."}
          </p>
        </div>
      ) : (
        groups.map((g) => (
          <section class="mt-8">
            <h2 class="text-xl font-bold">
              {g.t.name} <span class="font-normal text-stone-500">· {g.n}</span>
            </h2>
            {g.parts.map((p) => (
              <div class="mt-3">
                <h3 class="text-base font-semibold text-stone-600">
                  {p.title} · {p.rows.length}
                </h3>
                <ul>
                  {p.rows
                    .sort((a, b) => compareNames(a.fullName, b.fullName))
                    .map((m) => (
                      <li class="border-b border-stone-200">
                        <a
                          href={`${hrefBase}/${m.id}`}
                          class="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-1 py-3 hover:bg-stone-50"
                        >
                          <span class="min-w-0 basis-full md:basis-0 md:flex-1">
                            <span class="block break-words text-lg font-semibold">
                              {m.fullName}
                            </span>
                            {m.dharmaName && (
                              <span class="block break-words text-base text-stone-600">
                                {m.dharmaName}
                              </span>
                            )}
                          </span>
                          {resting && <span class={lozenge}>{STATUS_LABEL[m.status]}</span>}
                          {!resting && needsVowReminder(m, today) && (
                            <span class="rounded-md bg-amber-100 px-2.5 py-1 text-base font-semibold text-amber-900">
                              Đủ 3 tháng, chưa phát nguyện
                            </span>
                          )}
                          {m.currentLevel && (
                            <span class={lozenge}>{levelLabel(m.currentLevel)}</span>
                          )}
                          <span aria-hidden="true" class="text-2xl text-stone-500">
                            ›
                          </span>
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </section>
        ))
      )}
      <div class="mt-8 flex flex-col gap-3 md:flex-row">
        {canManageStructure(u.roles) && !resting && (
          <a href={`${hrefBase}/them`} class={`${btnPrimary} w-full md:w-auto`}>
            Thêm Đoàn sinh
          </a>
        )}
        <a
          href={resting ? hrefBase : `${hrefBase}?trang-thai=da-nghi`}
          class={`${btnSecondary} w-full md:w-auto`}
        >
          {resting ? "Đang sinh hoạt" : "Đã nghỉ / chuyển đi"}
        </a>
      </div>
    </Layout>,
  );
});

// ---- Detail ----

const Row = (p: { label: string; children: unknown }) => (
  <div class="border-b border-stone-200 py-3 md:grid md:grid-cols-[14rem_1fr] md:items-center md:gap-4">
    <dt class="text-base text-stone-600">{p.label}</dt>
    <dd class="text-lg font-semibold">{p.children as never}</dd>
  </div>
);

doanSinh.get("/don-vi/:unit/doan-sinh/:id", async (c) => {
  const m = await findDoanSinh(c);
  if (!m) return notFound(c);
  const tx = c.var.unit.tx;
  const today = todayVN();
  const t = m.troopId
    ? (await tx.select().from(troop).where(eq(troop.id, m.troopId)))[0]
    : undefined;
  const s = m.squadId
    ? (await tx.select().from(squad).where(eq(squad.id, m.squadId)))[0]
    : undefined;
  const gender = m.gender as "nam" | "nu";
  const age = m.birthDate ? ageOf(m.birthDate, today) : undefined;
  const warnings = [
    t && age !== undefined ? ageWarning(t.branch, age) : undefined,
    t && m.gender ? genderWarning(t.gender, gender) : undefined,
  ].filter((w): w is string => !!w);
  const years = (code: (typeof CAMPS)[number]["code"]) =>
    [m[`camp_${code}_year`], m[`camp_${code}_passed`]] as const;
  const levels = LEVELS.map((l) => ({
    l,
    on: m[levelOnCol(l.code)],
    exam: m[`lv_${l.code}_exam_on`],
  }))
    .filter((r) => r.on)
    .sort((a, b) => (a.on ?? "").localeCompare(b.on ?? ""));
  const camps = CAMPS.map((k) => ({ k, year: years(k.code)[0], passed: years(k.code)[1] }))
    .filter((r) => r.year)
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const back = `${base(c)}/doan-sinh${m.status === "active" ? "" : "?trang-thai=da-nghi"}`;
  return c.html(
    <Layout title={m.fullName} loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>{m.fullName}</PageTitle>
      <p class="mt-2 flex flex-wrap gap-2">
        {m.status !== "active" && <span class={lozenge}>{STATUS_LABEL[m.status]}</span>}
        <span class={lozenge}>{m.vowOn ? "Chính thức" : "Chưa phát nguyện"}</span>
      </p>
      {needsVowReminder(m, today) && (
        <p role="status" class={`${notice} mt-4`}>
          Đủ 3 tháng, chưa phát nguyện.
        </p>
      )}
      {warnings.map((w) => (
        <p role="status" class={`${notice} mt-4`}>
          {w}
        </p>
      ))}
      <dl class="mt-6 border-t border-stone-200">
        {m.dharmaName && <Row label="Pháp danh">{m.dharmaName}</Row>}
        <Row label="Ngày sinh">
          {m.birthDate ? formatDate(m.birthDate) : ""} ({age} tuổi)
        </Row>
        <Row label="Giới tính">{GENDER_WORD[gender]}</Row>
        {t && (
          <Row label="Đoàn">
            {t.name} · {branchWithGender(t.branch, m.gender ?? "")}
          </Row>
        )}
        {s && (
          <Row label={SQUAD_LABEL[s.kind]}>
            {s.name}
            {m.squadRole && (
              <span class="font-normal text-stone-600">
                {" "}
                · {m.squadRole === "leader" ? "trưởng" : "phó"}
              </span>
            )}
          </Row>
        )}
        {m.currentLevel && <Row label="Bậc đang học">{levelLabel(m.currentLevel)}</Row>}
        {m.joinedOn && <Row label="Ngày gia nhập">{formatDate(m.joinedOn)}</Row>}
        {m.vowOn && <Row label="Ngày phát nguyện">{formatDate(m.vowOn)}</Row>}
        {m.guardianName && <Row label="Phụ huynh">{m.guardianName}</Row>}
        {m.guardianPhone && (
          <Row label="Điện thoại phụ huynh">
            <a
              href={`tel:${m.guardianPhone.replace(/[^\d+]/g, "")}`}
              class="inline-flex min-h-12 items-center text-brand-700 underline"
            >
              {m.guardianPhone}
            </a>
          </Row>
        )}
      </dl>
      {(levels.length > 0 || camps.length > 0) && (
        <section class="mt-8">
          <h2 class="text-xl font-bold">Quá trình tu học</h2>
          <ul class="mt-2">
            {levels.map((r) => (
              <li class="border-b border-stone-200 py-3">
                <span class="font-semibold">{r.l.label}</span> · lên bậc{" "}
                {r.on ? formatDate(r.on) : ""}
                {r.exam && <span class="text-stone-600"> · trúng cách {formatDate(r.exam)}</span>}
              </li>
            ))}
            {camps.map((r) => (
              <li class="border-b border-stone-200 py-3">
                <span class="font-semibold">Trại {r.k.label}</span> · {r.year}
                <span class="text-stone-600"> · {r.passed ? "trúng cách" : "chưa trúng cách"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div class="mt-8 flex flex-col gap-3 md:flex-row">
        {canEditMember(c.var.unit.roles, m.troopId) && (
          <a href={`${base(c)}/doan-sinh/${m.id}/sua`} class={`${btnPrimary} w-full md:w-auto`}>
            Sửa hồ sơ
          </a>
        )}
        <a href={back} class={`${btnSecondary} w-full md:w-auto`}>
          Quay lại
        </a>
      </div>
    </Layout>,
  );
});
