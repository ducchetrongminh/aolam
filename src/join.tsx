import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { type AppEnv, requireLogin } from "./auth";
import { withDb } from "./db/client";
import { parseId } from "./ids";
import { chromeIntent, InAppNotice, inAppBrowser } from "./in-app";
import {
  btnPrimary,
  btnSecondary,
  Field,
  input,
  Layout,
  linkBtn,
  lozenge,
  notice,
  noticeOk,
  PageTitle,
} from "./layout";

// The join link page (spec 002, "Link đơn vị"). Open to anyone: it shows the unit's name and place
// and, once logged in, the caller's own standing. Everything is read through SQL functions that
// take the session's token hash, so nothing here can look at another person's standing.
type Standing = {
  unit_id: string;
  unit_name: string;
  province_name: string;
  commune_name: string;
  status: "suspended" | "anonymous" | "none" | "allowlisted" | "pending" | "active" | "inactive";
};

const TOKEN = /^[0-9A-Za-z-]{8,64}$/;

async function standing(c: { var: AppEnv["Variables"] }, token: string) {
  if (!TOKEN.test(token)) return undefined;
  const th = c.var.tokenHash ?? null;
  return withDb(
    c.var.env.DATABASE_URL,
    async (db) =>
      (await db.execute(sql`select * from unit_by_token(${token}, ${th})`)).rows[0] as
        | Standing
        | undefined,
  );
}

const Invalid = ({ loggedIn }: { loggedIn: boolean }) => (
  <Layout title="Link không dùng được" loggedIn={loggedIn}>
    <PageTitle>Link không dùng được</PageTitle>
    <p class="mt-3 text-balance text-stone-600">
      Link đã được đổi hoặc không đúng. Hãy xin link mới từ Huynh trưởng trong đơn vị của bạn.
    </p>
    <a href="/" class={`${btnSecondary} mt-6 w-full md:w-auto`}>
      Về trang chính
    </a>
  </Layout>
);

const Head = ({ s }: { s: Standing }) => (
  <>
    <PageTitle eyebrow="Bạn được mời tham gia" plain>
      {s.unit_name}
    </PageTitle>
    <p class="mt-2 text-stone-600">
      {s.commune_name}, {s.province_name}
    </p>
  </>
);

export const join = new Hono<AppEnv>();

join.get("/tham-gia/:token", async (c) => {
  const token = c.req.param("token");
  const s = await standing(c, token);
  if (!s) return c.html(<Invalid loggedIn={!!c.var.email} />, 404);
  const url = new URL(c.req.url);
  const page = (body: unknown) =>
    c.html(
      <Layout title={s.unit_name} loggedIn={!!c.var.email} footer={!c.var.email}>
        <div class="md:max-w-xl">
          <Head s={s} />
          {body as never}
        </div>
      </Layout>,
    );

  switch (s.status) {
    case "suspended":
      // Spec 005: the unit is waiting to be deleted; no new people.
      return c.html(
        <Layout title="Đơn vị tạm ngưng" loggedIn={!!c.var.email}>
          <PageTitle eyebrow="Link mời">Đơn vị tạm ngưng</PageTitle>
          <p class="mt-3 text-lg text-stone-700 md:max-w-xl">
            Đơn vị này đang tạm ngưng nên chưa nhận người mới. Hãy hỏi người gửi link cho bạn.
          </p>
          <a href="/" class={`${btnSecondary} mt-6 w-full md:w-auto`}>
            Về trang chính
          </a>
        </Layout>,
        423,
      );
    case "anonymous": {
      const inApp = inAppBrowser(c.req.header("user-agent"));
      if (inApp)
        return page(
          <InAppNotice
            kind={inApp}
            chrome={chromeIntent(url)}
            link={`${url.origin}${url.pathname}`}
          />,
        );
      return page(
        <a
          href={`/dang-nhap?next=${encodeURIComponent(`/tham-gia/${token}`)}`}
          class={`${btnPrimary} mt-6 w-full md:w-auto`}
        >
          Đăng nhập bằng Google
        </a>,
      );
    }
    case "active":
      return c.redirect(`/don-vi/${s.unit_id}/`);
    case "pending":
      return page(
        <div role="status" class={`${noticeOk} mt-6`}>
          <span class={lozenge}>Đang chờ duyệt</span>
          <p class="mt-3">
            Người quản lý sẽ xem yêu cầu của bạn. Khi được duyệt, đơn vị sẽ hiện trong “Đơn vị của
            tôi”.
          </p>
        </div>,
      );
    case "inactive":
      return page(
        <div role="status" class={`${notice} mt-6`}>
          <p class="text-balance text-lg font-semibold">
            Hồ sơ của bạn đang ở trạng thái “Đã nghỉ”
          </p>
          <p class="mt-1">
            Nhờ người quản lý của đơn vị chuyển bạn về “Đang sinh hoạt”, rồi mở lại link này.
          </p>
        </div>,
      );
    default:
      return page(<JoinForm status={s.status} email={c.var.email ?? ""} token={token} />);
  }
});

function JoinForm(p: {
  status: "none" | "allowlisted";
  email: string;
  token: string;
  full?: string;
  dharma?: string;
  error?: string;
}) {
  return (
    <>
      <p class="mt-6 text-base text-stone-600">
        Tài khoản: <b class="break-all font-semibold text-stone-800">{p.email}</b>
      </p>
      {/* Log out and come back to this very link, to sign in with another Google account. */}
      <form method="post" action="/dang-xuat">
        <input type="hidden" name="next" value={`/tham-gia/${p.token}`} />
        <button type="submit" class={`${linkBtn} -ml-3`}>
          Đổi tài khoản
        </button>
      </form>
      <form method="post" novalidate>
        <Field id="fullName" label="Họ và tên" error={p.error}>
          <input
            class={
              p.error
                ? input.replace("border-stone-300", "border-2 border-red-700 outline-red-700")
                : input
            }
            name="fullName"
            id="fullName"
            value={p.full ?? ""}
            maxlength={200}
            aria-invalid={p.error ? "true" : undefined}
            autofocus={!!p.error}
          />
        </Field>
        <Field
          id="dharmaName"
          label={
            <>
              Pháp danh <span class="font-normal text-stone-500">(không bắt buộc)</span>
            </>
          }
        >
          <input
            class={input}
            name="dharmaName"
            id="dharmaName"
            value={p.dharma ?? ""}
            maxlength={200}
          />
        </Field>
        <p class="mt-4 text-base text-stone-600">
          {p.status === "allowlisted"
            ? "Bạn đã được mời, không cần chờ duyệt."
            : "Người quản lý của đơn vị sẽ duyệt yêu cầu."}
        </p>
        <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
          {p.status === "allowlisted" ? "Vào đơn vị" : "Gửi yêu cầu"}
        </button>
      </form>
    </>
  );
}

join.post("/tham-gia/:token", requireLogin, async (c) => {
  const token = c.req.param("token");
  const body = await c.req.parseBody();
  const full = typeof body.fullName === "string" ? body.fullName.trim().replace(/\s+/g, " ") : "";
  const dharma =
    typeof body.dharmaName === "string" ? body.dharmaName.trim().replace(/\s+/g, " ") : "";
  const s = await standing(c, token);
  if (!s) return c.html(<Invalid loggedIn={!!c.var.email} />, 404);
  if (s.status === "none" || s.status === "allowlisted") {
    if (!full || full.length > 200 || dharma.length > 200)
      return c.html(
        <Layout title={s.unit_name} loggedIn>
          <div class="md:max-w-xl">
            <Head s={s} />
            <JoinForm
              status={s.status}
              email={c.var.email ?? ""}
              token={token}
              full={full}
              dharma={dharma}
              error={
                full.length > 200 || dharma.length > 200
                  ? "Tên quá dài."
                  : "Hãy nhập họ và tên của bạn."
              }
            />
          </div>
        </Layout>,
        400,
      );
    const th = c.var.tokenHash as string;
    await withDb(c.var.env.DATABASE_URL, (db) =>
      db.execute(sql`select join_unit(${token}, ${th}, ${full}, ${dharma}) as r`),
    );
  }
  // Joined, requested, already pending, inactive, already a member: the page shows each state.
  return c.redirect(`/tham-gia/${token}`, 303);
});

join.post("/yeu-cau/:id/huy", requireLogin, async (c) => {
  const id = parseId(c.req.param("id"));
  const th = c.var.tokenHash as string;
  if (id)
    await withDb(c.var.env.DATABASE_URL, (db) =>
      db.execute(sql`select cancel_my_request(${id}, ${th})`),
    );
  return c.redirect("/don-vi-cua-toi", 303);
});
