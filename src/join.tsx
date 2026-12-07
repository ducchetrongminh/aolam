import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { type AppEnv, requireLogin } from "./auth";
import { withDb } from "./db/client";
import { btnPrimary, Field, input, Layout, notice, PageTitle } from "./layout";

// The join link page (spec 002, "Link đơn vị"). Open to anyone: it shows the unit's name and place
// and, once logged in, the caller's own standing. Everything is read through SQL functions that
// take the session's token hash, so nothing here can look at another person's standing.
type Standing = {
  unit_id: string;
  unit_name: string;
  province_name: string;
  commune_name: string;
  status: "anonymous" | "none" | "allowlisted" | "pending" | "active" | "inactive";
};

const TOKEN = /^[0-9A-Za-z-]{8,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    <p class="mt-3 text-stone-600">
      Link này đã được đổi hoặc không đúng. Hãy xin link mới từ Huynh trưởng của đơn vị.
    </p>
  </Layout>
);

export const join = new Hono<AppEnv>();

join.get("/tham-gia/:token", async (c) => {
  const token = c.req.param("token");
  const s = await standing(c, token);
  if (!s) return c.html(<Invalid loggedIn={!!c.var.email} />, 404);
  const place = `${s.commune_name}, ${s.province_name}`;
  const page = (body: unknown, title = s.unit_name) =>
    c.html(
      <Layout title={title} loggedIn={!!c.var.email}>
        <div class="md:max-w-xl">
          <PageTitle eyebrow="Link đơn vị">{s.unit_name}</PageTitle>
          <p class="mt-2 text-stone-600">{place}</p>
          {body as never}
        </div>
      </Layout>,
    );

  switch (s.status) {
    case "anonymous":
      return page(
        <>
          <p class="mt-6">Đăng nhập để tham gia đơn vị này.</p>
          <a
            href={`/dang-nhap?next=${encodeURIComponent(`/tham-gia/${token}`)}`}
            class={`${btnPrimary} mt-6 w-full md:w-auto`}
          >
            Đăng nhập bằng Google
          </a>
        </>,
      );
    case "active":
      return c.redirect(`/don-vi/${s.unit_id}/`);
    case "pending":
      return page(
        <p role="status" class={`${notice} mt-6`}>
          Yêu cầu của bạn đang chờ duyệt. Khi người quản lý duyệt, đơn vị sẽ hiện trong “Đơn vị của
          tôi”.
        </p>,
      );
    case "inactive":
      return page(
        <p role="status" class={`${notice} mt-6`}>
          Hồ sơ của bạn ở đơn vị này đang ở trạng thái “Đã nghỉ”. Hãy nhờ người quản lý đưa bạn về
          “Đang sinh hoạt”.
        </p>,
      );
    default:
      return page(<JoinForm status={s.status} email={c.var.email ?? ""} />);
  }
});

function JoinForm(p: {
  status: "none" | "allowlisted";
  email: string;
  full?: string;
  dharma?: string;
  error?: string;
}) {
  return (
    <form method="post" class="mt-6" novalidate>
      <p class="text-base text-stone-500">Đăng nhập bằng {p.email}</p>
      <Field id="fullName" label="Họ và tên" error={p.error}>
        <input class={input} name="fullName" id="fullName" value={p.full ?? ""} maxlength={200} />
      </Field>
      <Field id="dharmaName" label="Pháp danh" hint="Không bắt buộc">
        <input
          class={input}
          name="dharmaName"
          id="dharmaName"
          value={p.dharma ?? ""}
          maxlength={200}
        />
      </Field>
      {p.status === "none" && (
        <p class="mt-4 text-base text-stone-600">Người quản lý của đơn vị sẽ duyệt yêu cầu.</p>
      )}
      <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
        {p.status === "allowlisted" ? "Vào đơn vị" : "Gửi yêu cầu tham gia"}
      </button>
    </form>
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
            <PageTitle eyebrow="Link đơn vị">{s.unit_name}</PageTitle>
            <p class="mt-2 text-stone-600">
              {s.commune_name}, {s.province_name}
            </p>
            <JoinForm
              status={s.status}
              email={c.var.email ?? ""}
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
  const id = c.req.param("id");
  const th = c.var.tokenHash as string;
  if (UUID.test(id))
    await withDb(c.var.env.DATABASE_URL, (db) =>
      db.execute(sql`select cancel_my_request(${id}, ${th})`),
    );
  return c.redirect("/don-vi-cua-toi", 303);
});
