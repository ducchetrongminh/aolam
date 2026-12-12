# Plan 016: AI connection

Spec: `./spec.md` (Approved, PO 2026-12-12). Builds on plans 002 (units, roles), 003 (import) and
ADRs 0006 (isolation), 0007 (stack), 0008 (login), 0012 (preview between request and confirm), 0023
(secrets and tokens). Needs **ADR 0030** (how an AI connects: protocol and sign-in), **ADR 0031**
(connection data and tokens) and **ADR 0032** (what the AI sees and writes), all **Accepted** (PO,
2026-12-12, PR #106). Acceptance criteria are referred to by the IDs in "Testing", in spec order.

## Approach
No new service and no new dependency. The Worker gains a second front door next to the HTML pages: a
**remote MCP endpoint** (`/mcp`) and a small **OAuth 2.1 authorization server** (`/oauth/…`), both on
the existing Hono app and PostgreSQL (ADR 0030). A manager presses "Kết nối AI" in the unit, pastes the
address into Claude, ChatGPT or Gemini, and approves on a consent page served by the app, after the
normal Google login (ADR 0008). The AI then calls **tools**; each tool is a thin wrapper over the same
rules the web pages use.

**Four layers.**
1. *Sign-in and tokens* (`src/ai-oauth.ts`, `src/ai-tokens.ts`). Metadata documents, dynamic client
   registration, authorize (consent page), token (code + PKCE, refresh rotation), revoke. Tokens are 256
   random bits; only SHA-256 is stored (like sessions, ADR 0008). Because these calls come before any
   unit is known, they use owner-owned `SECURITY DEFINER` functions like `session_*` (ADR 0031).
2. *Guard* (`src/ai-guard.ts`). A token resolves to one connection → one unit and one grantor. The guard
   then does what `unitGuard` does for a web request: open `withUnit`, re-check the grantor is an active
   manager of that unit (`canManageStructure`), read roles fresh, refuse a unit waiting to be deleted
   (spec 005), apply the rate limit, write the audit row. The shared part of `unitGuard` (member, roles,
   unit row) is extracted to `loadUnitContext(tx, unitId, email)` so both guards run the same code. A
   grantor who left, was demoted or deleted marks the connection revoked on the spot (K5).
3. *Tools* (`src/ai-tools.ts`, `src/ai-schema.ts`). A table of `{name, schema (zod), annotations, run}`.
   JSON-RPC (`initialize`, `tools/list`, `tools/call`, `ping`) is a small switch in `src/mcp.ts`; stateless,
   one JSON response per POST, no SSE, no sessions. Arguments are validated by zod before anything runs;
   errors are tool results with Vietnamese text, never stack traces or row contents.
4. *Rules reused, not copied.* Import: JSON rows → `Row[]` (header row from `IMPORT_COLUMNS`, the phone
   column included: write-only) → existing `parseRows` / `classify` / `fingerprint` / `memberValues`; the write part of
   `import.tsx`'s confirm moves to `commitImport(tx, unitId, preview)` shared by the page and the tool.
   Edit: the pure part of `doan-sinh-form.tsx`'s `validate` moves to `member-rules.ts`-side
   `validateMemberChange`. Roles: `canEditMember`, `canManageStructure`. No tool has its own copy of a rule.

**Preview and confirm (ADR 0032, building on ADR 0012 option 2).** `preview_import` and
`preview_member_edit` store one row without personal data in `ai_preview` (id, unit, connection, kind,
SHA-256 of the proposed rows and of the preview result, time) and return the preview plus
`preview_id`. The matching `confirm_*` tool must send the same data and the id; the server accepts only
if the row exists for this connection, is under 1 hour old, the hash matches, and re-running the
classification gives the same fingerprint; then it writes, deletes the row, and logs. A second confirm
finds no row and writes nothing. Write tools carry MCP annotations (`readOnlyHint: false`, never
`destructiveHint`), so the AI apps show their own approve-this-action prompt to the person.
The server cannot see what the person said in the chat; the two-call shape plus the app's approval
prompt are the controls (spec risk, see Risks).

**What the AI sees (ADR 0032).** An allowlist, not a deny list: tools return only the fields of the import
template minus the parent's phone, which is write-only (name, pháp danh, birth date, gender, Đoàn, Đội/Chúng/Đàn, joined, vow,
bậc and trại dates, guardian name, current bậc, status). Address, birthplace, parents' names, register
numbers and every other column are not returned in phase 1; each later spec adds its fields on purpose.
This is narrower than the spec's "the other fields the grantor can see" and is deliberate: new columns
stay hidden until someone adds them.

## Data
New tables (migration after the latest one; names are final in ADR 0031). No table has a phone or
address. Children's personal data is never stored by this feature.
- `ai_client` (not unit data; owner functions only): `client_id`, `name`, `redirect_uris[]`, `created_at`,
  `last_used_at`. Dynamic registration. Purged 24 h after creation if no connection uses it.
- `ai_auth_code` (owner functions only): hash of the code, client, unit, grantor, PKCE challenge, expires
  in 10 minutes, used once.
- `ai_connection` (unit table, RLS `unit_isolation`, cascade from `unit`): `id`, `unit_id`, `member_id`
  (grantor), `client_id`, `client_name`, `access_hash`, `access_expires_at` (1 hour), `refresh_hash`,
  `created_at`, `expires_at` (`created_at + 90 days`, PO 2026-12-12), `last_used_at`, `idle_until`
  (`last_used_at + 30 days`), `revoked_at`, `revoked_reason` (`user` | `left` | `expired` | `reuse`: an old refresh token was shown again), rate counter
  (`window_start`, `calls`). A connection is alive while now < `expires_at`, now < `idle_until` and
  `revoked_at` is null.
- `ai_preview` (unit table, RLS): `id`, `unit_id`, `connection_id`, `kind` (`import` | `edit`),
  `rows_hash`, `result_hash`, `created_at`. No personal data.
- `ai_audit` (unit table, RLS): `id`, `unit_id`, `connection_id` (set null on delete), `grantor_id`,
  `client_name` (copy), `tool`, `outcome` (`ok` | `refused` | `error`), `affected` (count), `created_at`.
  No names, dates or phones; ids and counts only. Kept 12 months (purge job).
- `purge_expired()` is extended: codes, previews, unused clients, dead connections 30 days after they ended,
  audit older than 12 months.
- Write-only fields (parent's phone, address): accepted by the write tools, validated by the web rules, never
  returned by any tool; a preview shows the new value and only "đã có giá trị, sẽ thay" / "chưa có" for the
  old one. Audit stores field names changed, never values.
- Tokens, hashes and `ai_*` rows are never in the unit export (spec 006) or the feedback debug payload
  (spec 008); a test greps both for a known token hash.
- No new secret or key (tokens are random, only hashes are kept).

## Screens / routes
- `GET/POST /don-vi/:unit/ket-noi-ai` (manager): how to connect per AI (Claude, ChatGPT, Gemini: steps and
  the address to paste), the unit's connections (name, date, last used, state, "Thu hồi"), the audit log
  (managers: whole unit; spec 016 AC J4). Entry in the unit's menu. Non-managers: 403 page, like other
  manager pages.
- `GET /.well-known/oauth-protected-resource`, `GET /.well-known/oauth-authorization-server`,
  `POST /oauth/register`, `GET/POST /oauth/authorize` (login redirect → unit picker among units where the
  person is a manager → consent), `POST /oauth/token`, `POST /oauth/revoke`.
- `POST /mcp` (bearer token). `GET /mcp` answers 405.
- Consent page: sent with `frame-ancestors 'none'`, `Cache-Control: no-store`, an Origin check on the POST,
  and a per-request state value; shows the AI's name and the host of its redirect address, the unit, the
  tool list in plain words, the 90-day limit, and the warning that the data goes to the AI provider.

## Testing
Vitest against the Hono app (`app.request`) and the real database, a fake AI client in `test/fake-ai.ts`
(registers, runs PKCE, calls `/mcp`), like `test/fake-drive.ts`. Real Claude, ChatGPT and Gemini cannot be
driven from CI; the PO runs the checklist in the runbook (T8) once per provider before real data.

| ID | Acceptance criterion (spec order) | How |
|---|---|---|
| K1 | Manager opens "Kết nối AI"; others do not | `test/ai-page.test.ts`: manager 200 with guide, address, list; non-manager 403, and `/oauth/authorize` for a non-manager unit refuses |
| K2 | Consent page content and refusal | `test/ai-oauth.test.ts`: page names client, unit, tools, warning; "Không đồng ý" returns `access_denied`; no token exists |
| K3 | Revoke is immediate | `ai-oauth.test.ts`: revoke, next `/mcp` call 401; refresh also fails |
| K4 | Expiry | `ai-tokens.test.ts` with injected clock: 90-day cap, 30-day idle, use extends idle only; list shows "hết hạn" |
| K5 | Leaving the unit revokes | `ai-guard.test.ts`: grantor set to Đã nghỉ / removed / demoted → next call 401 and row `revoked_reason = left` |
| Q1 | Unit isolation | extend `test/isolation.test.ts` (APP_FUNCTIONS list, RLS catalog for `ai_*`); `ai-isolation.test.ts`: token of unit X asks for ids of unit Y in every tool → not found; token never selects a unit from arguments |
| Q2 | Same rights as the grantor | `ai-guard.test.ts`: table of roles × tools against `member-access.ts` (a Đoàn trưởng cannot connect in phase 1; manager can) |
| Q3 | Dangerous actions refused | `ai-tools.test.ts`: tool list has no delete/role/approve/connection tool (snapshot of names) and `tools/call` with such a name is an error |
| Q4 | No phone, no address in reads | `ai-tools.test.ts`: seeded member with phone and address; every read tool's JSON is scanned for both values and for field names outside the allowlist |
| Q5 | Phone and address are write-only | `ai-import.test.ts`, `ai-edit.test.ts`: valid values are written on confirm; preview shows the new value and only "đã có giá trị, sẽ thay" for the old one (seeded old value never appears in any response); invalid format refused per row like the web |
| N1 | Preview writes nothing | `ai-import.test.ts`: row counts unchanged after `preview_import` |
| N2 | Errors and duplicates listed per row | `ai-import.test.ts` over `test/fixtures` edge cases, same expectations as `import-rows.test.ts` |
| N3 | Stale or expired preview refused | changed unit data, 1 h clock, altered rows → refusal text "xem trước lại" |
| N4 | Confirm needs the preview's id | confirm without id, with another connection's id, with another unit's id → refused, nothing written |
| N5 | Confirm writes exactly the preview, once | rows equal the preview's "add" set; second confirm adds nothing |
| S1 | Edit preview shows old → new, writes nothing | `ai-edit.test.ts` |
| S2 | Concurrent edit refused | member changed between preview and confirm → refused |
| J1 | Audit row per write | `ai-audit.test.ts`: grantor, client, tool, count, time |
| J2 | Rate limit | `ai-guard.test.ts`: limit + 1 → refused with "thử lại sau"; data untouched |
| J3 | Audit has no personal content | scan audit rows for the seeded names, dates, phones |
| J4 | Who sees the log | `ai-page.test.ts`: manager whole unit; other grantors (future) only their own, tested at the query level now |
| G1 | Vietnamese, 360 px to 1920 px, 44 px targets | `e2e/ai-connection.spec.ts` (Playwright) for the page and the consent screen, plus the `/uiux` check |

Also: `test/ai-protocol.test.ts` (JSON-RPC shapes, `initialize`, bad JSON, unknown method, oversize body
over 1 MB refused, bearer missing → 401 with `WWW-Authenticate` pointing at the metadata);
`test/ai-secrets.test.ts` (export and feedback debug contain no token hash; logs from `errorLogLine` contain
no token); CPU time of `preview_import` with 100 rows recorded in T5's PR (free plan 10 ms; same budget
that set the 100-row limit in plan 003).

## Decisions
- ADR 0030 — [How an AI connects: stateless MCP endpoint and our own OAuth](../../decisions/0030-ai-connection-protocol.md)
- ADR 0031 — [AI connection data, tokens and expiry](../../decisions/0031-ai-connection-data-and-tokens.md)
- ADR 0032 — [What the AI sees and writes: allowlist, preview/confirm, audit](../../decisions/0032-ai-access-allowlist-and-confirm.md)

## Risks
- **No AI app can be tested from CI.** The protocol (dynamic client registration, resource metadata,
  redirect addresses) differs between Claude, ChatGPT and Gemini and changes often. Mitigation: T2 ships
  behind the standard documents only, T8 is a PO check with a written checklist, and "which AI is supported"
  is whatever passes it (spec answer 1). Gemini's custom apps are English-only and not offered to Google
  Workspace accounts, per Google's help page at the time of planning; the guide says so.
- **The server cannot know the person said yes in the chat.** Controls: two-call shape, the AI apps' own
  approval prompt for write tools, hash-bound previews, rate limit, audit. State this in the consent text.
- **Prompt injection through file contents or notes.** Reads return the allowlist only; no tool follows
  content; writes need a preview the person's AI app asks them to approve; no destructive tool exists.
- **Open client registration can be spammed.** Capped number of unused clients, purged after 24 hours,
  nothing grants access until a manager consents.
- **Children's data reaches an AI provider chosen by the Huynh trưởng.** Terms and parental consent
  text change first (T7); the consent page says it; no real data before the PO accepts the new text
  (ADR 0010's gate, extended).
- **Workers free CPU (10 ms).** One query set per call like a page; the 100-row import limit stays;
  measured in T5.
- **Numbering.** ADRs are 0030–0032 because main took 0027–0029 (specs 015 and 013 follow-ups). Migration
  numbers are taken at build time from the latest on main.
