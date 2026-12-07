import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { raw } from "hono/html";
import { z } from "zod";
import { allowedEmail, joinRequest, leader, unit } from "./db/schema";
import { btnPrimary, btnSecondary, card, Field, input, Layout, PageTitle } from "./layout";
import type { UnitEnv } from "./unit";

type Ctx = Context<UnitEnv>;
// Requests older than 30 days count as absent even if the daily purge has not run (plan 002).
export const fresh = gt(joinRequest.createdAt, sql`now() - interval '30 days'`);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "Mời Huynh trưởng" (spec 002): the unit's link and the list of emails that join without approval.
// Managers only; checked here for pages and posts alike, on top of the unit guard.
export const managersOnly = createMiddleware<UnitEnv>(async (c, next) => {
  if (!c.var.unit.roles.isManager)
    return c.html(
      <Layout title="Không có quyền" loggedIn>
        <PageTitle>Bạn không có quyền làm việc này</PageTitle>
        <p class="mt-3 text-stone-600">Chỉ người quản lý của đơn vị mới làm được việc này.</p>
        <a href={`/don-vi/${c.var.unit.unitId}/`} class={`${btnSecondary} mt-6 w-full md:w-auto`}>
          Về trang đơn vị
        </a>
      </Layout>,
      403,
    );
  await next();
});

export const invite = new Hono<UnitEnv>();
invite.use("/don-vi/:unit/moi", managersOnly);
invite.use("/don-vi/:unit/moi/*", managersOnly);

// Share and copy need the browser's own APIs; the buttons appear only where they work.
const SCRIPT = raw(`<script>
document.querySelectorAll("[data-needs-copy]").forEach(function (w) {
  var b = w.querySelector("button");
  if (!navigator.clipboard) return;
  w.className = "";
  b.addEventListener("click", function () {
    navigator.clipboard.writeText(b.dataset.copy).then(function () { b.textContent = "Đã sao chép"; });
  });
});
document.querySelectorAll("[data-needs-share]").forEach(function (w) {
  var b = w.querySelector("button");
  if (!navigator.share) return;
  w.className = "";
  b.addEventListener("click", function () {
    navigator.share({ title: b.dataset.title, url: b.dataset.share }).catch(function () {});
  });
});
</script>`);

async function page(c: Ctx, error?: { text: string; email: string }) {
  const u = c.var.unit;
  const tx = u.tx;
  const token = (await tx.select({ t: unit.joinToken }).from(unit))[0]?.t ?? "";
  const emails = await tx
    .select({ id: allowedEmail.id, email: allowedEmail.email })
    .from(allowedEmail)
    .orderBy(asc(allowedEmail.email));
  const link = `${new URL(c.req.url).origin}/tham-gia/${token}`;
  const base = `/don-vi/${u.unitId}`;
  return c.html(
    <Layout title="Mời Huynh trưởng" loggedIn>
      <PageTitle eyebrow={u.unitName}>Mời Huynh trưởng</PageTitle>

      <section class={`${card} mt-6`}>
        <h2 class="text-xl font-bold">Link của đơn vị</h2>
        <p class="mt-1 text-base text-stone-600">
          Gửi link này cho Huynh trưởng. Họ đăng nhập, điền tên rồi gửi yêu cầu; người quản lý
          duyệt.
        </p>
        <input
          class={input}
          value={link}
          readonly
          aria-label="Link của đơn vị"
          id="join-link"
          name="link"
        />
        <div class="mt-4 flex flex-col gap-3 md:flex-row">
          <span class="hidden" data-needs-share>
            <button
              type="button"
              class={`${btnPrimary} w-full md:w-auto`}
              data-share={link}
              data-title={u.unitName}
            >
              Chia sẻ
            </button>
          </span>
          <span class="hidden" data-needs-copy>
            <button type="button" class={`${btnSecondary} w-full md:w-auto`} data-copy={link}>
              Sao chép
            </button>
          </span>
          <a href={`${base}/moi/doi-link`} class={`${btnSecondary} w-full md:w-auto`}>
            Đổi link
          </a>
        </div>
      </section>

      <section class={`${card} mt-6`}>
        <h2 class="text-xl font-bold">Email vào thẳng</h2>
        <p class="mt-1 text-base text-stone-600">
          Huynh trưởng có email trong danh sách này vào thẳng đơn vị, không cần duyệt.
        </p>
        <form method="post" action={`${base}/moi/email`} novalidate>
          <Field id="email" label="Email (tài khoản Google)" error={error?.text}>
            <input
              class={input}
              type="email"
              name="email"
              id="email"
              value={error?.email ?? ""}
              maxlength={254}
            />
          </Field>
          <button type="submit" class={`${btnPrimary} mt-4 w-full md:w-auto`}>
            Thêm
          </button>
        </form>
        {emails.length > 0 && (
          <ul class="mt-6 divide-y divide-stone-200">
            {emails.map((e) => (
              <li class="flex items-center justify-between gap-3 py-2">
                <span class="break-all">{e.email}</span>
                <form method="post" action={`${base}/moi/email/${e.id}/xoa`}>
                  <button type="submit" class={btnSecondary}>
                    Xóa
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
      {SCRIPT}
    </Layout>,
    error ? 400 : 200,
  );
}

invite.get("/don-vi/:unit/moi", (c) => page(c));

const Email = z.string().trim().toLowerCase().max(254).email();

invite.post("/don-vi/:unit/moi/email", async (c) => {
  const u = c.var.unit;
  const tx = u.tx;
  const body = await c.req.parseBody();
  const typed = typeof body.email === "string" ? body.email.trim() : "";
  const fail = (text: string) => page(c, { text, email: typed });
  const parsed = Email.safeParse(typed);
  if (!parsed.success) return fail("Email chưa đúng dạng, ví dụ ten@gmail.com.");
  const email = parsed.data;
  // Lock the unit so two managers cannot add the same email, or add one that just joined.
  await tx.execute(sql`select id from unit for update`);
  const l = (await tx.select({ s: leader.status }).from(leader).where(eq(leader.email, email)))[0];
  if (l?.s === "active") return fail("Email này đã là Huynh trưởng của đơn vị.");
  if (l)
    return fail(
      "Email này là Huynh trưởng đã nghỉ. Hãy đưa họ về “Đang sinh hoạt” thay vì thêm vào danh sách.",
    );
  if (
    (
      await tx
        .select()
        .from(joinRequest)
        .where(and(eq(joinRequest.email, email), fresh))
    ).length > 0
  )
    return fail(
      "Email này đang có yêu cầu chờ duyệt. Hãy duyệt yêu cầu thay vì thêm vào danh sách.",
    );
  if ((await tx.select().from(allowedEmail).where(eq(allowedEmail.email, email))).length > 0)
    return fail("Email này đã có trong danh sách.");
  await tx.insert(allowedEmail).values({ unitId: u.unitId, email });
  return c.redirect(`/don-vi/${u.unitId}/moi`, 303);
});

invite.post("/don-vi/:unit/moi/email/:id/xoa", async (c) => {
  const id = c.req.param("id");
  // Row-level security limits this to the unit; an id of another unit deletes nothing.
  if (UUID.test(id)) await c.var.unit.tx.delete(allowedEmail).where(eq(allowedEmail.id, id));
  return c.redirect(`/don-vi/${c.var.unit.unitId}/moi`, 303);
});

invite.get("/don-vi/:unit/moi/doi-link", (c) => {
  const base = `/don-vi/${c.var.unit.unitId}`;
  return c.html(
    <Layout title="Đổi link" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Đổi link đơn vị?</PageTitle>
      <p class="mt-3 text-stone-600">
        Link cũ sẽ không dùng được nữa. Yêu cầu đang chờ duyệt và danh sách email vẫn giữ nguyên.
      </p>
      <form method="post" action={`${base}/moi/doi-link`}>
        <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          Đổi link
        </button>
      </form>
      <a href={`${base}/moi`} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Quay lại
      </a>
    </Layout>,
  );
});

invite.post("/don-vi/:unit/moi/doi-link", async (c) => {
  const token = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  await c.var.unit.tx.update(unit).set({ joinToken: token });
  return c.redirect(`/don-vi/${c.var.unit.unitId}/moi`, 303);
});
