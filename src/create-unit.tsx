import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { type AppEnv, requireLogin } from "./auth";
import { withDb, withUnit } from "./db/client";
import { commune, leader, position, province, THUONG_VU, troop, unit } from "./db/schema";
import { btnPrimary, btnSecondary, card, Layout, notice, PageTitle } from "./layout";

export const BRANCH_LABEL = { dong: "Đồng", thieu: "Thiếu", thanh: "Thanh" } as const;
export const GENDER_LABEL = { nam: "Nam", nu: "Nữ", chung: "Chung" } as const;
const POSITION_LABEL: Record<(typeof THUONG_VU)[number], string> = {
  unit_head: "Gia trưởng",
  head_leader: "Liên Đoàn trưởng",
  deputy_head_leader: "Liên Đoàn phó",
  secretary: "Thư ký",
  treasurer: "Thủ quỹ",
};

// The six Đoàn the page starts with (spec 002); the page also offers empty rows to add more.
const DEFAULT_TROOPS = [
  ["Oanh Vũ Nam", "dong", "nam"],
  ["Oanh Vũ Nữ", "dong", "nu"],
  ["Thiếu Nam", "thieu", "nam"],
  ["Thiếu Nữ", "thieu", "nu"],
  ["Thanh Nam", "thanh", "nam"],
  ["Thanh Nữ", "thanh", "nu"],
] as const;
const ROWS = 10; // 6 defaults + 4 empty rows

type Row = { name: string; branch: string; gender: string; remove: boolean; role: string };
type Form = {
  commune: string;
  name: string;
  address: string;
  fullName: string;
  dharmaName: string;
  positions: string[];
  terms: boolean;
  rows: Row[];
};
type Errors = Record<string, string>;

const blankForm = (communeCode: string): Form => ({
  commune: communeCode,
  name: "",
  address: "",
  fullName: "",
  dharmaName: "",
  positions: [],
  terms: false,
  rows: Array.from({ length: ROWS }, (_, i) => {
    const d = DEFAULT_TROOPS[i];
    return {
      name: d?.[0] ?? "",
      branch: d?.[1] ?? "",
      gender: d?.[2] ?? "",
      remove: false,
      role: "",
    };
  }),
});

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** Trimmed, inner spaces collapsed; two names are the same when this plus lower case match. */
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

function readForm(body: Record<string, unknown>): Form {
  const pos = body.positions;
  return {
    commune: str(body.commune),
    name: str(body.name),
    address: str(body.address),
    fullName: str(body.fullName),
    dharmaName: str(body.dharmaName),
    positions: (Array.isArray(pos) ? pos : [pos]).filter((p): p is string => typeof p === "string"),
    terms: body.terms === "on",
    rows: Array.from({ length: ROWS }, (_, i) => ({
      name: str(body[`troop_name_${i}`]),
      branch: str(body[`troop_branch_${i}`]),
      gender: str(body[`troop_gender_${i}`]),
      remove: body[`troop_remove_${i}`] === "on",
      role: str(body[`troop_role_${i}`]),
    })),
  };
}

type Valid = {
  name: string;
  address: string;
  fullName: string;
  dharmaName: string | null;
  positions: (typeof THUONG_VU)[number][];
  // `role` is the creator's position in that Đoàn, if any.
  troops: {
    name: string;
    branch: keyof typeof BRANCH_LABEL;
    gender: keyof typeof GENDER_LABEL;
    role: "troop_leader" | "assistant_troop_leader" | null;
  }[];
};

/** Field errors in Vietnamese, keyed by field (AC C2); `valid` only when there are none. */
export function validate(f: Form): { errors: Errors; valid?: Valid } {
  const e: Errors = {};
  const name = clean(f.name);
  const address = clean(f.address);
  const fullName = clean(f.fullName);
  if (!name) e.name = "Hãy nhập tên đơn vị.";
  if (!address) e.address = "Hãy nhập địa chỉ tự viện (số nhà, tên đường).";
  if (!fullName) e.fullName = "Hãy nhập họ và tên của bạn.";
  if (!f.terms) e.terms = "Hãy đồng ý điều khoản dữ liệu để tạo đơn vị.";

  const troops: Valid["troops"] = [];
  const seen = new Map<string, number>();
  let roles = 0;
  f.rows.forEach((r, i) => {
    if (r.remove) return; // removed rows take their position with them
    const tn = clean(r.name);
    if (!tn && !r.branch && !r.gender) return; // an untouched empty row
    if (!tn) e[`troop_${i}`] = "Đoàn này chưa có tên.";
    else if (seen.has(tn.toLowerCase()))
      e[`troop_${i}`] = "Tên Đoàn này bị trùng với một Đoàn khác.";
    else if (!(r.branch in BRANCH_LABEL)) e[`troop_${i}`] = "Hãy chọn ngành của Đoàn này.";
    else if (!(r.gender in GENDER_LABEL)) e[`troop_${i}`] = "Hãy chọn giới tính của Đoàn này.";
    if (tn) seen.set(tn.toLowerCase(), i);
    const role =
      r.role === "truong" ? "troop_leader" : r.role === "pho" ? "assistant_troop_leader" : null;
    if (role) roles++;
    troops.push({ name: tn, branch: r.branch as never, gender: r.gender as never, role });
  });
  if (troops.length === 0) e.troops = "Đơn vị cần có ít nhất một Đoàn.";
  if (roles > 1)
    e.troopRoles =
      "Chỉ chọn được một chức vụ Đoàn cho bạn (Đoàn trưởng hoặc Đoàn phó của một Đoàn).";

  if (Object.keys(e).length > 0) return { errors: e };
  return {
    errors: e,
    valid: {
      name,
      address,
      fullName,
      dharmaName: clean(f.dharmaName) || null,
      positions: THUONG_VU.filter((p) => f.positions.includes(p)),
      troops,
    },
  };
}

class DuplicateTroop extends Error {}

/**
 * Creates the unit, its first Đoàn, its first leader (admin) and the chosen positions in one
 * transaction. With `withUnit`, the only code that sets `app.unit_id` (ADR 0007).
 */
export async function createUnit(url: string, email: string, communeCode: string, v: Valid) {
  const id = crypto.randomUUID();
  const joinToken = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  await withDb(url, (db) =>
    withUnit(db, id, async (tx) => {
      await tx.insert(unit).values({
        id,
        name: v.name,
        commune: communeCode,
        templeAddress: v.address,
        joinToken,
        // The text of the terms is a later spec; the record is kept from now on.
        termsVersion: "draft",
        termsAcceptedAt: new Date(),
        termsAcceptedByEmail: email,
      });
      const me = (
        await tx
          .insert(leader)
          .values({
            unitId: id,
            email,
            fullName: v.fullName,
            dharmaName: v.dharmaName,
            isAdmin: true,
          })
          .returning({ id: leader.id })
      )[0];
      if (!me) throw new Error("leader not created");
      const made = await tx
        .insert(troop)
        .values(
          v.troops.map((t) => ({ unitId: id, name: t.name, branch: t.branch, gender: t.gender })),
        )
        .returning({ id: troop.id });
      const positions = [
        ...v.positions.map((kind) => ({ unitId: id, leaderId: me.id, kind })),
        ...v.troops.flatMap((t, i) =>
          t.role && made[i]
            ? [{ unitId: id, leaderId: me.id, kind: t.role, troopId: made[i].id }]
            : [],
        ),
      ];
      if (positions.length > 0) await tx.insert(position).values(positions);
    }).catch((err) => {
      if (err?.cause?.constraint === "troop_unit_name" || err?.constraint === "troop_unit_name")
        throw new DuplicateTroop();
      throw err;
    }),
  );
  return id;
}

// A text link that is still a 44px+ tap target.
const linkBtn =
  "inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl px-3 text-base font-semibold text-brand-700 underline";
const input =
  "mt-1 block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-4 text-base";
const Field = (p: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: unknown;
}) => (
  <div class="mt-5">
    <label for={p.id} class="block font-semibold">
      {p.label}
      {p.hint && <span class="block text-sm font-normal text-stone-500">{p.hint}</span>}
    </label>
    {p.children as never}
    {p.error && (
      <span role="alert" class="mt-1 block text-base font-normal text-red-700">
        {p.error}
      </span>
    )}
  </div>
);

const Pick = (p: {
  name: string;
  value: string;
  options: Record<string, string>;
  blank?: string;
}) => (
  <select name={p.name} class={input}>
    <option value="" selected={p.value === ""}>
      {p.blank ?? "— chọn —"}
    </option>
    {Object.entries(p.options).map(([k, label]) => (
      <option value={k} selected={p.value === k}>
        {label}
      </option>
    ))}
  </select>
);

type Place = { province: { code: string; name: string }; commune: { code: string; name: string } };
type Existing = { unit_name: string; temple_address: string; created_month: string };

function FormPage(p: { place: Place; existing: Existing[]; form: Form; errors: Errors }) {
  const { form: f, errors: e } = p;
  const hasErrors = Object.keys(e).length > 0;
  return (
    <Layout title="Tạo đơn vị mới" loggedIn>
      <PageTitle eyebrow="Tạo đơn vị mới">{p.place.commune.name}</PageTitle>
      <p class="mt-2 flex flex-wrap items-center text-stone-600">
        {p.place.province.name}
        <a class={linkBtn} href={`/tao-don-vi?tinh=${p.place.province.code}`}>
          Đổi nơi
        </a>
      </p>

      <section class={`${card} mt-6 bg-brand-50`}>
        <p class="font-semibold">
          Đơn vị của bạn đã có? Xin link từ Huynh trưởng của đơn vị thay vì tạo mới.
        </p>
        {p.existing.length > 0 ? (
          <ul class="mt-3 space-y-2 text-base">
            {p.existing.map((u) => (
              <li class="rounded-xl bg-white p-3">
                <span class="font-semibold">{u.unit_name}</span>
                <span class="block text-stone-600">{u.temple_address}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p class="mt-2 text-base text-stone-600">Chưa có đơn vị nào ở phường/xã này.</p>
        )}
      </section>

      {hasErrors && (
        <p role="alert" class={`${notice} mt-6 border-red-300 bg-red-50`}>
          Chưa tạo được đơn vị. Hãy xem các ô báo lỗi bên dưới.
        </p>
      )}
      <form method="post" action="/tao-don-vi" class="mt-2" novalidate>
        <input type="hidden" name="commune" value={f.commune} />
        <Field id="name" label="Tên đơn vị" hint="Ví dụ: GĐPT Chánh Pháp" error={e.name}>
          <input class={input} name="name" id="name" value={f.name} maxlength={200} />
        </Field>
        <Field id="address" label="Địa chỉ tự viện" hint="Số nhà, tên đường" error={e.address}>
          <input
            class={input}
            name="address"
            id="address"
            value={f.address}
            maxlength={300}
            required
          />
        </Field>

        <h2 class="mt-10 text-xl font-bold">Các Đoàn</h2>
        <p class="mt-1 text-base text-stone-600">
          Sửa tên, ngành, giới tính nếu cần. Tick “Bỏ” để bỏ một Đoàn, hoặc điền vào dòng trống để
          thêm. Sau này vẫn thêm, đổi tên, xóa Đoàn được.
        </p>
        {e.troops && (
          <p role="alert" class="mt-2 text-base text-red-700">
            {e.troops}
          </p>
        )}
        {e.troopRoles && (
          <p role="alert" class="mt-2 text-base text-red-700">
            {e.troopRoles}
          </p>
        )}
        {f.rows.map((r, i) => (
          <fieldset class={`${card} mt-3 ${e[`troop_${i}`] ? "border-red-400" : ""}`}>
            <legend class="px-1 text-sm font-semibold text-stone-500">Đoàn {i + 1}</legend>
            <input
              class={input}
              name={`troop_name_${i}`}
              value={r.name}
              maxlength={100}
              aria-label={`Tên Đoàn ${i + 1}`}
              placeholder="Tên Đoàn"
            />
            <div class="grid grid-cols-2 gap-3">
              <Pick
                name={`troop_branch_${i}`}
                value={r.branch}
                options={BRANCH_LABEL}
                blank="Ngành"
              />
              <Pick
                name={`troop_gender_${i}`}
                value={r.gender}
                options={GENDER_LABEL}
                blank="Giới tính"
              />
            </div>
            <Pick
              name={`troop_role_${i}`}
              value={r.role}
              options={{ truong: "Tôi là Đoàn trưởng", pho: "Tôi là Đoàn phó" }}
              blank="Chức vụ của tôi: không"
            />
            <label class="mt-3 flex min-h-12 items-center gap-3 text-base">
              <input type="checkbox" name={`troop_remove_${i}`} checked={r.remove} class="size-6" />
              Bỏ Đoàn này
            </label>
            {e[`troop_${i}`] && (
              <p role="alert" class="text-base text-red-700">
                {e[`troop_${i}`]}
              </p>
            )}
          </fieldset>
        ))}

        <h2 class="mt-10 text-xl font-bold">Về bạn</h2>
        <p class="mt-1 text-base text-stone-600">
          Bạn là Huynh trưởng đầu tiên và là Quản trị viên của đơn vị.
        </p>
        <Field id="fullName" label="Họ và tên" error={e.fullName}>
          <input
            class={input}
            name="fullName"
            id="fullName"
            value={f.fullName}
            maxlength={200}
            required
          />
        </Field>
        <Field id="dharmaName" label="Pháp danh" hint="Không bắt buộc">
          <input
            class={input}
            name="dharmaName"
            id="dharmaName"
            value={f.dharmaName}
            maxlength={200}
          />
        </Field>
        <fieldset class="mt-5">
          <legend class="font-semibold">Chức vụ của bạn trong đơn vị (không bắt buộc)</legend>
          <p class="text-sm text-stone-500">
            Chức vụ Đoàn trưởng, Đoàn phó chọn ngay trong từng Đoàn ở trên. Chức vụ khác do người
            quản lý gán sau.
          </p>
          {THUONG_VU.map((k) => (
            <label class="flex min-h-12 items-center gap-3 text-base">
              <input
                type="checkbox"
                name="positions"
                value={k}
                checked={f.positions.includes(k)}
                class="size-6"
              />
              {POSITION_LABEL[k]}
            </label>
          ))}
        </fieldset>

        <label class="mt-8 flex min-h-12 items-start gap-3 text-base">
          <input type="checkbox" name="terms" checked={f.terms} class="mt-1 size-6 shrink-0" />
          <span>
            Tôi đồng ý điều khoản dữ liệu và thay mặt đơn vị chịu trách nhiệm về dữ liệu nhập vào.
          </span>
        </label>
        <a class={`${linkBtn} -ml-3`} href="/dieu-khoan" target="_blank" rel="noopener">
          Đọc điều khoản dữ liệu
        </a>
        {e.terms && (
          <p role="alert" class="mt-1 text-base text-red-700">
            {e.terms}
          </p>
        )}
        <button type="submit" class={`${btnPrimary} mt-8 w-full md:w-auto`}>
          Tạo đơn vị
        </button>
      </form>
    </Layout>
  );
}

function PickPlace(p: {
  provinces: { code: string; name: string }[];
  province?: { code: string; name: string };
  communes?: { code: string; name: string }[];
}) {
  return (
    <Layout title="Tạo đơn vị mới" loggedIn>
      <PageTitle>Tạo đơn vị mới</PageTitle>
      <p class="mt-2 text-stone-600">
        {p.province
          ? "Chọn phường/xã nơi đơn vị sinh hoạt."
          : "Chọn tỉnh/thành phố nơi đơn vị sinh hoạt."}
      </p>
      <form method="get" action="/tao-don-vi" class="mt-4">
        {p.province ? (
          <>
            <input type="hidden" name="tinh" value={p.province.code} />
            <p class="mt-4 flex flex-wrap items-center text-lg font-semibold">
              {p.province.name}
              <a class={linkBtn} href="/tao-don-vi">
                Đổi
              </a>
            </p>
            <label class="mt-4 block font-semibold">
              Phường / xã
              <select name="xa" class={input}>
                <option value="">— chọn phường/xã —</option>
                {p.communes?.map((c) => (
                  <option value={c.code}>{c.name}</option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <label class="block font-semibold">
            Tỉnh / thành phố
            <select name="tinh" class={input}>
              <option value="">— chọn tỉnh/thành phố —</option>
              {p.provinces.map((x) => (
                <option value={x.code}>{x.name}</option>
              ))}
            </select>
          </label>
        )}
        <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          Tiếp tục
        </button>
      </form>
      <a href="/don-vi-cua-toi" class={`${btnSecondary} mt-4 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>
  );
}

export const createUnitRoutes = new Hono<AppEnv>();
createUnitRoutes.use("/tao-don-vi", requireLogin);
createUnitRoutes.use("/dieu-khoan", requireLogin);

async function placeOf(url: string, code: string): Promise<Place | undefined> {
  return withDb(url, async (db) => {
    const row = (
      await db
        .select({ cc: commune.code, cn: commune.name, pc: province.code, pn: province.name })
        .from(commune)
        .innerJoin(province, eq(province.code, commune.provinceCode))
        .where(eq(commune.code, code))
    )[0];
    return (
      row && { province: { code: row.pc, name: row.pn }, commune: { code: row.cc, name: row.cn } }
    );
  });
}

async function existingIn(url: string, code: string): Promise<Existing[]> {
  return withDb(
    url,
    async (db) =>
      (
        await db.execute(
          sql`select unit_name, temple_address, created_month from units_in_commune(${code})`,
        )
      ).rows as Existing[],
  );
}

createUnitRoutes.get("/tao-don-vi", async (c) => {
  const url = c.var.env.DATABASE_URL;
  const q = c.req.query();
  const code = q.xa ?? "";
  if (code) {
    const place = await placeOf(url, code);
    if (place && place.province.code === q.tinh)
      return c.html(
        <FormPage
          place={place}
          existing={await existingIn(url, code)}
          form={blankForm(code)}
          errors={{}}
        />,
      );
  }
  return withDb(url, async (db) => {
    const provinces = await db.select().from(province).orderBy(province.name);
    const chosen = provinces.find((p) => p.code === q.tinh);
    const communes = chosen
      ? await db
          .select({ code: commune.code, name: commune.name })
          .from(commune)
          .where(eq(commune.provinceCode, chosen.code))
          .orderBy(commune.name)
      : undefined;
    return c.html(<PickPlace provinces={provinces} province={chosen} communes={communes} />);
  });
});

createUnitRoutes.post("/tao-don-vi", async (c) => {
  const url = c.var.env.DATABASE_URL;
  const email = c.var.email as string;
  const form = readForm(await c.req.parseBody({ all: true }));
  const place = await placeOf(url, form.commune);
  if (!place) return c.redirect("/tao-don-vi"); // forged or stale commune: start over
  const { errors, valid } = validate(form);
  const again = async (errs: Errors) =>
    c.html(
      <FormPage
        place={place}
        existing={await existingIn(url, form.commune)}
        form={form}
        errors={errs}
      />,
      400,
    );
  if (!valid) return again(errors);
  try {
    const id = await createUnit(url, email, form.commune, valid);
    return c.redirect(`/don-vi/${id}/`, 303);
  } catch (err) {
    if (err instanceof DuplicateTroop)
      return again({ troops: "Có hai Đoàn trùng tên. Hãy đổi tên một Đoàn." });
    throw err;
  }
});

// Placeholder until the terms spec; the unit already records who accepted which version.
createUnitRoutes.get("/dieu-khoan", (c) =>
  c.html(
    <Layout title="Điều khoản dữ liệu" loggedIn>
      <PageTitle eyebrow="Bản nháp">Điều khoản dữ liệu</PageTitle>
      <p class="mt-4">
        Nội dung điều khoản đang được soạn và chưa có hiệu lực. Khi có bản chính thức, đơn vị sẽ
        được báo để đồng ý lại.
      </p>
      <p class="mt-3 text-base text-stone-600">Phiên bản: bản nháp.</p>
    </Layout>,
  ),
);
