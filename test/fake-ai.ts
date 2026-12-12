// A fake AI app (like test/fake-drive.ts): registers, runs authorize with PKCE, exchanges the code.
// It talks to the Hono app in-process. Real Claude, ChatGPT and Gemini are checked by hand (T8).
import { GROUP_KEYS, type Scope } from "../src/ai-groups";
import { challengeOf } from "../src/ai-oauth";
import { app } from "../src/app";
import { APP_URL } from "./helpers";

export const BASE = "https://aolam.test";
export const CALLBACK = "https://fake-ai.example/callback";
export const env = { DATABASE_URL: APP_URL, TEST_LOGIN: "1" };
export const call = (path: string, init: RequestInit = {}) =>
  app.request(`${BASE}${path}`, init, env);

export const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

/** Logs the person in with the test login; returns the cookie header. */
export async function loginAs(email: string): Promise<string> {
  return cookieOf(await call(`/dang-nhap-thu-nghiem?email=${encodeURIComponent(email)}`));
}

/** Every group on, read and write: what most tests connect with. */
export const ALL_WRITE: Scope = Object.fromEntries(GROUP_KEYS.map((g) => [g, "write"]));

export type Tokens = { access_token: string; refresh_token: string };

export class FakeAi {
  clientId = "";
  verifier = "v".repeat(60);
  constructor(public name = "Claude") {}

  async register(redirect = CALLBACK) {
    const res = await call("/oauth/register", {
      method: "POST",
      body: JSON.stringify({ client_name: this.name, redirect_uris: [redirect] }),
    });
    this.clientId = ((await res.json()) as { client_id: string }).client_id;
    return this;
  }

  async authorizeQuery(extra: Record<string, string> = {}) {
    return new URLSearchParams({
      response_type: "code",
      client_id: this.clientId,
      redirect_uri: CALLBACK,
      code_challenge: await challengeOf(this.verifier),
      code_challenge_method: "S256",
      state: "st1",
      resource: `${BASE}/mcp`,
      ...extra,
    });
  }

  /** Opens the consent page as `cookie`; returns the response. */
  async open(cookie: string, extra: Record<string, string> = {}) {
    return call(`/oauth/authorize?${await this.authorizeQuery(extra)}`, { headers: { cookie } });
  }

  /** Presses a button on the consent page: allow or deny. Returns the redirect back to the AI. */
  async decide(
    cookie: string,
    unitId: number,
    decision: "allow" | "deny",
    scope: Scope = ALL_WRITE,
  ) {
    const page = await this.open(cookie, { unit: String(unitId) });
    const csrf = /name="csrf" value="([0-9a-f]+)"/.exec(await page.text())?.[1] ?? "";
    const form = await this.authorizeQuery({ unit: String(unitId), csrf, decision });
    for (const [g, level] of Object.entries(scope)) form.set(`g_${g}`, level);
    return call("/oauth/authorize", {
      method: "POST",
      headers: {
        cookie: `${cookie}; ai_consent=${csrf}`,
        origin: BASE,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
  }

  async token(code: string): Promise<Response> {
    return call("/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: CALLBACK,
        client_id: this.clientId,
        code_verifier: this.verifier,
      }).toString(),
    });
  }

  /** The whole flow for a Huynh trưởng; returns the tokens. */
  async connect(cookie: string, unitId: number, scope: Scope = ALL_WRITE): Promise<Tokens> {
    const back = await this.decide(cookie, unitId, "allow", scope);
    const code = new URL(back.headers.get("location") as string).searchParams.get("code") as string;
    return (await (await this.token(code)).json()) as Tokens;
  }
}

// biome-ignore lint/suspicious/noExplicitAny: test helper, the shape is checked by each test
export type RpcResult = { status: number; headers: Headers; json: any };

/** One MCP JSON-RPC call with a bearer token. */
export async function mcpCall(
  token: string | undefined,
  method: string,
  params?: unknown,
  id: number | string = 1,
): Promise<RpcResult> {
  const res = await call("/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

/** `tools/call`: the tool's text content parsed, and whether it was an error. */
export async function tool(token: string, name: string, args: unknown = {}) {
  const r = await mcpCall(token, "tools/call", { name, arguments: args });
  const content = r.json?.result?.content?.[0]?.text;
  return {
    status: r.status,
    rpc: r.json,
    isError: r.json?.result?.isError === true,
    body: content ? JSON.parse(content) : undefined,
    raw: content as string | undefined,
  };
}
