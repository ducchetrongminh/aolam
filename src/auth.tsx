import { sql } from "drizzle-orm";
import type { Context } from "hono";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { withDb } from "./db/client";
import type { Env } from "./env";
import * as google from "./google";
import { parseId } from "./ids";
import { chromeIntent, InAppNotice, inAppBrowser } from "./in-app";
import { btnPrimary, Layout, PageTitle } from "./layout";
import { isStagingProtected } from "./staging-gate";

export type AppEnv = {
  Bindings: Record<string, unknown>;
  Variables: { env: Env; email?: string; tokenHash?: string };
};
type Ctx = Context<AppEnv>;

const MONTH = 30 * 24 * 3600; // login lasts 30 days from last use (spec 002, AC L6)

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const hash = async (token: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
// 256 random bits; only their SHA-256 is stored (ADR 0008).
export const newToken = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);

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
  const id = parseId(/^\/don-vi\/([^/]+)(?:\/|$)/.exec(new URL(c.req.url).pathname)?.[1]);
  if (!id || c.res.status !== 200) return;
  const old = (getCookie(c, "recent_units") ?? "")
    .split(",")
    .map(parseId)
    .filter((x) => x && x !== id);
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
  // No page to return to: the landing rule (spec 004; `/` is the intro page for everyone).
  const to = safeNext(next);
  return c.redirect(to === "/" ? "/vao-don-vi" : to);
}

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
  const inApp = inAppBrowser(c.req.header("user-agent"));
  const url = new URL(c.req.url);
  return c.html(
    <Layout title="Đăng nhập" footer>
      <div class="md:max-w-xl">
        <PageTitle>Đăng nhập</PageTitle>
        {inApp ? (
          <InAppNotice
            kind={inApp}
            chrome={chromeIntent(url)}
            link={`${url.origin}${url.pathname}${url.search}`}
          />
        ) : (
          <a
            href={`/dang-nhap/google?next=${encodeURIComponent(next)}`}
            class={`${btnPrimary} mt-8 w-full md:w-auto`}
          >
            Đăng nhập bằng Google
          </a>
        )}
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

// Local runs, screenshots, E2E and protected staging only; a 404 anywhere else (ADR 0008, spec 019).
auth.get("/dang-nhap-thu-nghiem", async (c) => {
  const e = c.var.env;
  const email = c.req.query("email");
  if (e.TEST_LOGIN !== "1" || e.APP_ENV === "production" || !email || !isStagingProtected(e, c))
    return c.notFound();
  return startSession(c, email, c.req.query("next"));
});

// `next` lets "Đổi tài khoản" come back to the page the person was on (e.g. a join link).
auth.post("/dang-xuat", async (c) => {
  const body = await c.req.parseBody();
  const token = getCookie(c, "session");
  if (token) {
    const th = await hash(token);
    await withDb(c.var.env.DATABASE_URL, (db) => db.execute(sql`select session_delete(${th})`));
  }
  deleteCookie(c, "session", { path: "/" });
  return c.redirect(safeNext(typeof body.next === "string" ? body.next : undefined));
});
