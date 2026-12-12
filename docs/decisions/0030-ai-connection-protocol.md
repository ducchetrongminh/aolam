# 0030. How an AI connects: stateless MCP endpoint and our own OAuth

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #106)

## Context
Spec 016: a manager lets their own AI assistant (Claude, ChatGPT, Gemini) work in the unit, on the
web page of that AI, with the rights of the manager. The AI apps connect to tools over the Model
Context Protocol (MCP) at a URL, and sign the person in with OAuth. From a web search at planning time
(not verified against the vendors' current docs; T8 checks with real clients): Claude's custom
connectors expect OAuth with dynamic client registration; ChatGPT's connectors do too; Gemini's web and
mobile app accept a custom app by MCP server URL, with limits (English only, not for Google Workspace
work or school accounts). Constraints: Cloudflare Workers free plan (10 ms CPU, no long-lived
connections), PostgreSQL with row-level security (ADR 0006, 0007), the fewest dependencies (constitution
VIII), login by Google (ADR 0008), no budget (ADR 0009).

## Options
1. **Hand-written stateless MCP (Streamable HTTP, one JSON response per POST) and hand-written OAuth 2.1
   on Hono and PostgreSQL.** Pros: no dependency; tokens, clients and codes live in the same database
   as everything else, so unit isolation, cascade delete and backups follow one rule; fits 10 ms CPU;
   `app.request()` tests; we need only `initialize`, `tools/list`, `tools/call`, `ping`. Cons: we own the
   OAuth code (PKCE, redirect matching, rotation) and must follow protocol changes by hand; the risk is
   in the details, so tests and a real-client check are mandatory.
2. **`@cloudflare/workers-oauth-provider` plus the Agents/MCP SDK.** Pros: maintained by the platform;
   handles the OAuth endpoints. Cons: stores clients and tokens in Workers KV (a second data store
   outside Postgres: ADR 0012 option 5 rejected KV for data location and eventual consistency; tokens
   would sit outside RLS and cascade delete); MCP sessions usually want Durable Objects; several
   dependencies; our login and role rules must be wired into its callbacks anyway.
3. **Official `@modelcontextprotocol/sdk` in a Worker, our own OAuth.** Pros: protocol framing done.
   Cons: a large dependency for four methods; its transports assume a Node server; bundle size and
   CPU on the free plan are unknown.
4. **ChatGPT custom GPT with Actions (OpenAPI) instead of MCP.** Pros: simple for ChatGPT. Cons: only
   ChatGPT; no Claude, no Gemini; still needs OAuth.
5. **Static personal access token pasted into the AI app.** Pros: no OAuth server. Cons: the AI apps'
   connector screens expect OAuth; a long-lived pasted secret is the weakest design for children's
   data and cannot show a consent screen; revocation and expiry are manual.

## Decision
Option 1 (proposed).
- Endpoints: `POST /mcp` (bearer token), `/.well-known/oauth-protected-resource`,
  `/.well-known/oauth-authorization-server`, `POST /oauth/register` (dynamic client registration),
  `/oauth/authorize`, `POST /oauth/token`, `POST /oauth/revoke`.
- Authorization code with PKCE (S256 only; no implicit, no password grant); refresh tokens rotate; each
  token is bound to this app's `/mcp` as its resource; redirect addresses must be `https` and match the
  registered ones exactly (no wildcards).
- The `/oauth/authorize` step uses the normal login session (ADR 0008): not logged in → login → back.
  The person picks one unit where they are a manager and sees the consent page. The unit is fixed in
  the code and token; a tool never takes a unit from its arguments.
- MCP is stateless: no session ids, no server push, one JSON body per call, 1 MB body limit. Tools are
  validated with zod (already a dependency).
- Protocol version and the exact metadata fields follow the MCP authorization specification current at
  build time; T2 pins the version in a comment and in the test.
- Failure to connect from a given AI is a support case for that AI, not a reason to loosen checks. Which AIs
  are "supported" is whatever passes the PO checklist (T8).

## Consequences
- Easier: one datastore and one isolation rule; no vendor lock to one AI; tests run without a network;
  no new dependency or secret.
- Harder: we maintain an OAuth server; each AI's quirks (registration, redirect addresses, scopes) must be
  handled in our code; a mistake here is a security bug, so every task in the plan runs `/security-review`.
- If an AI vendor later requires something we do not implement (e.g. a new metadata document), that AI stops
  connecting until we add it; the others keep working.
