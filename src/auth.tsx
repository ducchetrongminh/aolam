import { sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { withDb } from "./db/client";
import type { Env } from "./env";
import * as google from "./google";
import { btnPrimary, card, Layout, notice, PageTitle } from "./layout";

export type AppEnv = {
  Bindings: Record<string, unknown>;
  Variables: { env: Env; email?: string; tokenHash?: string };
};
type Ctx = Context<AppEnv>;

const MONTH = 30 * 24 * 3600; // login lasts 30 days from last use (spec 002, AC L6)

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const hash = async (token: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
// 256 random bits; only their SHA-256 is stored (ADR 0008).
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);

const cookieOpts = (maxAge: number) =>
  ({ path: "/", httpOnly: true, secure: true, sameSite: "Lax", maxAge }) as const;

/** Same-site paths only; anything else (other hosts, `//x`, `/\x`) becomes "/". */
export const safeNext = (n?: string | null) => (n && /^\/(?![/\\])[\x20-\x7e]*$/.test(n) ? n : "/");

/** Reads the session cookie, sets `email`, and renews the cookie's 30 days on every request. */
export const sessionMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, "session");
  if (token) {
    const th = await hash(token);
    const email = await withDb(
      c.var.env.DATABASE_URL,
      async (db) =>
        (await db.execute(sql`select session_email(${th}) as email`)).rows[0]?.email as
          | string
          | null,
    );
    if (email) {
      c.set("email", email);
      c.set("tokenHash", th);
      setCookie(c, "session", token, cookieOpts(MONTH));
    } else deleteCookie(c, "session", { path: "/" });
  }
  await next();
});

/** Sends logged-out visitors to the login page and back afterwards (AC L1). */
export const requireLogin = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.var.email) {
    const u = new URL(c.req.url);
    return c.redirect(`/dang-nhap?next=${encodeURIComponent(u.pathname + u.search)}`);
  }
  await next();
});

/** Remembers the last 10 units opened on this device, newest first (spec 002 landing rule). Grants nothing. */
export const recentUnits = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const id = /^\/don-vi\/([^/]+)(?:\/|$)/.exec(new URL(c.req.url).pathname)?.[1]?.toLowerCase();
  if (!id || !UUID.test(id) || c.res.status !== 200) return;
  const old = (getCookie(c, "recent_units") ?? "")
    .split(",")
    .filter((x) => UUID.test(x) && x !== id);
  setCookie(c, "recent_units", [id, ...old].slice(0, 10).join(","), {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    maxAge: 400 * 24 * 3600,
  });
});

async function startSession(c: Ctx, email: string, next?: string | null) {
  const token = newToken();
  const th = await hash(token);
  await withDb(c.var.env.DATABASE_URL, (db) =>
    db.execute(sql`select session_create(${th}, ${email.toLowerCase()})`),
  );
  setCookie(c, "session", token, cookieOpts(MONTH));
  return c.redirect(safeNext(next));
}

// Zalo, Facebook and other embedded browsers: Google refuses to sign in there (ADR 0008).
const IN_APP = /Zalo|FBAN|FBAV|FB_IAB|Instagram|Messenger|\bLine\/|; wv\)/i;

const Problem = (p: { title: string; children: string }) => (
  <Layout title="Đăng nhập">
    <PageTitle>{p.title}</PageTitle>
    <p class="mt-3 text-stone-600">{p.children}</p>
    <a href="/dang-nhap" class={`${btnPrimary} mt-8 w-full md:w-auto`}>
      Thử đăng nhập lại
    </a>
  </Layout>
);

export const auth = new Hono<AppEnv>();

auth.get("/dang-nhap", (c) => {
  const next = safeNext(c.req.query("next"));
  const ua = c.req.header("user-agent") ?? "";
  const inApp = IN_APP.test(ua);
  const url = new URL(c.req.url);
  const chrome = `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;end`;
  return c.html(
    <Layout title="Đăng nhập">
      <div class="md:max-w-xl">
        <PageTitle>Đăng nhập</PageTitle>
        <p class="mt-3 text-stone-600">Dùng tài khoản Google của bạn để vào đơn vị.</p>
        {inApp && (
          <div class={`${notice} mt-6`}>
            <p class="font-semibold">Bạn đang mở trong ứng dụng khác (Zalo, Facebook…).</p>
            <p class="mt-2">
              Google không cho đăng nhập ở đây. Hãy mở trang này bằng Chrome hoặc Safari: bấm nút ⋯
              (hoặc biểu tượng chia sẻ) ở góc màn hình, rồi chọn “Mở bằng trình duyệt”.
            </p>
            {/Android/i.test(ua) && (
              <a href={chrome} class={`${btnPrimary} mt-4 w-full md:w-auto`}>
                Mở bằng Chrome
              </a>
            )}
          </div>
        )}
        <a
          href={`/dang-nhap/google?next=${encodeURIComponent(next)}`}
          class={`${btnPrimary} mt-8 w-full md:w-auto`}
        >
          Đăng nhập bằng Google
        </a>
      </div>
    </Layout>,
  );
});

// Flow data (state, nonce, PKCE verifier, where to return) rides in a 10-minute cookie.
auth.get("/dang-nhap/google", async (c) => {
  const flow = google.newFlow();
  const redirectUri = new URL("/dang-nhap/google/phan-hoi", c.req.url).href;
  let to: string;
  try {
    to = await google.authorizationUrl(c.var.env, redirectUri, flow);
  } catch {
    return c.html(
      <Problem title="Chưa đăng nhập được">
        Đăng nhập Google chưa sẵn sàng. Vui lòng thử lại sau.
      </Problem>,
      503,
    );
  }
  const next = safeNext(c.req.query("next"));
  setCookie(c, "oauth", JSON.stringify({ ...flow, next }), {
    ...cookieOpts(600),
    path: "/dang-nhap/google/phan-hoi",
  });
  return c.redirect(to);
});

auth.get("/dang-nhap/google/phan-hoi", async (c) => {
  const raw = getCookie(c, "oauth");
  deleteCookie(c, "oauth", { path: "/dang-nhap/google/phan-hoi" });
  const fail = (m: string) => c.html(<Problem title="Chưa đăng nhập được">{m}</Problem>, 400);
  let flow: google.Flow & { next?: string };
  try {
    flow = JSON.parse(raw ?? "");
  } catch {
    return fail("Phiên đăng nhập đã hết hạn. Vui lòng thử lại.");
  }
  let who: Awaited<ReturnType<typeof google.exchange>>;
  try {
    who = await google.exchange(c.var.env, new URL(c.req.url), flow);
  } catch {
    return fail("Google không xác nhận được việc đăng nhập. Vui lòng thử lại.");
  }
  if (!who.email || !who.emailVerified)
    return fail("Email của tài khoản Google này chưa được xác minh.");
  return startSession(c, who.email, flow.next);
});

// Local runs, screenshots and E2E only; a 404 anywhere else, checked on every request (ADR 0008).
auth.get("/dang-nhap-thu-nghiem", async (c) => {
  const e = c.var.env;
  const email = c.req.query("email");
  if (e.TEST_LOGIN !== "1" || e.APP_ENV === "production" || !email) return c.notFound();
  return startSession(c, email, c.req.query("next"));
});

auth.post("/dang-xuat", async (c) => {
  const token = getCookie(c, "session");
  if (token) {
    const th = await hash(token);
    await withDb(c.var.env.DATABASE_URL, (db) => db.execute(sql`select session_delete(${th})`));
  }
  deleteCookie(c, "session", { path: "/" });
  return c.redirect("/");
});
