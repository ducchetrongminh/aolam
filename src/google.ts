import * as oidc from "openid-client";
import type { Env } from "./env";

export type Flow = { state: string; nonce: string; verifier: string };

// Discovery document of https://accounts.google.com, fetched once per isolate.
let config: Promise<oidc.Configuration> | undefined;
function google(env: Env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
    throw new Error("Google login is not configured");
  config ??= oidc.discovery(
    new URL("https://accounts.google.com"),
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
  );
  config.catch(() => {
    config = undefined;
  });
  return config;
}

export function newFlow(): Flow {
  return {
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    verifier: oidc.randomPKCECodeVerifier(),
  };
}

/** Authorization code flow with PKCE; scopes `openid email` only (ADR 0008). */
export async function authorizationUrl(env: Env, redirectUri: string, f: Flow): Promise<string> {
  return oidc.buildAuthorizationUrl(await google(env), {
    redirect_uri: redirectUri,
    scope: "openid email",
    state: f.state,
    nonce: f.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(f.verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).href;
}

/** Trades the code for tokens; openid-client checks state, PKCE, nonce and the ID token. */
export async function exchange(env: Env, callbackUrl: URL, f: Flow) {
  const tokens = await oidc.authorizationCodeGrant(await google(env), callbackUrl, {
    pkceCodeVerifier: f.verifier,
    expectedState: f.state,
    expectedNonce: f.nonce,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  return {
    email: claims?.email as string | undefined,
    emailVerified: claims?.email_verified === true,
  };
}
