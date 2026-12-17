import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./auth";
import type { Env } from "./env";

// Spec 019: staging access protection. Active only when APP_ENV === "staging".
// Enforces HTTP Basic Auth via Worker secret `STAGING_BASIC_AUTH` ("user:pass").
// AI/MCP & OAuth protocol routes carry their own auth (Bearer / PKCE / login session)
// and bypass Basic Auth so spec 016 AI connections stay testable on staging.

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const ba = new Uint8Array(da);
  const bb = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

function decodeBasic(header: string | undefined): string | undefined {
  if (!header || !/^Basic\s+/i.test(header)) return undefined;
  const raw = header.replace(/^Basic\s+/i, "").trim();
  if (!raw || raw.length > 512) return undefined;
  try {
    return atob(raw);
  } catch {
    return undefined;
  }
}

/** Routes that use their own OAuth/Bearer/session auth and would collide with Basic Auth. */
const isAiProtocolPath = (path: string) =>
  path === "/mcp" ||
  path.startsWith("/mcp/") ||
  path.startsWith("/oauth/") ||
  path.startsWith("/.well-known/");

/**
 * True when staging has a Worker-enforced access gate (`STAGING_BASIC_AUTH`).
 * Never trusts an unverified `Cf-Access-Jwt-Assertion` header, which a client could forge
 * if Cloudflare Access is not active on the route.
 */
export function isStagingProtected(env: Env): boolean {
  if (env.APP_ENV !== "staging") return true;
  return Boolean(env.STAGING_BASIC_AUTH);
}

/** Enforces HTTP Basic Auth on staging whenever `STAGING_BASIC_AUTH` is configured. */
export const stagingGate = createMiddleware<AppEnv>(async (c, next) => {
  const env = c.var.env;
  if (env.APP_ENV !== "staging" || !env.STAGING_BASIC_AUTH) return next();
  if (isAiProtocolPath(c.req.path)) return next();
  const supplied = decodeBasic(c.req.header("authorization"));
  if (supplied && (await constantTimeEqual(supplied, env.STAGING_BASIC_AUTH))) return next();
  c.header("WWW-Authenticate", 'Basic realm="Ao Lam Staging", charset="UTF-8"');
  c.header("Cache-Control", "no-store");
  return c.text("Cần mật khẩu truy cập môi trường thử nghiệm (Staging).", 401);
});
