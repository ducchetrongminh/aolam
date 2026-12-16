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
import { btnPrimary, btnSecondary, Field, input, Layout, linkBtn, PageTitle } from "./layout";
import {
  checkEmail,
  checkNewPassword,
  EMAIL_MAX,
  hashPassword,
  PASSWORD_MAX,
  PASSWORD_MIN,
  verifyPassword,
} from "./password";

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

// Progressive enhancement: lets users toggle password visibility without blocking form submit.
const TOGGLE_PASSWORD = `(function(){document.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest("[data-toggle-password]");if(!b)return;var inp=document.getElementById(b.getAttribute("data-toggle-password"));if(!inp)return;var show=inp.type==="password";inp.type=show?"text":"password";b.setAttribute("aria-pressed",String(show));b.setAttribute("aria-label",show?"Ẩn mật khẩu":"Hiện mật khẩu");b.textContent=show?"Ẩn":"Hiện";});})();`;

const Divider = () => (
  <div class="my-6 flex items-center gap-3 text-sm text-stone-500" aria-hidden="true">
    <span class="h-px flex-1 bg-stone-200" />
    <span>hoặc</span>
    <span class="h-px flex-1 bg-stone-200" />
  </div>
);

const PasswordInput = (p: {
  id: string;
  name: string;
  autocomplete: "current-password" | "new-password";
  enterkeyhint: "next" | "done";
  minlength?: number;
  error?: string;
}) => (
  <div class="relative mt-1 flex items-center">
    <input
      type="password"
      id={p.id}
      name={p.name}
      autocomplete={p.autocomplete}
      enterkeyhint={p.enterkeyhint}
      minlength={p.minlength}
      maxlength={PASSWORD_MAX}
      required
      aria-invalid={p.error ? "true" : undefined}
      class={`${input} mt-0 pr-16 ${p.error ? "border-red-700!" : ""}`}
    />
    <button
      type="button"
      data-toggle-password={p.id}
      aria-pressed="false"
      aria-label="Hiện mật khẩu"
      class="absolute right-1 inline-flex min-h-10 min-w-12 cursor-pointer items-center justify-center rounded-lg px-2.5 text-sm font-semibold text-brand-700 hover:bg-stone-100"
    >
      Hiện
    </button>
  </div>
);

const nextQuery = (next: string) => (next !== "/" ? `?next=${encodeURIComponent(next)}` : "");

function renderLogin(
  c: Ctx,
  opts: {
    next: string;
    email?: string;
    error?: string;
    errors?: { email?: string; password?: string };
    status?: 200 | 400 | 401;
  },
) {
  const inApp = inAppBrowser(c.req.header("user-agent"));
  const url = new URL(c.req.url);
  const q = nextQuery(opts.next);
  const errs = opts.errors ?? {};
  return c.html(
    <Layout title="Đăng nhập" footer>
      <div class="md:max-w-xl">
        <PageTitle>Đăng nhập</PageTitle>
        {opts.error && (
          <p
            role="alert"
            class="mt-5 rounded-2xl border border-red-300 bg-red-50 p-4 text-base text-red-900"
          >
            {opts.error}
          </p>
        )}
        <form method="post" action="/dang-nhap" novalidate class="mt-2">
          <input type="hidden" name="next" value={opts.next} />
          <Field id="email" label="Email" error={errs.email}>
            <input
              type="email"
              id="email"
              name="email"
              value={opts.email ?? ""}
              autocomplete="username"
              spellcheck={false}
              enterkeyhint="next"
              maxlength={EMAIL_MAX}
              required
              aria-invalid={errs.email ? "true" : undefined}
              class={`${input} ${errs.email ? "border-red-700!" : ""}`}
            />
          </Field>
          <Field id="password" label="Mật khẩu" error={errs.password}>
            <PasswordInput
              id="password"
              name="password"
              autocomplete="current-password"
              enterkeyhint="done"
              error={errs.password}
            />
          </Field>
          <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
            Đăng nhập
          </button>
        </form>
        <p class="mt-4 text-base text-stone-700">
          Chưa có tài khoản?{" "}
          <a href={`/dang-ky${q}`} class={linkBtn}>
            Đăng ký tài khoản
          </a>
        </p>
        <Divider />
        {inApp ? (
          <InAppNotice
            kind={inApp}
            chrome={chromeIntent(url)}
            link={`${url.origin}${url.pathname}${url.search}`}
          />
        ) : (
          <a
            href={`/dang-nhap/google?next=${encodeURIComponent(opts.next)}`}
            class={`${btnSecondary} w-full md:w-auto`}
          >
            Đăng nhập bằng Google
          </a>
        )}
      </div>
      <script dangerouslySetInnerHTML={{ __html: TOGGLE_PASSWORD }} />
    </Layout>,
    opts.status ?? 200,
  );
}

function renderRegister(
  c: Ctx,
  opts: {
    next: string;
    email?: string;
    errors?: { email?: string; password?: string; confirm?: string };
    exists?: boolean;
    status?: 200 | 400 | 409;
  },
) {
  const inApp = inAppBrowser(c.req.header("user-agent"));
  const url = new URL(c.req.url);
  const q = nextQuery(opts.next);
  const errs = opts.errors ?? {};
  return c.html(
    <Layout title="Đăng ký tài khoản" footer>
      <div class="md:max-w-xl">
        <PageTitle>Tạo tài khoản</PageTitle>
        <p class="mt-2 text-base text-stone-600">
          Dùng email và mật khẩu để đăng nhập. Thông tin đơn vị, họ tên và pháp danh sẽ khai khi tạo
          hoặc tham gia đơn vị.
        </p>
        {opts.exists && (
          <div
            role="alert"
            class="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-base text-stone-900"
          >
            <p class="font-semibold">Email này đã có tài khoản.</p>
            <a href={`/dang-nhap${q}`} class={`${linkBtn} mt-1 px-0`}>
              Đi tới trang đăng nhập
            </a>
          </div>
        )}
        <form method="post" action="/dang-ky" novalidate class="mt-2">
          <input type="hidden" name="next" value={opts.next} />
          <Field id="email" label="Email" error={errs.email}>
            <input
              type="email"
              id="email"
              name="email"
              value={opts.email ?? ""}
              autocomplete="username"
              spellcheck={false}
              enterkeyhint="next"
              maxlength={EMAIL_MAX}
              required
              aria-invalid={errs.email ? "true" : undefined}
              class={`${input} ${errs.email ? "border-red-700!" : ""}`}
            />
          </Field>
          <Field
            id="password"
            label="Mật khẩu"
            hint={`Ít nhất ${PASSWORD_MIN} ký tự`}
            error={errs.password}
          >
            <PasswordInput
              id="password"
              name="password"
              autocomplete="new-password"
              enterkeyhint="next"
              minlength={PASSWORD_MIN}
              error={errs.password}
            />
          </Field>
          <Field id="password-confirm" label="Nhập lại mật khẩu" error={errs.confirm}>
            <PasswordInput
              id="password-confirm"
              name="password_confirm"
              autocomplete="new-password"
              enterkeyhint="done"
              minlength={PASSWORD_MIN}
              error={errs.confirm}
            />
          </Field>
          <button type="submit" class={`${btnPrimary} mt-6 w-full md:w-auto`}>
            Tạo tài khoản
          </button>
        </form>
        <p class="mt-4 text-base text-stone-700">
          Đã có tài khoản?{" "}
          <a href={`/dang-nhap${q}`} class={linkBtn}>
            Đăng nhập
          </a>
        </p>
        <Divider />
        {inApp ? (
          <InAppNotice
            kind={inApp}
            chrome={chromeIntent(url)}
            link={`${url.origin}${url.pathname}${url.search}`}
          />
        ) : (
          <a
            href={`/dang-nhap/google?next=${encodeURIComponent(opts.next)}`}
            class={`${btnSecondary} w-full md:w-auto`}
          >
            Đăng nhập bằng Google
          </a>
        )}
      </div>
      <script dangerouslySetInnerHTML={{ __html: TOGGLE_PASSWORD }} />
    </Layout>,
    opts.status ?? 200,
  );
}

export const auth = new Hono<AppEnv>();

auth.get("/dang-nhap", (c) => {
  const next = safeNext(c.req.query("next"));
  if (c.var.email) return c.redirect(next === "/" ? "/vao-don-vi" : next);
  return renderLogin(c, { next });
});

auth.post("/dang-nhap", async (c) => {
  const body = await c.req.parseBody();
  const next = safeNext(typeof body.next === "string" ? body.next : undefined);
  const rawEmail = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";

  const em = checkEmail(rawEmail);
  const errors: { email?: string; password?: string } = {};
  if (!em.ok) errors.email = em.error;
  if (!password) errors.password = "Hãy nhập mật khẩu.";
  if (errors.email || errors.password) {
    return renderLogin(c, { next, email: rawEmail.trim(), errors, status: 400 });
  }
  if (!em.ok) return renderLogin(c, { next, email: rawEmail.trim(), errors, status: 400 });

  const stored = await withDb(
    c.var.env.DATABASE_URL,
    async (db) =>
      (await db.execute(sql`select credential_hash(${em.email}) as h`)).rows[0]?.h as string | null,
  );
  const ok = await verifyPassword(password, stored ?? null);
  if (!ok) {
    return renderLogin(c, {
      next,
      email: em.email,
      error: "Email hoặc mật khẩu chưa đúng.",
      status: 401,
    });
  }
  return startSession(c, em.email, next);
});

auth.get("/dang-ky", (c) => {
  const next = safeNext(c.req.query("next"));
  if (c.var.email) return c.redirect(next === "/" ? "/vao-don-vi" : next);
  return renderRegister(c, { next });
});

auth.post("/dang-ky", async (c) => {
  const body = await c.req.parseBody();
  const next = safeNext(typeof body.next === "string" ? body.next : undefined);
  const rawEmail = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";
  const confirm = typeof body.password_confirm === "string" ? body.password_confirm : "";

  const em = checkEmail(rawEmail);
  const pwErr = checkNewPassword(password);
  const errors: { email?: string; password?: string; confirm?: string } = {};
  if (!em.ok) errors.email = em.error;
  if (pwErr) errors.password = pwErr;
  if (!confirm) errors.confirm = "Hãy nhập lại mật khẩu.";
  else if (!pwErr && confirm !== password) errors.confirm = "Mật khẩu nhập lại chưa khớp.";

  if (errors.email || errors.password || errors.confirm || !em.ok) {
    return renderRegister(c, { next, email: rawEmail.trim(), errors, status: 400 });
  }

  const pwHash = await hashPassword(password);
  const created = await withDb(
    c.var.env.DATABASE_URL,
    async (db) =>
      Boolean(
        (await db.execute(sql`select credential_create(${em.email}, ${pwHash}) as ok`)).rows[0]
          ?.ok,
      ),
  );
  if (!created) {
    return renderRegister(c, {
      next,
      email: em.email,
      errors: { email: "Email này đã được đăng ký." },
      exists: true,
      status: 409,
    });
  }
  return startSession(c, em.email, next);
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
