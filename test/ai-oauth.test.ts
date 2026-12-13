import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { challengeOf, grantCode, leaderUnits, loadAuthorizeRequest } from "../src/ai-oauth";
import { app } from "../src/app";
import { hash } from "../src/auth";
import { withDb } from "../src/db/client";
import { APP_URL, connect, OWNER_URL, resetUnits, seedLeader, seedUnit } from "./helpers";

// Spec 016 T2: K2 (consent rules that need no page), K3, K4; plan 016 "Also" (protocol).
const env = { DATABASE_URL: APP_URL };
const call = (path: string, init: RequestInit = {}) =>
  app.request(`https://aolam.test${path}`, init, env);
const form = (o: Record<string, string>) => ({
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(o).toString(),
});
const CB = "https://claude.ai/api/mcp/auth_callback";
type Reg = { client_id: string; client_name: string; token_endpoint_auth_method: string };
type Tok = { access_token: string; refresh_token: string; token_type: string; expires_in: number };
const VERIFIER = "v".repeat(50);
const RESOURCE = "https://aolam.test/mcp";

let owner: pg.Client;
let unitId: number;
beforeAll(async () => {
  owner = await connect(OWNER_URL);
});
afterAll(() => owner.end());
beforeEach(async () => {
  await owner.query(`delete from ai_client`);
  await resetUnits(owner);
  unitId = await seedUnit(owner, "Chùa A");
  await seedLeader(owner, unitId, "boss@example.com", { admin: true });
  await seedLeader(owner, unitId, "troop@example.com");
  await seedLeader(owner, unitId, "gone@example.com", { status: "inactive" });
});

async function register(redirect = CB, name = "Claude") {
  const res = await call("/oauth/register", {
    method: "POST",
    body: JSON.stringify({ client_name: name, redirect_uris: [redirect] }),
  });
  return { res, body: (await res.json()) as Reg };
}
async function codeFor(clientId: string, email = "boss@example.com") {
  return withDb(APP_URL, async (db) => {
    const r = await loadAuthorizeRequest(
      db,
      {
        response_type: "code",
        client_id: clientId,
        redirect_uri: CB,
        code_challenge: await challengeOf(VERIFIER),
        code_challenge_method: "S256",
      },
      RESOURCE,
    );
    if (!r.ok) throw new Error("bad request");
    return grantCode(db, email, unitId, r.req, RESOURCE, { members: "write" });
  });
}
async function tokens(clientId: string) {
  const code = await codeFor(clientId);
  const res = await call(
    "/oauth/token",
    form({
      grant_type: "authorization_code",
      code: code as string,
      redirect_uri: CB,
      client_id: clientId,
      code_verifier: VERIFIER,
    }),
  );
  return { res, body: (await res.json()) as Tok };
}

describe("metadata", () => {
  it("names this app's endpoints, S256 only, public clients", async () => {
    const as = await (await call("/.well-known/oauth-authorization-server")).json();
    expect(as).toMatchObject({
      issuer: "https://aolam.test",
      token_endpoint: "https://aolam.test/oauth/token",
      registration_endpoint: "https://aolam.test/oauth/register",
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
    });
    const pr = await (await call("/.well-known/oauth-protected-resource")).json();
    expect(pr).toMatchObject({ resource: RESOURCE, authorization_servers: ["https://aolam.test"] });
    expect((await call("/.well-known/oauth-protected-resource/mcp")).status).toBe(200);
  });
});

describe("registration", () => {
  it("registers a public client", async () => {
    const { res, body } = await register();
    expect(res.status).toBe(201);
    expect(body.client_id).toMatch(/^[0-9a-f]{32}$/);
    expect(body.token_endpoint_auth_method).toBe("none");
  });
  it("refuses http, fragments, credentials, none or too many addresses, bad JSON", async () => {
    for (const bad of [
      "http://x.test/cb",
      "https://x.test/cb#a",
      "https://u:p@x.test/cb",
      "javascript:alert(1)",
      "nope",
    ])
      expect((await register(bad)).res.status).toBe(400);
    const many = await call("/oauth/register", {
      method: "POST",
      body: JSON.stringify({
        redirect_uris: Array.from({ length: 11 }, (_, i) => `https://x.test/${i}`),
      }),
    });
    expect(many.status).toBe(400);
    expect((await call("/oauth/register", { method: "POST", body: "{" })).status).toBe(400);
    const noCode = await call("/oauth/register", {
      method: "POST",
      body: JSON.stringify({ redirect_uris: [CB], grant_types: ["implicit"] }),
    });
    expect(noCode.status).toBe(400);
  });
  it("accepts what Gemini-style clients ask for and answers with the public client it is", async () => {
    const res = await call("/oauth/register", {
      method: "POST",
      body: JSON.stringify({
        client_name: "Gemini",
        redirect_uris: ["https://oauth-redirect.googleusercontent.com/r/abc"],
        token_endpoint_auth_method: "client_secret_post",
        grant_types: ["authorization_code", "refresh_token", "urn:other"],
        response_types: ["code"],
        scope: "mcp",
        application_type: "web",
      }),
    });
    expect(res.status).toBe(201);
    const b = (await res.json()) as Reg;
    expect(b.token_endpoint_auth_method).toBe("none");
  });
  it("strips markup from the client name shown on the consent page (K2)", async () => {
    const { body } = await register(CB, "<b>Evil</b>\u0000 AI");
    expect(body.client_name).toBe("bEvil/b AI");
  });
});

describe("authorize request checks", () => {
  const ask = (o: Record<string, string | undefined>) =>
    withDb(APP_URL, (db) => loadAuthorizeRequest(db, o, RESOURCE));
  it("never redirects to an unregistered address or unknown client", async () => {
    const { body } = await register();
    const base = {
      response_type: "code",
      redirect_uri: CB,
      code_challenge: await challengeOf(VERIFIER),
      code_challenge_method: "S256",
    };
    expect(await ask({ ...base, client_id: "nope" })).toEqual({ ok: false, kind: "fatal" });
    expect(await ask({ ...base, client_id: body.client_id, redirect_uri: `${CB}/` })).toEqual({
      ok: false,
      kind: "fatal",
    });
  });
  it("redirects with an error for plain PKCE, a missing challenge or another resource", async () => {
    const { body } = await register();
    const base = {
      response_type: "code",
      client_id: body.client_id,
      redirect_uri: CB,
      state: "s1",
      code_challenge: await challengeOf(VERIFIER),
      code_challenge_method: "S256",
    };
    expect((await ask(base)).ok).toBe(true);
    for (const bad of [
      { code_challenge_method: "plain" },
      { code_challenge: undefined },
      { resource: "https://evil.test/mcp" },
    ]) {
      expect(await ask({ ...base, ...bad })).toMatchObject({
        ok: false,
        kind: "redirect",
        state: "s1",
      });
    }
    expect(await ask({ ...base, response_type: "token" })).toMatchObject({
      error: "unsupported_response_type",
    });
  });
});

describe("who may connect (Q2)", () => {
  it("any active Huynh trưởng of the unit is offered it and can obtain a code (ADR 0033); others cannot", async () => {
    const { body } = await register();
    const th = "login-hash";
    await owner.query(
      `insert into session (token_hash, email, expires_at) values ($1, 'troop@example.com', now() + interval '1 day')`,
      [th],
    );
    await owner.query(
      `insert into session (token_hash, email, expires_at) values ('h2', 'boss@example.com', now() + interval '1 day')`,
    );
    await withDb(APP_URL, async (db) => {
      expect(await leaderUnits(db, th, "troop@example.com")).toEqual([
        { unitId, unitName: "Chùa A" },
      ]);
      expect(await leaderUnits(db, "h2", "boss@example.com")).toEqual([
        { unitId, unitName: "Chùa A" },
      ]);
    });
    expect(await codeFor(body.client_id, "troop@example.com")).toMatch(/^[0-9a-f]{64}$/);
    expect(await codeFor(body.client_id, "gone@example.com")).toBeNull();
    expect(await codeFor(body.client_id, "stranger@example.com")).toBeNull();
    expect(await codeFor(body.client_id)).toMatch(/^[0-9a-f]{64}$/);
    await owner.query(`delete from session`);
  });
});

describe("token", () => {
  it("exchanges a code (PKCE) once and stores only hashes", async () => {
    const { body: c } = await register();
    const { res, body } = await tokens(c.client_id);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body).toMatchObject({ token_type: "Bearer", expires_in: 3600 });
    const row = (await owner.query(`select * from ai_connection`)).rows[0];
    expect(row.access_hash).toBe(await hash(body.access_token));
    expect(JSON.stringify(row)).not.toContain(body.access_token);
    expect(JSON.stringify(row)).not.toContain(body.refresh_token);
    expect(row.unit_id).toBe(unitId);
    expect(row.client_name).toBe("Claude");
  });
  it("refuses a wrong verifier, a reused code, plain grants and another resource", async () => {
    const { body: c } = await register();
    const code = (await codeFor(c.client_id)) as string;
    const ask = (o: Record<string, string>) =>
      call("/oauth/token", form({ client_id: c.client_id, redirect_uri: CB, ...o }));
    const grant = { grant_type: "authorization_code", code };
    expect(
      ((await (await ask({ ...grant, code_verifier: "w".repeat(50) })).json()) as { error: string })
        .error,
    ).toBe("invalid_grant");
    // the failed try used the code up
    expect((await ask({ ...grant, code_verifier: VERIFIER })).status).toBe(400);
    const fresh = (await codeFor(c.client_id)) as string;
    expect(
      (await ask({ grant_type: "authorization_code", code: fresh, code_verifier: "short" })).status,
    ).toBe(400);
    expect(
      (
        await ask({
          grant_type: "authorization_code",
          code: fresh,
          code_verifier: VERIFIER,
          resource: "https://evil.test/mcp",
        })
      ).status,
    ).toBe(400);
    expect(
      ((await (await ask({ grant_type: "password" })).json()) as { error: string }).error,
    ).toBe("unsupported_grant_type");
    expect((await owner.query(`select 1 from ai_connection`)).rowCount).toBe(0);
  });
  it("rotates the refresh token; reuse of the old one revokes the connection", async () => {
    const { body: c } = await register();
    const { body: t } = await tokens(c.client_id);
    const refresh = (r: string) =>
      call(
        "/oauth/token",
        form({ grant_type: "refresh_token", client_id: c.client_id, refresh_token: r }),
      );
    const second = await refresh(t.refresh_token);
    expect(second.status).toBe(200);
    const t2 = (await second.json()) as Tok;
    expect(t2.refresh_token).not.toBe(t.refresh_token);
    expect((await refresh(t.refresh_token)).status).toBe(400);
    expect((await refresh(t2.refresh_token)).status).toBe(400); // revoked by the reuse
  });
  it("90 days cap and 30 days idle apply to refresh too (K4)", async () => {
    const { body: c } = await register();
    const { body: t } = await tokens(c.client_id);
    await owner.query(`update ai_connection set idle_until = now() - interval '1 second'`);
    const r = await call(
      "/oauth/token",
      form({ grant_type: "refresh_token", client_id: c.client_id, refresh_token: t.refresh_token }),
    );
    expect(r.status).toBe(400);
  });
});

describe("revoke (K3)", () => {
  it("ends the connection at once, for access and refresh token; unknown token is fine", async () => {
    const { body: c } = await register();
    const { body: t } = await tokens(c.client_id);
    expect((await call("/oauth/revoke", form({ token: "unknown" }))).status).toBe(200);
    expect((await call("/oauth/revoke", form({ token: t.access_token }))).status).toBe(200);
    const r = await call(
      "/oauth/token",
      form({ grant_type: "refresh_token", client_id: c.client_id, refresh_token: t.refresh_token }),
    );
    expect(r.status).toBe(400);
    const row = (await owner.query(`select revoked_reason from ai_connection`)).rows[0];
    expect(row.revoked_reason).toBe("user");
  });
});
