import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/env";
import * as google from "../src/google";

// AC 1 and 2 (spec 013): login asks only `openid email`; Drive is asked only by its own URL.
const env = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "sec" } as Env;
const flow = { state: "S", nonce: "N", verifier: "V".repeat(43) };

afterEach(() => vi.unstubAllGlobals());

function stubDiscovery() {
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(
        JSON.stringify({
          issuer: "https://accounts.google.com",
          authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
          token_endpoint: "https://oauth2.googleapis.com/token",
          jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
        }),
        { headers: { "content-type": "application/json" } },
      ),
  );
}

describe("Google scopes", () => {
  it("login asks only openid email, and no offline access", async () => {
    stubDiscovery();
    const u = new URL(await google.authorizationUrl(env, "http://x/cb", flow));
    expect(u.searchParams.get("scope")).toBe("openid email");
    expect(u.searchParams.get("access_type")).toBeNull();
  });

  it("the Drive URL asks drive.file (never the full drive scope) with offline access and consent", async () => {
    stubDiscovery();
    const u = new URL(await google.driveAuthorizationUrl(env, "http://x/cb", flow));
    expect(u.searchParams.get("scope")?.split(" ").sort()).toEqual(
      ["email", "https://www.googleapis.com/auth/drive.file", "openid"].sort(),
    );
    expect(u.searchParams.get("scope")).not.toContain("auth/drive ");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toContain("consent");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
  });
});
