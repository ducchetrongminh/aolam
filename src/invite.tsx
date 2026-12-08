import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { raw } from "hono/html";
import { z } from "zod";
import { account, allowedEmail, joinRequest, member, unit } from "./db/schema";
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  card,
  Field,
  input,
  Layout,
  linkBtn,
  notice,
  PageTitle,
} from "./layout";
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
        <p class="mt-3 text-stone-600">
          Việc này dành cho Thường vụ và Quản trị viên của đơn vị. Hãy nhờ một trong số họ.
        </p>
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
  w.className = "flex-1 md:flex-none";
  if (!navigator.share) b.className = b.dataset.solo;
  b.addEventListener("click", function () {
    navigator.clipboard.writeText(b.dataset.copy).then(function () { b.textContent = "Đã sao chép"; });
  });
});
document.querySelectorAll("[data-needs-share]").forEach(function (w) {
  var b = w.querySelector("button");
  if (!navigator.share) return;
  w.className = "flex-1 md:flex-none";
  b.addEventListener("click", function () {
    navigator.share({ title: b.dataset.title, url: b.dataset.share }).catch(function () {});
  });
});
</script>`);

async function page(c: Ctx, error?: { text: string; email: string }) {
  const changed = c.req.query("da-doi") === "1";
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
      <div class="max-w-xl">
        {changed && (
          <p role="status" class={`${notice} mt-6 border-brand-100 bg-brand-50`}>
            <b>Đã đổi link.</b> Hãy gửi link mới cho Huynh trưởng.
          </p>
        )}

        <section class={`${card} mt-6`}>
          <h2 class="text-xl font-bold">Gửi link cho Huynh trưởng</h2>
          <p class="mt-1 text-base text-stone-600">
            Người mở link đăng nhập Google, rồi chờ bạn duyệt.
          </p>
          <input
            class={input}
            value={link}
            readonly
            aria-label="Link của đơn vị"
            id="join-link"
            name="link"
          />
          <div class="mt-4 flex gap-3">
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
              <button
                type="button"
                class={`${btnSecondary} w-full md:w-auto`}
                data-copy={link}
                data-solo={`${btnPrimary} w-full md:w-auto`}
              >
                Sao chép
              </button>
            </span>
          </div>
          <a href={`${base}/moi/doi-link`} class={`${linkBtn} mt-2 -ml-3`}>
            Link bị lộ? Đổi link
          </a>
        </section>

        <section class={`${card} mt-6`} id="email">
          <h2 class="text-xl font-bold">Cho vào thẳng</h2>
          <p class="mt-1 text-base text-stone-600">
            Email trong danh sách này vào đơn vị không cần duyệt.
          </p>
          <form method="post" action={`${base}/moi/email#email`} novalidate>
            <div class="md:flex md:items-start md:gap-3">
              <div class="md:flex-1">
                <Field id="email-moi" label="Email Google của Huynh trưởng" error={error?.text}>
                  <input
                    class={
                      error ? input.replace("border-stone-300", "border-2 border-red-700") : input
                    }
                    type="email"
                    name="email"
                    id="email-moi"
                    value={error?.email ?? ""}
                    maxlength={254}
                    placeholder="ten@gmail.com"
                    aria-invalid={error ? "true" : undefined}
                    autofocus={!!error}
                  />
                </Field>
              </div>
              <button type="submit" class={`${btnPrimary} mt-4 w-full md:mt-[3.25rem] md:w-auto`}>
                Thêm
              </button>
            </div>
          </form>
          {emails.length > 0 ? (
            <ul class="mt-4">
              {emails.map((e) => (
                <li class="flex min-h-14 items-center gap-3 border-t border-stone-200">
                  <span class="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{e.email}</span>
                  <form method="post" action={`${base}/moi/email/${e.id}/xoa`}>
                    <button
                      type="submit"
                      class="inline-flex min-h-12 min-w-14 items-center justify-center rounded-xl px-3 text-base font-semibold text-red-700 hover:bg-red-50"
                      aria-label={`Xóa ${e.email}`}
                    >
                      Xóa
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p class="mt-5 text-base text-stone-600">Chưa có email nào.</p>
          )}
        </section>
      </div>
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
  const l = (
    await tx
      .select({ s: member.status })
      .from(account)
      .innerJoin(member, and(eq(member.unitId, account.unitId), eq(member.id, account.memberId)))
      .where(eq(account.email, email))
  )[0];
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
  return c.redirect(`/don-vi/${u.unitId}/moi#email`, 303);
});

invite.post("/don-vi/:unit/moi/email/:id/xoa", async (c) => {
  const id = c.req.param("id");
  // Row-level security limits this to the unit; an id of another unit deletes nothing.
  if (UUID.test(id)) await c.var.unit.tx.delete(allowedEmail).where(eq(allowedEmail.id, id));
  return c.redirect(`/don-vi/${c.var.unit.unitId}/moi#email`, 303);
});

invite.get("/don-vi/:unit/moi/doi-link", (c) => {
  const base = `/don-vi/${c.var.unit.unitId}`;
  return c.html(
    <Layout title="Đổi link" loggedIn>
      <PageTitle eyebrow={c.var.unit.unitName}>Đổi link của đơn vị?</PageTitle>
      <p class="mt-3 text-stone-600">
        Link cũ sẽ không mở được nữa, kể cả với người đã nhận. Yêu cầu đang chờ duyệt và danh sách
        email vẫn giữ nguyên.
      </p>
      <form method="post" action={`${base}/moi/doi-link`}>
        <button type="submit" class={`${btnDanger} mt-6 w-full md:w-auto`}>
          Đổi link
        </button>
      </form>
      <a href={`${base}/moi`} class={`${btnSecondary} mt-3 w-full md:w-auto`}>
        Giữ link cũ
      </a>
    </Layout>,
  );
});

invite.post("/don-vi/:unit/moi/doi-link", async (c) => {
  const token = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  await c.var.unit.tx.update(unit).set({ joinToken: token });
  return c.redirect(`/don-vi/${c.var.unit.unitId}/moi?da-doi=1`, 303);
});
