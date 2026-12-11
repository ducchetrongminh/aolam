import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { commune, province, unit } from "./db/schema";
import { managersOnly } from "./invite";
import { btnPrimary, btnSecondary, Field, input, Layout, linkBtn, PageTitle } from "./layout";
import type { UnitEnv } from "./unit";
import { isWeekday, WEEKDAY_LABEL, type Weekday } from "./week";

const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

export const unitInfo = new Hono<UnitEnv>();
unitInfo.use("/don-vi/:unit/thong-tin", managersOnly);
unitInfo.use("/don-vi/:unit/thong-tin/*", managersOnly);

type Vals = { name: string; templeName: string; address: string; weekday: string };
type Errors = Partial<Record<keyof Vals, string>>;

async function form(
  c: import("hono").Context<UnitEnv>,
  vals?: Vals,
  errors: Errors = {},
  status: 200 | 400 = 200,
) {
  const u = c.var.unit;
  const row = (await u.tx.select().from(unit))[0];
  const place = row
    ? (
        await u.tx
          .select({ c: commune.name, p: province.name })
          .from(commune)
          .innerJoin(province, eq(province.code, commune.provinceCode))
          .where(eq(commune.code, row.commune))
      )[0]
    : undefined;
  const v = vals ?? {
    name: row?.name ?? "",
    templeName: row?.templeName ?? "",
    address: row?.templeAddress ?? "",
    weekday: String(row?.meetingWeekday ?? 7),
  };
  const base = `/don-vi/${u.unitId}`;
  const cls = (e?: string) => (e ? `${input} border-red-700!` : input);
  return c.html(
    <Layout title="Thông tin đơn vị" loggedIn>
      <PageTitle eyebrow={u.unitName}>Thông tin đơn vị</PageTitle>
      {c.req.query("da-luu") === "1" && status === 200 && (
        <p
          role="status"
          class="mt-4 rounded-2xl border border-brand-600 bg-brand-50 p-4 font-semibold text-brand-800 md:max-w-xl"
        >
          Đã lưu.
        </p>
      )}
      <form method="post" action={`${base}/thong-tin`} novalidate class="md:max-w-xl">
        <Field id="name" label="Tên đơn vị" error={errors.name}>
          <input
            class={cls(errors.name)}
            name="name"
            id="name"
            value={v.name}
            maxlength={200}
            aria-invalid={errors.name ? "true" : undefined}
          />
        </Field>
        <Field id="templeName" label="Tên tự viện" error={errors.templeName}>
          <input
            class={cls(errors.templeName)}
            name="templeName"
            id="templeName"
            value={v.templeName}
            maxlength={200}
            aria-invalid={errors.templeName ? "true" : undefined}
          />
        </Field>
        <Field id="address" label="Địa chỉ tự viện" hint="Số nhà, tên đường" error={errors.address}>
          <input
            class={cls(errors.address)}
            name="address"
            id="address"
            value={v.address}
            maxlength={300}
            aria-invalid={errors.address ? "true" : undefined}
          />
        </Field>
        <Field id="meetingWeekday" label="Ngày sinh hoạt hằng tuần" error={errors.weekday}>
          <select
            class={cls(errors.weekday)}
            name="meetingWeekday"
            id="meetingWeekday"
            aria-invalid={errors.weekday ? "true" : undefined}
          >
            {([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((d) => (
              <option value={String(d)} selected={v.weekday === String(d)}>
                {WEEKDAY_LABEL[d]}
              </option>
            ))}
          </select>
        </Field>
        <div class="mt-5">
          <p class="font-semibold">Phường / xã</p>
          <div class="mt-1 flex min-h-12 items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 pl-4 pr-1">
            <span>
              {place?.c}, {place?.p}
            </span>
            <a class={linkBtn} href={`${base}/thong-tin/noi`} aria-label="Đổi nơi">
              Đổi
            </a>
          </div>
        </div>
        <div class="mt-8 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
            Lưu
          </button>
          <a href={`${base}/`} class={`${btnSecondary} w-full md:w-auto`}>
            Quay lại
          </a>
        </div>
      </form>
      <div class="mt-10 -ml-3 flex flex-col items-start">
        <a href={`${base}/xuat-du-lieu`} class={linkBtn}>
          Xuất dữ liệu đơn vị
        </a>
        <a href={`${base}/xoa`} class={`${linkBtn} text-red-700`}>
          Xóa đơn vị
        </a>
      </div>
    </Layout>,
    status,
  );
}

unitInfo.get("/don-vi/:unit/thong-tin", (c) => form(c));

unitInfo.post("/don-vi/:unit/thong-tin", async (c) => {
  const body = await c.req.parseBody();
  const v = {
    name: clean(body.name).slice(0, 200),
    templeName: clean(body.templeName).slice(0, 200),
    address: clean(body.address).slice(0, 300),
    weekday: clean(body.meetingWeekday),
  };
  const errors: Errors = {};
  if (!v.name) errors.name = "Hãy nhập tên đơn vị.";
  if (!v.templeName) errors.templeName = "Hãy nhập tên tự viện.";
  if (!v.address) errors.address = "Hãy nhập địa chỉ tự viện.";
  const weekday = Number(v.weekday);
  if (!/^[1-7]$/.test(v.weekday) || !isWeekday(weekday))
    errors.weekday = "Hãy chọn ngày sinh hoạt hằng tuần.";
  if (Object.keys(errors).length > 0) return form(c, v, errors, 400);
  await c.var.unit.tx
    .update(unit)
    .set({
      name: v.name,
      templeName: v.templeName,
      templeAddress: v.address,
      meetingWeekday: weekday,
    })
    .where(eq(unit.id, c.var.unit.unitId));
  return c.redirect(`/don-vi/${c.var.unit.unitId}/thong-tin?da-luu=1`, 303);
});

// Changing the place: province first, then commune (the same two steps as creating a unit).
unitInfo.get("/don-vi/:unit/thong-tin/noi", async (c) => {
  const u = c.var.unit;
  const base = `/don-vi/${u.unitId}/thong-tin`;
  const tx = u.tx;
  const provinces = await tx.select().from(province).orderBy(province.name);
  const chosen = provinces.find((p) => p.code === c.req.query("tinh"));
  const communes = chosen
    ? await tx
        .select({ code: commune.code, name: commune.name })
        .from(commune)
        .where(eq(commune.provinceCode, chosen.code))
        .orderBy(commune.name)
    : [];
  return c.html(
    <Layout title="Đổi nơi" loggedIn>
      <PageTitle eyebrow={u.unitName}>Đổi nơi</PageTitle>
      {chosen ? (
        <form method="post" action={`${base}/noi`}>
          <p class="mt-4 flex flex-wrap items-center text-lg font-semibold">
            {chosen.name}
            <a class={linkBtn} href={`${base}/noi`}>
              Đổi
            </a>
          </p>
          <label class="mt-4 block font-semibold">
            Phường / xã
            <select name="xa" class={input}>
              {communes.map((x) => (
                <option value={x.code}>{x.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
            Lưu
          </button>
        </form>
      ) : (
        <form method="get" action={`${base}/noi`}>
          <label class="mt-4 block font-semibold">
            Tỉnh / thành phố
            <select name="tinh" class={input}>
              {provinces.map((x) => (
                <option value={x.code}>{x.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
            Tiếp tục
          </button>
        </form>
      )}
      <a href={base} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
});

unitInfo.post("/don-vi/:unit/thong-tin/noi", async (c) => {
  const u = c.var.unit;
  const code = clean((await c.req.parseBody()).xa);
  const found = (await u.tx.select().from(commune).where(eq(commune.code, code)))[0];
  if (!found) return c.redirect(`/don-vi/${u.unitId}/thong-tin/noi`, 303);
  await u.tx.update(unit).set({ commune: found.code }).where(eq(unit.id, u.unitId));
  return c.redirect(`/don-vi/${u.unitId}/thong-tin`, 303);
});
