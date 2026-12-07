import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { unit } from "./db/schema";
import { managersOnly } from "./invite";
import { btnDanger, btnSecondary, Field, input, Layout, PageTitle } from "./layout";
import type { UnitEnv } from "./unit";

// "Xóa đơn vị" (spec 002, AC D2): managers only, two confirmations (the second types the unit's
// name). Everything of the unit goes with it through the foreign keys' cascade.
// T11 adds the refusal for a unit that has Đoàn sinh (AC D3) together with the `Member` table.
export const deleteUnit = new Hono<UnitEnv>();
deleteUnit.use("/don-vi/:unit/xoa", managersOnly);
deleteUnit.use("/don-vi/:unit/xoa/*", managersOnly);

const same = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

deleteUnit.get("/don-vi/:unit/xoa", (c) => {
  const u = c.var.unit;
  return c.html(
    <Layout title="Xóa đơn vị?" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xóa đơn vị?</PageTitle>
      <p class="mt-3 text-lg text-stone-700 md:max-w-xl">
        Mọi dữ liệu của đơn vị sẽ mất hẳn: Huynh trưởng, chức vụ, Đoàn, danh sách email, yêu cầu
        tham gia và link mời. Không khôi phục lại được.
      </p>
      <div class="mt-6 flex flex-col gap-3 md:flex-row">
        <a href={`/don-vi/${u.unitId}/xoa/xac-nhan`} class={`${btnDanger} w-full md:w-auto`}>
          Tiếp tục
        </a>
        <a href={`/don-vi/${u.unitId}/thong-tin`} class={`${btnSecondary} w-full md:w-auto`}>
          Quay lại
        </a>
      </div>
    </Layout>,
  );
});

function confirmPage(c: import("hono").Context<UnitEnv>, wrong = false) {
  const u = c.var.unit;
  return c.html(
    <Layout title="Xóa đơn vị" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xóa đơn vị</PageTitle>
      <form
        method="post"
        action={`/don-vi/${u.unitId}/xoa/xac-nhan`}
        novalidate
        class="md:max-w-xl"
      >
        <Field
          id="ten"
          label="Gõ lại tên đơn vị để xóa"
          hint={u.unitName}
          error={wrong ? "Tên chưa khớp. Hãy gõ đúng tên đơn vị." : undefined}
        >
          <input
            class={wrong ? `${input} border-red-700!` : input}
            name="ten"
            id="ten"
            autocomplete="off"
            aria-invalid={wrong ? "true" : undefined}
          />
        </Field>
        <div class="mt-8 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
            Xóa đơn vị
          </button>
          <a href={`/don-vi/${u.unitId}/thong-tin`} class={`${btnSecondary} w-full md:w-auto`}>
            Quay lại
          </a>
        </div>
      </form>
    </Layout>,
    wrong ? 400 : 200,
  );
}

deleteUnit.get("/don-vi/:unit/xoa/xac-nhan", (c) => confirmPage(c));

deleteUnit.post("/don-vi/:unit/xoa/xac-nhan", async (c) => {
  const u = c.var.unit;
  const typed = same((await c.req.parseBody()).ten);
  if (!typed || typed !== same(u.unitName)) return confirmPage(c, true);
  await u.tx.delete(unit).where(eq(unit.id, u.unitId));
  return c.redirect("/don-vi-cua-toi?thong-bao=da-xoa", 303);
});
