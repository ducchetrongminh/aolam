import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./auth";
import type { Env } from "./env";

// Spec 019: staging access protection. Active only when APP_ENV === "staging".
// Supports HTTP Basic Auth via Worker secret `STAGING_BASIC_AUTH` ("user:pass") and/or
// Cloudflare Access (`Cf-Access-Jwt-Assertion` header).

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

/** True when staging has an active access gate (Basic Auth secret or Cloudflare Access JWT). */
export function isStagingProtected(env: Env, c: Context<AppEnv>): boolean {
  if (env.APP_ENV !== "staging") return true;
  if (env.STAGING_BASIC_AUTH) return true;
  return Boolean(c.req.header("cf-access-jwt-assertion"));
}

/** Enforces HTTP Basic Auth on staging whenever `STAGING_BASIC_AUTH` is configured. */
export const stagingGate = createMiddleware<AppEnv>(async (c, next) => {
  const env = c.var.env;
  if (env.APP_ENV !== "staging" || !env.STAGING_BASIC_AUTH) return next();
  const supplied = decodeBasic(c.req.header("authorization"));
  if (supplied && (await constantTimeEqual(supplied, env.STAGING_BASIC_AUTH))) return next();
  c.header("WWW-Authenticate", 'Basic realm="Ao Lam Staging", charset="UTF-8"');
  c.header("Cache-Control", "no-store");
  return c.text("Cần mật khẩu truy cập môi trường thử nghiệm (Staging).", 401);
});
