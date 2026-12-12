# 0031. AI connection data, tokens and expiry

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #106)

## Context
ADR 0030 chooses our own OAuth in Postgres. Spec 016 requires: a connection per unit tied to the manager
who granted it, shown in a list, revocable at once, expiring (PO, 2026-12-12: renewed on use, at most 90
days from grant; not used for 30 days → expired), ended automatically when the grantor leaves the unit,
and removed with the unit. OAuth calls arrive before any unit is known, so they cannot use `withUnit`
(ADR 0006). ADR 0008 keeps only SHA-256 of session tokens and gives the app role no rights on `session`.

## Options
1. **Random opaque tokens, only their SHA-256 stored; unit-scoped `ai_connection` with RLS for everything
   the unit sees; owner-owned `SECURITY DEFINER` functions for the pre-unit steps** (register client,
   issue/use code, look up and rotate tokens). Pros: same pattern as sessions (ADR 0008) and Drive (ADR
   0023); a database leak gives no usable token; revoke is `UPDATE`; cascade delete with the unit; no
   key to manage. Cons: a lookup per call (one indexed query by hash); functions to write and test.
2. **Signed stateless tokens (JWT) with a secret in the Worker.** Pros: no lookup. Cons: revocation and
   "grantor left" need a lookup anyway; a new secret to rotate; a leaked secret mints tokens for every unit.
3. **Encrypted tokens in the table (like ADR 0023).** Pros: could be shown again. Cons: we never need to
   show or replay them; hashing is simpler and strictly safer.
4. **Tokens never expire, revoke only by hand.** Pros: least code. Cons: contradicts the spec.

## Decision
Option 1 (proposed).
- Tables: `ai_client`, `ai_auth_code` (owner functions only, app role has no rights), `ai_connection`,
  `ai_preview`, `ai_audit` (unit tables, RLS `unit_isolation`, `ON DELETE CASCADE` from `unit`). Columns
  are in plan 016 "Data".
- Tokens: 256 random bits as hex; access token lives 1 hour; refresh token rotates on every use (the old
  one stops working; reuse of an old refresh token revokes the connection). Codes live 10 minutes and are
  used once.
- Lifetime: `expires_at = created_at + 90 days` (never extended), `idle_until = last_used_at + 30 days`
  (extended by each call). Alive = not revoked, now < `expires_at`, now < `idle_until`. Expiry is checked
  on every call, so no job is needed for correctness; the purge job only deletes dead rows 30 days later.
- "Grantor left": on each call the guard re-checks the grantor is an active manager of the unit (same
  query as `unitGuard`); if not, it sets `revoked_at`, `revoked_reason = 'left'` and answers 401. No
  trigger on `member` or `account`.
- Revoke by the manager (own connections; Thường vụ and Quản trị viên: any of the unit) sets `revoked_at`;
  the next call fails.
- Rate limit: `window_start` and `calls` on the connection row, 100 calls per 10 minutes (proposed), reset
  by the guard in the same transaction; over the limit → refused, nothing else touched.
- Client registration: public clients only (`token_endpoint_auth_method: none`), at most 200 unused
  clients at a time, purged after 24 hours if no connection uses them; registering grants nothing.
- Token hashes never appear in logs, exports (spec 006), feedback debug (spec 008) or any page; tests grep.

## Consequences
- Easier: leak-resistant, no new secret, same isolation story as every unit table.
- Harder: one extra query per AI call; the pre-unit functions are code that must be right; 100 calls per 10
  minutes may need tuning after real use (a PO-visible number in one constant).
