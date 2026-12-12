import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { commune, province, registerSequence, unit } from "./db/schema";
import { managersOnly } from "./invite";
import { btnPrimary, btnSecondary, Field, input, Layout, linkBtn, PageTitle } from "./layout";
import {
  countMissingRegisterNos,
  ensureSequence,
  fillAllRegisterNos,
  formatRegisterNo,
  REGISTER_PREFIX_MAX,
  registerFormat,
} from "./register-no";
import type { UnitEnv } from "./unit";
import { cleanIntro, INTRO_MAX, introLength, introOf } from "./unit-home-rules";
import { isWeekday, WEEKDAY_LABEL, type Weekday } from "./week";

const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

export const unitInfo = new Hono<UnitEnv>();
unitInfo.use("/don-vi/:unit/thong-tin", managersOnly);
unitInfo.use("/don-vi/:unit/thong-tin/*", managersOnly);

type Vals = {
  name: string;
  templeName: string;
  address: string;
  weekday: string;
  intro: string;
};
type Errors = Partial<Record<keyof Vals, string>>;

async function form(
  c: import("hono").Context<UnitEnv>,
  vals?: Vals,
  errors: Errors = {},
  status: 200 | 400 = 200,
  seq?: { v: Record<string, string>; e: Record<string, string> },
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
    intro: introOf(row?.intro ?? null),
  };
  const base = `/don-vi/${u.unitId}`;
  const fmt = await registerFormat(u.tx, u.unitId);
  const missing = await countMissingRegisterNos(u.tx);
  const sv = seq?.v ?? {
    prefix: fmt.prefix,
    digits: String(fmt.digits),
    nextNo: String(fmt.nextNo),
  };
  const se = seq?.e ?? {};
  const preview = [0, 1, 2]
    .map((i) => formatRegisterNo(fmt.prefix, fmt.digits, fmt.nextNo + i))
    .join(" · ");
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
        <Field
          id="intro"
          label="Giới thiệu đơn vị"
          hint="Hiện ở đầu trang chủ đơn vị."
          error={errors.intro}
        >
          <textarea
            class={`${cls(errors.intro)} min-h-28 py-3`}
            name="intro"
            id="intro"
            rows={3}
            aria-invalid={errors.intro ? "true" : undefined}
            aria-describedby="intro-count"
          >
            {v.intro}
          </textarea>
          <span id="intro-count" class="mt-1 block text-right text-base text-stone-600">
            <span data-intro-count>{introLength(v.intro)}</span>/{INTRO_MAX}
          </span>
        </Field>
        <script
          // Live character counter; the form works without it (the server counts again).
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=document.getElementById("intro"),c=document.querySelector("[data-intro-count]");if(t&&c)t.addEventListener("input",function(){c.textContent=Array.from(t.value.normalize("NFC")).length;});})();`,
          }}
        />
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
      <section class="mt-10 rounded-2xl border border-stone-200 p-5 md:max-w-xl">
        <h2 class="text-xl font-bold">Số danh bộ Gia đình</h2>
        <p class="mt-1 text-stone-600">
          Tự điền khi Đoàn sinh hoặc Huynh trưởng có ngày phát nguyện. Một dãy số chung cho cả đơn
          vị.
        </p>
        <form method="post" action={`${base}/thong-tin/so-danh-bo`} novalidate>
          <Field id="prefix" label="Tiền tố" error={se.prefix} hint="Ví dụ ĐS-. Có thể để trống.">
            <input
              class={cls(se.prefix)}
              name="prefix"
              id="prefix"
              value={sv.prefix}
              maxlength={REGISTER_PREFIX_MAX}
            />
          </Field>
          <Field
            id="digits"
            label="Số chữ số"
            error={se.digits}
            hint="Từ 1 đến 9. 3 chữ số cho ra 001."
          >
            <input
              class={cls(se.digits)}
              name="digits"
              id="digits"
              inputmode="numeric"
              value={sv.digits}
              maxlength={1}
            />
          </Field>
          <Field id="nextNo" label="Số kế tiếp" error={se.nextNo}>
            <input
              class={cls(se.nextNo)}
              name="nextNo"
              id="nextNo"
              inputmode="numeric"
              value={sv.nextNo}
              maxlength={9}
            />
          </Field>
          <p class="mt-4 text-stone-600">Xem trước (theo cài đặt đã lưu)</p>
          <p class="mt-1 rounded-xl bg-brand-50 p-3 font-mono">{preview}</p>
          <button type="submit" class={`${btnPrimary} mt-4 w-full md:w-auto`}>
            Cập nhật định dạng
          </button>
        </form>
        <hr class="my-5 border-stone-200" />
        {missing > 0 ? (
          <>
            <p>
              <b>{missing} người</b> đã phát nguyện nhưng chưa có số.
            </p>
            <a
              href={`${base}/thong-tin/so-danh-bo/dien`}
              class={`${btnSecondary} mt-3 w-full md:w-auto`}
            >
              Điền số danh bộ cho người chưa có
            </a>
          </>
        ) : (
          <p class="text-stone-600">Mọi người đã phát nguyện đều có số danh bộ.</p>
        )}
      </section>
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
    intro: cleanIntro(body.intro),
  };
  const errors: Errors = {};
  if (!v.name) errors.name = "Hãy nhập tên đơn vị.";
  if (!v.templeName) errors.templeName = "Hãy nhập tên tự viện.";
  if (!v.address) errors.address = "Hãy nhập địa chỉ tự viện.";
  const weekday = Number(v.weekday);
  if (!/^[1-7]$/.test(v.weekday) || !isWeekday(weekday))
    errors.weekday = "Hãy chọn ngày sinh hoạt hằng tuần.";
  if (introLength(v.intro) > INTRO_MAX)
    errors.intro = `Giới thiệu dài quá ${INTRO_MAX} ký tự. Hãy rút ngắn.`;
  if (Object.keys(errors).length > 0) return form(c, v, errors, 400);
  await c.var.unit.tx
    .update(unit)
    .set({
      name: v.name,
      templeName: v.templeName,
      templeAddress: v.address,
      meetingWeekday: weekday,
      intro: v.intro, // '' when emptied: shows nothing, never the default again (ADR 0027)
    })
    .where(eq(unit.id, c.var.unit.unitId));
  return c.redirect(`/don-vi/${c.var.unit.unitId}/thong-tin?da-luu=1`, 303);
});

// Số danh bộ Gia đình (spec 009, 3b): the format, and "fill the empty ones".
unitInfo.post("/don-vi/:unit/thong-tin/so-danh-bo", async (c) => {
  const body = await c.req.parseBody();
  const raw = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
  const v = {
    prefix: raw("prefix").trim(),
    digits: raw("digits").trim(),
    nextNo: raw("nextNo").trim(),
  };
  const e: Record<string, string> = {};
  if (v.prefix.length > REGISTER_PREFIX_MAX) e.prefix = `Dài tối đa ${REGISTER_PREFIX_MAX} ký tự.`;
  if (!/^[1-9]$/.test(v.digits)) e.digits = "Hãy nhập số từ 1 đến 9.";
  if (!/^[0-9]{1,9}$/.test(v.nextNo) || Number(v.nextNo) < 1) e.nextNo = "Hãy nhập số từ 1.";
  if (Object.keys(e).length > 0) return form(c, undefined, {}, 400, { v, e });
  await ensureSequence(c.var.unit.tx, c.var.unit.unitId);
  await c.var.unit.tx
    .update(registerSequence)
    .set({ prefix: v.prefix, digits: Number(v.digits), nextNo: Number(v.nextNo) })
    .where(eq(registerSequence.unitId, c.var.unit.unitId));
  return c.redirect(`/don-vi/${c.var.unit.unitId}/thong-tin?da-luu=1`, 303);
});

unitInfo.get("/don-vi/:unit/thong-tin/so-danh-bo/dien", async (c) => {
  const u = c.var.unit;
  const base = `/don-vi/${u.unitId}/thong-tin`;
  const n = await countMissingRegisterNos(u.tx);
  const fmt = await registerFormat(u.tx, u.unitId);
  return c.html(
    <Layout title="Điền số danh bộ" loggedIn>
      <PageTitle eyebrow={u.unitName}>Điền số danh bộ</PageTitle>
      {n === 0 ? (
        <p class="mt-4 text-stone-700">Mọi người đã phát nguyện đều có số danh bộ.</p>
      ) : (
        <>
          <p role="status" class="mt-4 rounded-2xl bg-amber-50 p-4 md:max-w-xl">
            <b>{n} người</b> sẽ được điền số, bắt đầu từ{" "}
            <b>{formatRegisterNo(fmt.prefix, fmt.digits, fmt.nextNo)}</b>, theo ngày phát nguyện rồi
            mã. Người đã có số hoặc chưa phát nguyện không đổi. Số nhập tay đã có người giữ được bỏ
            qua.
          </p>
          <form method="post" action={`${base}/so-danh-bo/dien`}>
            <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
              Điền số cho {n} người
            </button>
          </form>
        </>
      )}
      <a href={base} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
});

unitInfo.post("/don-vi/:unit/thong-tin/so-danh-bo/dien", async (c) => {
  await fillAllRegisterNos(c.var.unit.tx, c.var.unit.unitId);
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
