# Tasks 016: AI connection

Plan: `./plan.md`. Tick a task in the PR that completes it. AC IDs are from the plan's "Testing" table.
ADRs 0030–0032 are Accepted (PO, 2026-12-12); tasks can start in order once this plan is merged. Each task updates `docs/domain/glossary.md` with the code
names it introduces and runs `/security-review` before its PR; screen tasks run `/uiux`, a static mock-up
approved by the PO and the phone/laptop screenshot review (shown in the session, never committed).

- [x] T1 Data and owner functions: migration, `ai_*` tables with RLS and cascade, `SECURITY DEFINER`
  functions for client registration, code issue and use, token lookup and rotation, revoke; app role gets
  no rights on `ai_client` / `ai_auth_code`; `purge_expired()` extended; `APP_FUNCTIONS` and the catalog
  test updated — covers Q1 (database side), K4 (clock rules), J3 (shape)
- [x] T2 OAuth server: metadata documents, `POST /oauth/register`, `/oauth/authorize` (login redirect, unit
  picker, consent page, `frame-ancestors 'none'`, Origin check), `/oauth/token` (PKCE S256 only, refresh
  rotation, resource binding), `/oauth/revoke`; `test/fake-ai.ts` — covers K2, K3, K4
- [x] T3 Guard and MCP shell: extract `loadUnitContext` from `unitGuard`; `src/ai-guard.ts` (bearer → connection →
  unit, re-check grantor, suspended unit, lazy revoke, rate limit, audit row); `src/mcp.ts` JSON-RPC
  (`initialize`, `tools/list`, `tools/call`, `ping`); read tools `describe_schema`, `list_troops`,
  `list_members` with the allowlist (ADR 0032) — covers K5, Q1, Q2, Q3, Q4, J1, J2, J3
- [x] T4 "Kết nối AI" page: guide per AI (Claude, ChatGPT, Gemini), address to paste, connection list with
  state and "Thu hồi", audit log view, unit menu entry, 403 for non-managers; `/uiux` — covers K1, J4, G1
- [x] T5 Import tools: `commitImport` extracted from `import.tsx`; JSON rows → `Row[]` adapter that drops
  phone and address as write-only fields; `preview_import`, `confirm_import`, `ai_preview`; CPU time of a 100-row preview
  recorded — covers N1, N2, N3, N4, N5, Q5
- [x] T6 Edit tools: `validateMemberChange` extracted from `doan-sinh-form.tsx`; `preview_member_edit`,
  `confirm_member_edit` with old → new diff and optimistic check — covers S1, S2
- [x] T7 Terms and consent: agent drafts the change to `/dieu-khoan` (AI provider as a recipient, user-chosen
  provider, outside Vietnam); no parental consent template (units own it, PO 12/12/2026); PO approves the wording; spec 010 guide
  article "Dùng trợ lý AI" — no code AC; gate for real data
- [x] T8 Real-client check and runbook: `docs/operations/runbook.md` section (connect, revoke, rotate,
  what to do when a provider changes its flow) and the PO checklist for Claude, ChatGPT, Gemini (connect,
  list, import a fixture file, edit, revoke); Playwright e2e of the page and consent screen — covers G1;
  records which AIs passed
