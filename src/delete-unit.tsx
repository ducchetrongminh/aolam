import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { driveConnection, unit } from "./db/schema";
import { revokeDrive } from "./drive-connect";
import { managersOnly } from "./invite";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  linkBtn,
  notice,
  PageTitle,
} from "./layout";
import { countDoanSinh } from "./member-queries";
import type { UnitEnv } from "./unit";

// "Xóa đơn vị" (spec 002 AC D2, spec 005): managers only, two confirmations (the second types the
// unit's name). A unit with no Đoàn sinh goes at once, everything of it through the foreign keys'
// cascade. A unit with Đoàn sinh waits GRACE_DAYS first (the daily purge deletes it, ADR 0014):
// `request_unit_delete` starts the wait, `cancel_unit_delete` ends it. While it waits `unitGuard`
// lets managers reach only these pages.
export const deleteUnit = new Hono<UnitEnv>();
deleteUnit.use("/don-vi/:unit/xoa", managersOnly);
deleteUnit.use("/don-vi/:unit/xoa/*", managersOnly);

export const GRACE_DAYS = 7;
// How long Neon's history window still holds the data after the delete (PO, 10/12/2026: 6 hours).
// Say nothing about other backups until the weekly backup job exists (its own issue).
const NEON_HOURS = 6;

const same = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

const vnDate = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(d.getTime() + GRACE_DAYS * 86_400_000));

const here = (c: import("hono").Context<UnitEnv>) => `/don-vi/${c.var.unit.unitId}`;

deleteUnit.get("/don-vi/:unit/xoa", async (c) => {
  const u = c.var.unit;
  if (u.deleteRequestedAt) return waitingPage(c, u.deleteRequestedAt);
  const waits = (await countDoanSinh(u.tx)) > 0;
  return c.html(
    <Layout title="Xóa đơn vị?" loggedIn>
      <PageTitle eyebrow={u.unitName}>Xóa đơn vị?</PageTitle>
      <p class="mt-3 text-lg text-stone-700 md:max-w-xl">
        {waits
          ? "Mọi dữ liệu của đơn vị sẽ bị xóa: Huynh trưởng, Đoàn sinh (kể cả đã nghỉ), quá trình tu học, Đoàn, Đội/Chúng/Đàn, danh sách email, yêu cầu tham gia và link mời."
          : "Mọi dữ liệu của đơn vị sẽ mất hẳn: Huynh trưởng, chức vụ, Đoàn, danh sách email, yêu cầu tham gia và link mời. Không khôi phục lại được."}
      </p>
      {waits && (
        <div class={`${notice} mt-5 md:max-w-xl`}>
          <p class="font-semibold">Xóa sau {GRACE_DAYS} ngày</p>
          <p class="mt-1">
            Sau khi bạn xác nhận, đơn vị tạm ngưng {GRACE_DAYS} ngày. Trong lúc đó Thường vụ và Quản
            trị viên bấm Hủy xóa được. Hết {GRACE_DAYS} ngày, dữ liệu mất hẳn, không khôi phục lại
            được trong ứng dụng.
          </p>
          <p class="mt-2 text-base text-stone-600">
            {`Cơ sở dữ liệu còn giữ lịch sử thêm ${NEON_HOURS} giờ sau khi xóa.`}
          </p>
        </div>
      )}
      <p class="mt-4 text-base text-stone-600 md:max-w-xl">Nên xuất dữ liệu trước khi xóa.</p>
      <a href={`${here(c)}/xuat-du-lieu`} class={`${linkBtn} -ml-3`}>
        Xuất dữ liệu đơn vị
      </a>
      <div class="mt-6 flex flex-col gap-3 md:flex-row">
        <a href={`${here(c)}/xoa/xac-nhan`} class={`${btnDanger} w-full md:w-auto`}>
          Tiếp tục xóa
        </a>
        <a href={`${here(c)}/thong-tin`} class={`${btnSecondary} w-full md:w-auto`}>
          Quay lại
        </a>
      </div>
    </Layout>,
  );
});

function waitingPage(c: import("hono").Context<UnitEnv>, since: Date) {
  const u = c.var.unit;
  return c.html(
    <Layout title="Đơn vị đang chờ xóa" loggedIn>
      <PageTitle eyebrow={u.unitName}>Đơn vị đang chờ xóa</PageTitle>
      <div role="status" class={`${notice} mt-5 md:max-w-xl`}>
        <p class="font-semibold">Sẽ xóa hẳn từ ngày {vnDate(since)}</p>
        <p class="mt-1">
          Đến lúc đó mọi dữ liệu của đơn vị mất hẳn. Từ giờ, mọi người trong đơn vị không dùng được
          ứng dụng.
        </p>
      </div>
      <form
        method="post"
        action={`${here(c)}/xoa/huy`}
        class="mt-6 flex flex-col gap-3 md:flex-row"
      >
        <button type="submit" class={`${btnPrimary} w-full md:w-auto`}>
          Hủy xóa
        </button>
      </form>
      <p class="mt-3 text-base text-stone-600 md:max-w-xl">
        Hủy xóa thì đơn vị dùng lại bình thường, dữ liệu còn nguyên.
      </p>
      <p class="mt-6 text-base text-stone-600 md:max-w-xl">Muốn xuất dữ liệu?</p>
      <a href={`${here(c)}/xuat-du-lieu`} class={`${linkBtn} -ml-3`}>
        Xuất dữ liệu đơn vị
      </a>
    </Layout>,
  );
}

async function confirmPage(c: import("hono").Context<UnitEnv>, wrong = false) {
  const u = c.var.unit;
  const waits = (await countDoanSinh(u.tx)) > 0;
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
        {waits && (
          <p class="mt-3 text-base text-stone-600">
            Đơn vị sẽ tạm ngưng ngay và bị xóa sau {GRACE_DAYS} ngày.
          </p>
        )}
        <div class="mt-8 flex flex-col gap-3 md:flex-row">
          <button type="submit" class={`${btnDanger} w-full md:w-auto`}>
            {waits ? `Xóa đơn vị sau ${GRACE_DAYS} ngày` : "Xóa đơn vị"}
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

deleteUnit.get("/don-vi/:unit/xoa/xac-nhan", async (c) =>
  c.var.unit.deleteRequestedAt ? c.redirect(`${here(c)}/xoa`, 303) : await confirmPage(c),
);

deleteUnit.post("/don-vi/:unit/xoa/xac-nhan", async (c) => {
  const u = c.var.unit;
  if (u.deleteRequestedAt) return c.redirect(`${here(c)}/xoa`, 303);
  const typed = same((await c.req.parseBody()).ten);
  if (!typed || typed !== same(u.unitName)) return confirmPage(c, true);
  // The files stay on the unit's Drive; only our access to it ends (spec 013 AC 26). A unit that
  // waits can still cancel: it then finds Drive "lost" and connects again.
  if (await revokeDrive(c)) await u.tx.update(driveConnection).set({ status: "lost" });
  if ((await countDoanSinh(u.tx)) > 0) {
    await u.tx.execute(sql`select request_unit_delete(${u.unitId}::integer)`);
    return c.redirect(`${here(c)}/xoa`, 303);
  }
  await u.tx.delete(unit).where(eq(unit.id, u.unitId));
  return c.redirect("/don-vi-cua-toi?thong-bao=da-xoa", 303);
});

deleteUnit.post("/don-vi/:unit/xoa/huy", async (c) => {
  const u = c.var.unit;
  await u.tx.execute(sql`select cancel_unit_delete(${u.unitId}::integer)`);
  return c.redirect(`${here(c)}/`, 303);
});
