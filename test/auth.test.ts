import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Google is mocked (plan 002, Testing): the callback gets a faked token response.
const fake = vi.hoisted(() => ({
  claims: { email: "Teo@Example.com", emailVerified: true } as {
    email?: string;
    emailVerified: boolean;
  },
  fail: false,
}));
vi.mock("../src/google", () => ({
  newFlow: () => ({ state: "S", nonce: "N", verifier: "V" }),
  authorizationUrl: async (_e: unknown, redirect: string) =>
    `https://google.test/auth?r=${redirect}`,
  exchange: async () => {
    if (fake.fail) throw new Error("bad state");
    return fake.claims;
  },
}));

import { app } from "../src/app";
import { type AppEnv, recentUnits, requireLogin, sessionMiddleware } from "../src/auth";
import { parseEnv } from "../src/env";
import { APP_URL, connect, OWNER_URL } from "./helpers";

const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
const call = (path: string, init: RequestInit = {}, e: object = env) =>
  app.request(`http://localhost${path}`, init, e);
const cookies = (res: Response) =>
  Object.fromEntries(res.headers.getSetCookie().map((c) => [c.split("=")[0], c] as const));
const cookieHeader = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  fake.fail = false;
  fake.claims = { email: "Teo@Example.com", emailVerified: true };
  await owner.query(`delete from session`);
  await owner.query(`delete from user_credential`);
});

async function login(): Promise<string> {
  const start = await call("/dang-nhap/google?next=/don-vi/x");
  const res = await call("/dang-nhap/google/phan-hoi?code=c&state=S", {
    headers: { cookie: cookieHeader(start) },
  });
  return cookieHeader(res);
}

describe("Google login (L1, L6, L7)", () => {
  it("starts the flow with a short-lived HttpOnly cookie and goes to Google", async () => {
    const res = await call("/dang-nhap/google?next=/don-vi/x");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("https://google.test/auth");
    expect(cookies(res).oauth).toMatch(/HttpOnly.*Secure|Secure.*HttpOnly/i);
    expect(cookies(res).oauth).toContain("Max-Age=600");
  });

  it("callback creates a session, stores only the token's hash, returns to the page asked for", async () => {
    const start = await call("/dang-nhap/google?next=/don-vi/x");
    const res = await call("/dang-nhap/google/phan-hoi?code=c&state=S", {
      headers: { cookie: cookieHeader(start) },
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/don-vi/x");
    const s = cookies(res).session;
    expect(s).toMatch(/HttpOnly/i);
    expect(s).toMatch(/Secure/i);
    expect(s).toMatch(/SameSite=Lax/i);
    expect(s).toContain(`Max-Age=${30 * 24 * 3600}`);
    const token = s.split("=")[1].split(";")[0];
    const { rows } = await owner.query(`select token_hash, email from session`);
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe("teo@example.com");
    expect(rows[0].token_hash).not.toBe(token);
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses an unverified email, a failed check and a missing flow cookie", async () => {
    const start = await call("/dang-nhap/google");
    const headers = { cookie: cookieHeader(start) };
    fake.claims = { email: "a@b.vn", emailVerified: false };
    expect((await call("/dang-nhap/google/phan-hoi?code=c", { headers })).status).toBe(400);
    fake.claims = { emailVerified: true };
    expect((await call("/dang-nhap/google/phan-hoi?code=c", { headers })).status).toBe(400);
    fake.fail = true;
    expect((await call("/dang-nhap/google/phan-hoi?code=c", { headers })).status).toBe(400);
    fake.fail = false;
    expect((await call("/dang-nhap/google/phan-hoi?code=c")).status).toBe(400);
    expect((await owner.query(`select 1 from session`)).rowCount).toBe(0);
  });

  it("only returns to same-site paths", async () => {
    for (const bad of [
      "//evil.test",
      "https://evil.test",
      "/\\evil.test",
      "/\t/evil.test",
      "/\n/evil.test",
    ]) {
      const start = await call(`/dang-nhap/google?next=${encodeURIComponent(bad)}`);
      const res = await call("/dang-nhap/google/phan-hoi?code=c", {
        headers: { cookie: cookieHeader(start) },
      });
      expect(res.headers.get("location"), bad).toBe("/vao-don-vi");
    }
  });

  it("a request with the session is logged in and renews the cookie's 30 days (L6)", async () => {
    const cookie = await login();
    const res = await call("/don-vi-cua-toi", { headers: { cookie } });
    expect(await res.text()).toContain("teo@example.com");
    expect(cookies(res).session).toContain(`Max-Age=${30 * 24 * 3600}`);
  });

  it("an expired session is logged out and its cookie dropped (L6)", async () => {
    const cookie = await login();
    await owner.query(`update session set expires_at = now() - interval '1 minute'`);
    const res = await call("/", { headers: { cookie } });
    expect(await res.text()).toContain("Đăng nhập");
    expect(res.status).toBe(200);
    expect(cookies(res).session).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
  });

  it("logout deletes the session on the server and clears the cookie (L7)", async () => {
    const cookie = await login();
    const res = await call("/dang-xuat", { method: "POST", headers: { cookie } });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect((await owner.query(`select 1 from session`)).rowCount).toBe(0);
    const again = await call("/don-vi-cua-toi", { headers: { cookie } });
    expect(again.status).toBe(302);
    expect(again.headers.get("location")).toContain("/dang-nhap");
  });
});

describe("logout with `next` (Đổi tài khoản)", () => {
  const out = async (next: string) => {
    const cookie = await login();
    const res = await call("/dang-xuat", {
      method: "POST",
      headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ next }),
    });
    expect((await owner.query(`select 1 from session`)).rowCount).toBe(0);
    return res.headers.get("location");
  };

  it("returns to a same-site path after logging out", async () => {
    expect(await out("/tham-gia/abcdefgh1234")).toBe("/tham-gia/abcdefgh1234");
  });

  it("never redirects to another site", async () => {
    for (const bad of [
      "https://evil.example/x",
      "//evil.example",
      "/\\evil.example",
      "javascript:1",
    ])
      expect(await out(bad)).toBe("/");
  });
});

describe("test login (ADR 0008)", () => {
  it("works when TEST_LOGIN=1", async () => {
    const res = await call("/dang-nhap-thu-nghiem?email=Ht@Example.com&next=/don-vi/x");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/don-vi/x");
    expect((await owner.query(`select email from session`)).rows[0].email).toBe("ht@example.com");
  });

  it("is a 404 when not enabled, or in production, and creates nothing", async () => {
    for (const e of [
      { DATABASE_URL: APP_URL },
      { DATABASE_URL: APP_URL, TEST_LOGIN: "0" },
      { DATABASE_URL: APP_URL, TEST_LOGIN: "1", APP_ENV: "production" },
    ]) {
      expect((await call("/dang-nhap-thu-nghiem?email=a@b.vn", {}, e)).status).toBe(404);
    }
    expect((await owner.query(`select 1 from session`)).rowCount).toBe(0);
  });
});

describe("login page", () => {
  const ua = {
    zaloAndroid:
      "Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit Chrome/120 Mobile Safari/537.36 Zalo",
    zaloIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Mobile/15E148 Zalo/23.1",
    chrome: "Mozilla/5.0 (Linux; Android 13) AppleWebKit Chrome/120 Mobile Safari/537.36",
  };
  const page = async (u: string) =>
    (await call("/dang-nhap?next=/don-vi/x", { headers: { "user-agent": u } })).text();

  it("in an in-app browser the Google button is hidden and a warning shows", async () => {
    const a = await page(ua.zaloAndroid);
    expect(a).toContain("Hãy mở link này bằng Chrome");
    expect(a).toContain("Google không cho đăng nhập ngay trong Zalo hay Facebook.");
    expect(a).toContain("Sao chép link");
    expect(a).not.toContain("Đăng nhập bằng Google");
    expect(a).not.toContain("/dang-nhap/google");
    expect(a).toContain(
      "intent://localhost/dang-nhap?next=/don-vi/x#Intent;scheme=http;package=com.android.chrome",
    );
    expect(a).not.toContain("Hãy mở link này bằng Safari");
    const i = await page(ua.zaloIos);
    expect(i).toContain("Hãy mở link này bằng Safari");
    expect(i).not.toContain("Đăng nhập bằng Google");
    expect(i).toContain("Chọn “Mở bằng Safari”");
    expect(i).toContain("Sao chép link");
    expect(i).not.toContain("intent://");
    const fb = await page(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148 [FBAN/FBIOS;FBAV/430]",
    );
    expect(fb).toContain("Hãy mở link này bằng Safari");
  });

  it("a normal browser gets the Google button carrying `next`, and the footer", async () => {
    const p = await page(ua.chrome);
    expect(p).not.toContain("Hãy mở link này bằng");
    expect(p).toContain("Đăng nhập bằng Google");
    expect(p).toContain("/dang-nhap/google?next=%2Fdon-vi%2Fx");
    expect(p).toContain("Ứng dụng cộng đồng, không phải sản phẩm chính thức của Gia Đình Phật Tử.");
    expect(p).not.toContain("Dùng tài khoản Google của bạn");
  });
});

describe("landing page", () => {
  it("offers Google sign-in alongside email registration and login, no marketing line", async () => {
    const h = await (await call("/")).text();
    expect(h).toContain('href="/dang-nhap/google"');
    expect(h).toContain('href="/dang-ky"');
    expect(h).toContain('href="/dang-nhap"');
    expect(h).not.toContain("gọn trên điện thoại");
    expect(h).toContain("Ứng dụng cộng đồng, không phải sản phẩm chính thức");
  });
});

describe("email + password registration and login", () => {
  const postForm = (path: string, fields: Record<string, string>) =>
    call(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields),
    });

  it("renders /dang-ky with proper autofill, accessibility and password toggle attributes", async () => {
    const res = await call("/dang-ky?next=/don-vi/5");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Tạo tài khoản");
    expect(html).toContain('type="email"');
    expect(html).toContain('autocomplete="username"');
    expect(html).toContain('spellcheck="false"');
    expect(html).toContain('autocomplete="new-password"');
    expect(html).toContain('data-toggle-password="password"');
    expect(html).toContain("/dang-nhap/google?next=%2Fdon-vi%2F5");
  });

  it("validates invalid email, short password and mismatched confirmation without echoing passwords", async () => {
    const bad = await postForm("/dang-ky", {
      email: "khong-hop-le",
      password: "123",
      password_confirm: "456",
    });
    expect(bad.status).toBe(400);
    const html = await bad.text();
    expect(html).toContain("Email chưa đúng định dạng.");
    expect(html).toContain("Mật khẩu cần ít nhất 8 ký tự.");
    expect(html).not.toContain('value="123"');
    expect(html).not.toContain('value="456"');

    const mismatch = await postForm("/dang-ky", {
      email: "minh@example.com",
      password: "mat-khau-du-dai",
      password_confirm: "khac-nhau-123",
    });
    expect(mismatch.status).toBe(400);
    expect(await mismatch.text()).toContain("Mật khẩu nhập lại chưa khớp.");
    expect((await owner.query(`select 1 from user_credential`)).rowCount).toBe(0);
  });

  it("registers an account with a salted hash, starts a session and blocks duplicate email", async () => {
    const res = await postForm("/dang-ky", {
      email: "  Cuong@Example.COM ",
      password: "mat-khau-an-toan-123",
      password_confirm: "mat-khau-an-toan-123",
      next: "/don-vi/9",
    });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/don-vi/9");
    expect(cookies(res).session).toMatch(/HttpOnly/i);

    const { rows } = await owner.query(`select email, password_hash from user_credential`);
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe("cuong@example.com");
    expect(rows[0].password_hash).toMatch(/^pbkdf2_sha256\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(rows[0].password_hash).not.toContain("mat-khau-an-toan-123");

    // Duplicate registration (different case) fails with 409 and keeps the original hash.
    const dup = await postForm("/dang-ky", {
      email: "cuong@example.com",
      password: "mat-khau-khac-999",
      password_confirm: "mat-khau-khac-999",
    });
    expect(dup.status).toBe(409);
    expect(await dup.text()).toContain("Email này đã có tài khoản.");
    expect(cookies(dup).session).toBeUndefined();
    const after = await owner.query(`select password_hash from user_credential`);
    expect(after.rows[0].password_hash).toBe(rows[0].password_hash);
  });

  it("logs in with email + password and rejects wrong password or unknown email uniformly", async () => {
    await postForm("/dang-ky", {
      email: "lan@example.com",
      password: "mat-khau-cua-lan",
      password_confirm: "mat-khau-cua-lan",
    });
    await owner.query(`delete from session`);

    const wrongPw = await postForm("/dang-nhap", {
      email: "lan@example.com",
      password: "sai-mat-khau",
    });
    expect(wrongPw.status).toBe(401);
    expect(await wrongPw.text()).toContain("Email hoặc mật khẩu chưa đúng.");

    const unknown = await postForm("/dang-nhap", {
      email: "khong-ton-tai@example.com",
      password: "mat-khau-cua-lan",
    });
    expect(unknown.status).toBe(401);
    expect(await unknown.text()).toContain("Email hoặc mật khẩu chưa đúng.");
    expect((await owner.query(`select 1 from session`)).rowCount).toBe(0);

    const ok = await postForm("/dang-nhap", {
      email: "LAN@Example.com",
      password: "mat-khau-cua-lan",
      next: "/don-vi/3",
    });
    expect(ok.status).toBe(302);
    expect(ok.headers.get("location")).toBe("/don-vi/3");
    const sessionRow = await owner.query(`select email from session`);
    expect(sessionRow.rows).toEqual([{ email: "lan@example.com" }]);
  });

  it("prevents aolam_app from querying user_credential directly", async () => {
    const appClient = await connect(APP_URL);
    try {
      await expect(appClient.query(`select * from user_credential`)).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await appClient.end();
    }
  });
});

describe("middleware on a scratch app (L1, recent_units)", () => {
  const unit = 11;
  const unit2 = 22;
  const scratch = new Hono<AppEnv>();
  scratch.use(async (c, next) => {
    c.set("env", parseEnv(c.env));
    await next();
  });
  scratch.use(sessionMiddleware);
  scratch.use(recentUnits);
  scratch.use("/don-vi/*", requireLogin);
  scratch.get("/don-vi/:id/", (c) => c.text(`hi ${c.var.email}`));
  const s = (path: string, cookie = "") =>
    scratch.request(`http://localhost${path}`, { headers: { cookie } }, env);

  it("sends a logged-out visitor to login and remembers the page (L1)", async () => {
    const res = await s(`/don-vi/${unit}/?x=1`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `/dang-nhap?next=${encodeURIComponent(`/don-vi/${unit}/?x=1`)}`,
    );
    expect(cookies(res).recent_units).toBeUndefined();
  });

  it("puts opened units first, once each, at most 10", async () => {
    const session = await login();
    let c = session;
    let res = await s(`/don-vi/${unit}/`, c);
    expect(await res.text()).toBe("hi teo@example.com");
    expect(cookies(res).recent_units).toContain(`recent_units=${unit};`);
    c = `${session}; recent_units=${unit}`;
    res = await s(`/don-vi/${unit2}/`, c);
    expect(cookies(res).recent_units).toContain(`recent_units=${unit2}%2C${unit};`);
    c = `${session}; recent_units=${unit2},${unit}`;
    res = await s(`/don-vi/${unit}/`, c);
    expect(cookies(res).recent_units).toContain(`recent_units=${unit}%2C${unit2};`);
    const many = Array.from({ length: 12 }, (_, i) => String(100 + i));
    res = await s(`/don-vi/${unit}/`, `${session}; recent_units=${many.join(",")}`);
    const v = decodeURIComponent(cookies(res).recent_units.split("=")[1].split(";")[0]);
    expect(v.split(",")).toHaveLength(10);
  });
});
