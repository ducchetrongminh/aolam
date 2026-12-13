// OAuth 2.1 authorization server for AI connections (spec 016 T2, ADR 0030, 0031).
// MCP authorization spec 2025-06-18: protected-resource metadata (RFC 9728), authorization-server
// metadata (RFC 8414), dynamic client registration (RFC 7591), PKCE S256 only, resource indicators
// (RFC 8707), revocation (RFC 7009). Public clients only. The consent screen is in `ai-consent.tsx`.
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Scope } from "./ai-groups";
import { type AppEnv, hash, newToken } from "./auth";
import { type Db, withDb, withUnit } from "./db/client";
import { account, member, position, troopAssignment } from "./db/schema";
import { rolesOf } from "./unit";

export const MCP_PROTOCOL_VERSION = "2025-06-18";
export const ACCESS_TOKEN_SECONDS = 3600;

const origin = (c: { req: { url: string } }) => new URL(c.req.url).origin;
export const resourceOf = (c: { req: { url: string } }) => `${origin(c)}/mcp`;

const b64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
/** PKCE S256: BASE64URL(SHA256(verifier)). */
export const challengeOf = async (verifier: string) =>
  b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));

const noStore = { "Cache-Control": "no-store", Pragma: "no-cache" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...noStore },
  });
const oauthError = (error: string, description: string, status = 400) =>
  json({ error, error_description: description }, status);

// ---- Authorize request (used by the consent screen) ----
const authorizeQuery = z.object({
  response_type: z.literal("code"),
  client_id: z.string().min(1).max(100),
  redirect_uri: z.string().min(1).max(2000),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code_challenge_method: z.literal("S256"),
  state: z.string().max(500).optional(),
  resource: z.string().max(2000).optional(),
});
export type AuthorizeRequest = z.infer<typeof authorizeQuery> & { clientName: string };

/**
 * Checks an authorize request. `fatal`: client or redirect address unknown, so nothing may be sent
 * to that address (show an error page). `redirect`: send the person back with this OAuth error.
 */
export async function loadAuthorizeRequest(
  db: Db,
  raw: Record<string, string | undefined>,
  resource: string,
): Promise<
  | { ok: true; req: AuthorizeRequest }
  | { ok: false; kind: "fatal" }
  | { ok: false; kind: "redirect"; redirectUri: string; state?: string; error: string }
> {
  const clientId = typeof raw.client_id === "string" ? raw.client_id.slice(0, 100) : "";
  const client = clientId
    ? ((await db.execute(sql`select name, redirect_uris from ai_client_get(${clientId})`))
        .rows[0] as { name: string; redirect_uris: string[] } | undefined)
    : undefined;
  if (!client || !raw.redirect_uri || !client.redirect_uris.includes(raw.redirect_uri))
    return { ok: false, kind: "fatal" };
  const back = (error: string) =>
    ({
      ok: false,
      kind: "redirect",
      redirectUri: raw.redirect_uri as string,
      state: raw.state,
      error,
    }) as const;
  const p = authorizeQuery.safeParse(raw);
  if (!p.success) {
    return back(raw.response_type !== "code" ? "unsupported_response_type" : "invalid_request");
  }
  if (p.data.resource !== undefined && p.data.resource !== resource) return back("invalid_target");
  return { ok: true, req: { ...p.data, clientName: client.name } };
}

/** Units where this email is an active manager: the only ones an AI may be connected to (Q2). */
export async function leaderUnits(
  db: Db,
  tokenHash: string,
  email: string,
): Promise<{ unitId: number; unitName: string }[]> {
  const mine = (await db.execute(sql`select kind, unit_id, unit_name from my_units(${tokenHash})`))
    .rows as { kind: string; unit_id: number; unit_name: string }[];
  const out: { unitId: number; unitName: string }[] = [];
  for (const m of mine.filter((x) => x.kind === "member")) {
    const id = await leaderOf(db, m.unit_id, email);
    if (id) out.push({ unitId: m.unit_id, unitName: m.unit_name });
  }
  return out;
}

/** The person's member row in this unit if they are an active Huynh trưởng there (ADR 0033), else null. */
export async function leaderOf(
  db: Db,
  unitId: number,
  email: string,
): Promise<{ id: number; fullName: string; isManager: boolean } | null> {
  return withUnit(db, unitId, async (tx) => {
    const me = (
      await tx
        .select({ id: member.id, fullName: member.fullName, isAdmin: account.isAdmin })
        .from(account)
        .innerJoin(member, and(eq(member.unitId, account.unitId), eq(member.id, account.memberId)))
        .where(
          and(
            eq(account.email, email),
            eq(member.status, "active"),
            eq(member.kind, "huynh_truong"),
          ),
        )
    )[0];
    if (!me) return null;
    const held = await tx
      .select({ kind: position.kind, troopId: position.troopId })
      .from(position)
      .where(eq(position.memberId, me.id));
    const given = await tx
      .select({ troopId: troopAssignment.troopId })
      .from(troopAssignment)
      .where(eq(troopAssignment.memberId, me.id));
    const roles = rolesOf(
      me.isAdmin,
      held.map((h) => h.kind),
      [...held.map((h) => h.troopId), ...given.map((g) => g.troopId)],
    );
    return { id: me.id, fullName: me.fullName, isManager: roles.isManager };
  });
}

/** After the Huynh trưởng pressed "Đồng ý": a one-time code bound to unit, grantor and PKCE challenge. */
export async function grantCode(
  db: Db,
  email: string,
  unitId: number,
  req: AuthorizeRequest,
  resource: string,
  scope: Scope,
): Promise<string | null> {
  const memberId = (await leaderOf(db, unitId, email))?.id;
  if (!memberId) return null;
  const code = newToken();
  const ok = await withUnit(
    db,
    unitId,
    async (tx) =>
      (
        await tx.execute(
          sql`select ai_code_issue(${await hash(code)}, ${req.client_id}, ${unitId}, ${memberId},
            ${req.redirect_uri}, ${resource}, ${req.code_challenge},
            p_scope => ${JSON.stringify(scope)}::jsonb) as ok`,
        )
      ).rows[0]?.ok === true,
  );
  return ok ? code : null;
}

// ---- Endpoints ----
export const aiOauth = new Hono<AppEnv>();

const protectedResource = (c: { req: { url: string } }) =>
  json({
    resource: resourceOf(c),
    authorization_servers: [origin(c)],
    bearer_methods_supported: ["header"],
    resource_name: "Áo Lam",
  });
aiOauth.get("/.well-known/oauth-protected-resource", (c) => protectedResource(c));
aiOauth.get("/.well-known/oauth-protected-resource/mcp", (c) => protectedResource(c));

const serverMetadata = (c: { req: { url: string } }) =>
  json({
    issuer: origin(c),
    authorization_endpoint: `${origin(c)}/oauth/authorize`,
    token_endpoint: `${origin(c)}/oauth/token`,
    registration_endpoint: `${origin(c)}/oauth/register`,
    revocation_endpoint: `${origin(c)}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  });
aiOauth.get("/.well-known/oauth-authorization-server", (c) => serverMetadata(c));
aiOauth.get("/.well-known/oauth-authorization-server/mcp", (c) => serverMetadata(c));

const redirectUri = z
  .string()
  .max(2000)
  .refine((u) => {
    try {
      const x = new URL(u);
      return x.protocol === "https:" && !x.username && !x.password && !x.hash;
    } catch {
      return false;
    }
  });
const registration = z.object({
  client_name: z.string().max(100).optional(),
  redirect_uris: z.array(redirectUri).min(1).max(10),
  // RFC 7591 §3.2.1: the server may answer with values it supports instead of the requested ones.
  // Gemini and others ask for client_secret_*; every client here is public (PKCE), so the answer is
  // always "none" and the token endpoint ignores any secret sent.
  token_endpoint_auth_method: z.string().max(100).optional(),
  grant_types: z.array(z.string().max(100)).max(20).optional(),
  response_types: z.array(z.string().max(100)).max(20).optional(),
});
// Control characters and angle brackets never reach a page: the name is shown on the consent screen.
const cleanName = (s: string | undefined) =>
  (s ?? "")
    .replace(/[\p{Cc}<>]/gu, "")
    .trim()
    .slice(0, 100) || "Trợ lý AI";

aiOauth.post("/oauth/register", async (c) => {
  const text = await c.req.text();
  if (text.length > 10_000) return oauthError("invalid_client_metadata", "Quá dài.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return oauthError("invalid_client_metadata", "Không đọc được JSON.");
  }
  const p = registration.safeParse(body);
  if (!p.success)
    return oauthError(
      "invalid_redirect_uri",
      "Cần 1–10 địa chỉ https, không có # hay tên đăng nhập.",
    );
  if (p.data.grant_types && !p.data.grant_types.includes("authorization_code"))
    return oauthError("invalid_client_metadata", "Cần grant_types có authorization_code.");
  if (p.data.response_types && !p.data.response_types.includes("code"))
    return oauthError("invalid_client_metadata", "Cần response_types có code.");
  const clientId = newToken().slice(0, 32);
  const name = cleanName(p.data.client_name);
  const ok = await withDb(
    c.var.env.DATABASE_URL,
    async (db) =>
      (
        await db.execute(
          sql`select ai_client_register(${clientId}, ${name}, ${`{${p.data.redirect_uris
            .map((u) => JSON.stringify(u))
            .join(",")}}`}::text[]) as ok`,
        )
      ).rows[0]?.ok === true,
  );
  if (!ok) return oauthError("temporarily_unavailable", "Thử lại sau.", 503);
  return json(
    {
      client_id: clientId,
      client_name: name,
      redirect_uris: p.data.redirect_uris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
    201,
  );
});

const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
type Issued = { connection_id: number; unit_id: number; resource: string | null };
const tokenResponse = (access: string, refresh: string) =>
  json({
    access_token: access,
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_SECONDS,
    refresh_token: refresh,
  });

aiOauth.post("/oauth/token", async (c) => {
  const len = Number(c.req.header("content-length") ?? 0);
  if (len > 10_000) return oauthError("invalid_request", "Quá dài.");
  const form = await c.req.parseBody();
  const s = (k: string) => (typeof form[k] === "string" ? (form[k] as string) : "");
  // client_secret_basic: client_id comes in the Authorization header (the secret is ignored).
  const basic = /^Basic\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
  let fromHeader = "";
  try {
    fromHeader = basic ? decodeURIComponent(atob(basic).split(":")[0] ?? "") : "";
  } catch {}
  const clientId = s("client_id") || fromHeader;
  if (!clientId || clientId.length > 100)
    return oauthError("invalid_client", "Thiếu client_id.", 401);
  if (s("resource") && s("resource") !== resourceOf(c))
    return oauthError("invalid_target", "Sai resource.");
  const access = newToken();
  const refresh = newToken();
  const grant = s("grant_type");
  if (grant === "authorization_code") {
    const verifier = s("code_verifier");
    if (!s("code") || !s("redirect_uri") || !VERIFIER.test(verifier))
      return oauthError("invalid_request", "Thiếu code, redirect_uri hoặc code_verifier.");
    const challenge = await challengeOf(verifier);
    const codeHash = await hash(s("code"));
    const row = await withDb(
      c.var.env.DATABASE_URL,
      async (db) =>
        (
          await db.execute(
            sql`select * from ai_code_exchange(${codeHash}, ${clientId}, ${s("redirect_uri")},
              ${challenge}, ${await hash(access)}, ${await hash(refresh)})`,
          )
        ).rows[0] as Issued | undefined,
    );
    if (!row) return oauthError("invalid_grant", "Mã không đúng hoặc đã hết hạn.");
    return tokenResponse(access, refresh);
  }
  if (grant === "refresh_token") {
    if (!s("refresh_token")) return oauthError("invalid_request", "Thiếu refresh_token.");
    const old = await hash(s("refresh_token"));
    const row = await withDb(
      c.var.env.DATABASE_URL,
      async (db) =>
        (
          await db.execute(
            sql`select * from ai_token_rotate(${old}, ${clientId}, ${await hash(access)},
              ${await hash(refresh)})`,
          )
        ).rows[0] as Issued | undefined,
    );
    if (!row) return oauthError("invalid_grant", "Kết nối đã bị thu hồi hoặc hết hạn.");
    return tokenResponse(access, refresh);
  }
  return oauthError("unsupported_grant_type", "Chỉ hỗ trợ authorization_code và refresh_token.");
});

aiOauth.post("/oauth/revoke", async (c) => {
  const form = await c.req.parseBody();
  const t = typeof form.token === "string" ? form.token : "";
  if (t && t.length <= 200) {
    const th = await hash(t);
    await withDb(c.var.env.DATABASE_URL, (db) => db.execute(sql`select ai_token_revoke(${th})`));
  }
  return new Response(null, { status: 200, headers: noStore }); // RFC 7009: same answer for unknown tokens
});
