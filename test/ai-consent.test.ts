import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AI_GROUPS } from "../src/ai-groups";
import { BASE, CALLBACK, call, FakeAi, loginAs } from "./fake-ai";
import { connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Spec 016 T2: K2 (consent page content and refusal), K1's OAuth side (non-managers refused).
let owner: pg.Client;
let a: number;
let b: number;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await owner.query(`delete from session`);
  await resetUnits(owner);
  a = await seedUnit(owner, "GĐPT Chùa Linh Sơn");
  b = await seedUnit(owner, "GĐPT Chùa Từ Đàm");
  await seedLeader(owner, a, "boss@example.com", { name: "Nguyễn Văn An", admin: true });
  await seedLeader(owner, b, "boss@example.com", { name: "Nguyễn Văn An", admin: true });
  await seedLeader(owner, a, "plain@example.com", { name: "Trần Thị Bình" });
});

describe("authorize page", () => {
  it("sends a logged-out visitor to login and back", async () => {
    const ai = await new FakeAi().register();
    const res = await call(`/oauth/authorize?${await ai.authorizeQuery()}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("/dang-nhap?next=%2Foauth%2Fauthorize%3F");
  });

  it("offers the units where the person is a manager, then shows consent (K2)", async () => {
    const ai = await new FakeAi().register();
    const cookie = await loginAs("boss@example.com");
    const picker = await ai.open(cookie);
    expect(picker.status).toBe(200);
    const html = await picker.text();
    expect(html).toContain("GĐPT Chùa Linh Sơn");
    expect(html).toContain("GĐPT Chùa Từ Đàm");
    const consent = await ai.open(cookie, { unit: String(a) });
    const page = await consent.text();
    for (const must of [
      "Claude",
      "GĐPT Chùa Linh Sơn",
      "Nguyễn Văn An",
      "fake-ai.example",
      "90 ngày",
      "Không đồng ý",
      "Đồng ý kết nối",
    ])
      expect(page).toContain(must);
    expect(page).not.toContain("GĐPT Chùa Từ Đàm");
    expect(consent.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    expect(consent.headers.get("cache-control")).toBe("no-store");
    expect(consent.headers.get("x-frame-options")).toBe("DENY");
  });

  it("skips the picker when there is one unit", async () => {
    await owner.query(`delete from account where unit_id = $1 and email = 'boss@example.com'`, [b]);
    const ai = await new FakeAi().register();
    const page = await (await ai.open(await loginAs("boss@example.com"))).text();
    expect(page).toContain("Đồng ý kết nối");
  });

  it("refuses a person who is not an active Huynh trưởng anywhere, and issues nothing", async () => {
    await owner.query(`update member set status = 'inactive' where full_name = 'Trần Thị Bình'`);
    const ai = await new FakeAi().register();
    const res = await ai.open(await loginAs("plain@example.com"));
    expect(res.status).toBe(403);
    expect(await res.text()).toContain("Huynh trưởng");
    expect((await owner.query(`select 1 from ai_auth_code`)).rowCount).toBe(0);
  });

  it("shows an error page, not a redirect, for an unknown client or address", async () => {
    const ai = await new FakeAi().register();
    const cookie = await loginAs("boss@example.com");
    const bad = await ai.open(cookie, { redirect_uri: "https://evil.example/cb" });
    expect(bad.status).toBe(400);
    expect(bad.headers.get("location")).toBeNull();
    const unknown = await ai.open(cookie, { client_id: "nope" });
    expect(unknown.status).toBe(400);
  });

  it("redirects other request errors back with the AI's state", async () => {
    const ai = await new FakeAi().register();
    const res = await ai.open(await loginAs("boss@example.com"), {
      code_challenge_method: "plain",
    });
    expect(res.status).toBe(302);
    const u = new URL(res.headers.get("location") as string);
    expect(u.origin + u.pathname).toBe(CALLBACK);
    expect(u.searchParams.get("error")).toBe("invalid_request");
    expect(u.searchParams.get("state")).toBe("st1");
  });
});

describe("group choice (ADR 0033)", () => {
  it("lists every group, all off by default, and says phone and address are write-only", async () => {
    const ai = await new FakeAi().register();
    const html = await (
      await ai.open(await loginAs("boss@example.com"), { unit: String(a) })
    ).text();
    for (const g of AI_GROUPS) {
      expect(html).toContain(g.label);
      expect(html).toContain(`name="g_${g.key}"`);
      expect(html).toMatch(new RegExp(`name="g_${g.key}" value="off" checked`));
      expect(html).not.toMatch(new RegExp(`name="g_${g.key}" value="(read|write)" checked`));
    }
    expect(html).toContain("không đọc được");
    expect(html).toContain('id="allow"');
  });

  it("with every group off the server refuses and issues nothing", async () => {
    const ai = await new FakeAi().register();
    const back = await ai.decide(await loginAs("boss@example.com"), a, "allow", {});
    expect(back.status).toBe(400);
    expect(await back.text()).toContain("Chưa bật mục nào");
    expect((await owner.query(`select 1 from ai_auth_code`)).rowCount).toBe(0);
    expect((await owner.query(`select 1 from ai_connection`)).rowCount).toBe(0);
  });

  it("stores exactly the groups chosen; unknown values count as off", async () => {
    const ai = await new FakeAi().register();
    await ai.connect(await loginAs("boss@example.com"), a, {
      members: "read",
      attendance: "write",
      // biome-ignore lint/suspicious/noExplicitAny: a hostile value must be ignored
      assets: "admin" as any,
    });
    const row = (await owner.query(`select scope from ai_connection`)).rows[0];
    expect(row.scope).toEqual({ members: "read", attendance: "write" });
  });
});

describe("consent decision", () => {
  it("Không đồng ý returns access_denied and creates no token (K2)", async () => {
    const ai = await new FakeAi().register();
    const back = await ai.decide(await loginAs("boss@example.com"), a, "deny");
    expect(back.status).toBe(303);
    const u = new URL(back.headers.get("location") as string);
    expect(u.searchParams.get("error")).toBe("access_denied");
    expect(u.searchParams.get("state")).toBe("st1");
    expect((await owner.query(`select 1 from ai_auth_code`)).rowCount).toBe(0);
    expect((await owner.query(`select 1 from ai_connection`)).rowCount).toBe(0);
  });

  it("Đồng ý gives a code that becomes a connection for that unit and grantor", async () => {
    const ai = await new FakeAi().register();
    const tokens = await ai.connect(await loginAs("boss@example.com"), a);
    expect(tokens.access_token).toMatch(/^[0-9a-f]{64}$/);
    const row = (await owner.query(`select unit_id, client_name from ai_connection`)).rows[0];
    expect(row).toEqual({ unit_id: a, client_name: "Claude" });
  });

  it("refuses a post from another origin, without the page's value, or with none", async () => {
    const ai = await new FakeAi().register();
    const cookie = await loginAs("boss@example.com");
    const form = (
      await ai.authorizeQuery({ unit: String(a), csrf: "x", decision: "allow" })
    ).toString();
    const post = (headers: Record<string, string>) =>
      call("/oauth/authorize", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/x-www-form-urlencoded", ...headers },
        body: form,
      });
    expect((await post({ origin: "https://evil.example" })).status).toBe(403);
    expect((await post({})).status).toBe(403);
    expect((await post({ origin: BASE })).status).toBe(403); // no csrf cookie
    expect((await post({ origin: BASE, cookie: `${cookie}; ai_consent=other` })).status).toBe(403);
    expect((await owner.query(`select 1 from ai_auth_code`)).rowCount).toBe(0);
  });

  it("refuses to connect a unit the person does not manage, even with a valid page value", async () => {
    await owner.query(`delete from account where unit_id = $1 and email = 'boss@example.com'`, [b]);
    const ai = await new FakeAi().register();
    const cookie = await loginAs("boss@example.com");
    const back = await ai.decide(cookie, b, "allow");
    expect(back.status).toBeGreaterThanOrEqual(400);
    expect((await owner.query(`select 1 from ai_auth_code`)).rowCount).toBe(0);
  });
});

describe("token endpoint with client_secret_basic (Gemini-style)", () => {
  it("takes client_id from the Basic header and ignores the secret", async () => {
    const ai = await new FakeAi().register();
    const cookie = await loginAs("boss@example.com");
    const back = await ai.decide(cookie, a, "allow");
    const code = new URL(back.headers.get("location") as string).searchParams.get("code") as string;
    const res = await call("/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${btoa(`${ai.clientId}:ignored-secret`)}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: CALLBACK,
        code_verifier: ai.verifier,
      }).toString(),
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { access_token: string }).access_token).toBeTruthy();
  });
});
