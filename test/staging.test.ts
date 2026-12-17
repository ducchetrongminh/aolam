import { readFileSync } from "node:fs";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { APP_URL, connect, OWNER_URL } from "./helpers";

// Spec 019: staging environment badge, noindex meta, Basic Auth gate, TEST_LOGIN protection,
// and wrangler.jsonc isolation from production.

let owner: pg.Client;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(async () => {
  await owner.query(`delete from session`);
  await owner.end();
});

const call = (path: string, env: Record<string, string>, headers: Record<string, string> = {}) =>
  app.request(`http://localhost${path}`, { headers }, { DATABASE_URL: APP_URL, ...env });

const basic = (userPass: string) => ({ authorization: `Basic ${btoa(userPass)}` });

describe("staging UI indicator and crawler block (spec 019 AC 2)", () => {
  it("shows STAGING badge and noindex meta only when APP_ENV is staging", async () => {
    const stg = await (await call("/", { APP_ENV: "staging" })).text();
    expect(stg).toContain("STAGING");
    expect(stg).toContain('<meta name="robots" content="noindex, nofollow"');

    for (const env of [{ APP_ENV: "production" }, {}] as Record<string, string>[]) {
      const html = await (await call("/", env)).text();
      expect(html).not.toContain(">STAGING<");
      expect(html).not.toContain('name="robots"');
    }
  });
});

describe("staging Basic Auth gate and TEST_LOGIN guard (spec 019 AC 3, 4)", () => {
  const stgAuth = {
    APP_ENV: "staging",
    STAGING_BASIC_AUTH: "team:super-secret",
    TEST_LOGIN: "1",
  };

  it("returns 401 without or with wrong Basic Auth on staging, and 200 with valid creds", async () => {
    const noAuth = await call("/", stgAuth);
    expect(noAuth.status).toBe(401);
    expect(noAuth.headers.get("www-authenticate")).toContain("Basic");
    expect(await noAuth.text()).not.toContain("Áo Lam");

    const bad = await call("/", stgAuth, basic("team:wrong"));
    expect(bad.status).toBe(401);

    const ok = await call("/", stgAuth, basic("team:super-secret"));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain(">STAGING<");
  });

  it("refuses /dang-nhap-thu-nghiem on unprotected staging; allows it with Basic Auth or Cloudflare Access", async () => {
    const unprotected = await call("/dang-nhap-thu-nghiem?email=test@example.com", {
      APP_ENV: "staging",
      TEST_LOGIN: "1",
    });
    expect(unprotected.status).toBe(404);

    const viaBasic = await call(
      "/dang-nhap-thu-nghiem?email=test@example.com",
      stgAuth,
      basic("team:super-secret"),
    );
    expect(viaBasic.status).toBe(302);
    expect(viaBasic.headers.getSetCookie().join(";")).toContain("session=");

    const viaAccess = await call(
      "/dang-nhap-thu-nghiem?email=access@example.com",
      { APP_ENV: "staging", TEST_LOGIN: "1" },
      { "cf-access-jwt-assertion": "eyJhbGciOiJSUzI1NiJ9.fake.sig" },
    );
    expect(viaAccess.status).toBe(302);
    expect(viaAccess.headers.getSetCookie().join(";")).toContain("session=");
  });

  it("ignores STAGING_BASIC_AUTH and blocks TEST_LOGIN on production", async () => {
    const env = {
      APP_ENV: "production",
      STAGING_BASIC_AUTH: "team:super-secret",
      TEST_LOGIN: "1",
    };
    expect((await call("/", env)).status).toBe(200);
    expect((await call("/dang-nhap-thu-nghiem?email=a@example.com", env)).status).toBe(404);
  });
});

describe("wrangler.jsonc staging isolation (spec 019 AC 1)", () => {
  it("defines env.staging separately from production without TEST_LOGIN or HYPERDRIVE_ID collision", () => {
    const raw = readFileSync("wrangler.jsonc", "utf8");
    const nonComment = raw
      .split("\n")
      .filter((l) => !/^\s*\/\//.test(l))
      .join("\n");
    expect(nonComment).not.toContain("TEST_LOGIN");
    const cfg = JSON.parse(nonComment) as {
      env: Record<
        string,
        { name: string; vars?: Record<string, string>; hyperdrive?: { id: string }[] }
      >;
    };
    expect(cfg.env.production?.name).toBe("aolam");
    expect(cfg.env.production?.hyperdrive?.[0]?.id).toBe("HYPERDRIVE_ID");
    expect(cfg.env.staging?.name).toBe("aolam-staging");
    expect(cfg.env.staging?.vars?.APP_ENV).toBe("staging");
    const stgHd = cfg.env.staging?.hyperdrive?.[0]?.id ?? "";
    expect(stgHd).toBe("HYPERDRIVE_STAGING");
    expect(stgHd).not.toContain("HYPERDRIVE_ID");
  });
});
