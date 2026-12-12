# 0023. Drive connection: one per unit, `drive.file`, refresh token encrypted in the database

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #99)

## Context
Spec 013: a manager connects **one** Google account (the unit's shared one) so the app can create
folders and files in its Drive. Scope `drive.file` only (the app sees only files it created);
asked only when the manager presses "Kết nối Drive"; login stays `openid email` (ADR 0008). The
app must keep working without a person present (a leader uploads or views days later), so it needs
a **refresh token**. ADR 0008 allows storing only emails and session hashes; this is the first
secret the app stores. Constitution VI. Workers free plan: 10 ms CPU, no file system (ADR 0009).

## Options
1. **Refresh token in a table, encrypted with AES-256-GCM using a key held as a Worker secret.**
   Pros: a database leak, backup or Neon history alone does not give access to Drive; WebCrypto
   is built in (no dependency, microseconds of CPU); one row per unit, deleted on disconnect or
   unit delete (cascade). Cons: our code to get right (nonce, AAD); losing the key means every unit
   must reconnect; key rotation is manual.
2. **Plain text in the table.** Pros: nothing to write. Cons: any database reader holds Drive
   access to children's documents; rejected (constitution VI).
3. **Store it in Workers KV / a secret store per unit.** Pros: separate from Postgres. Cons: a new
   binding and service; deleting with the unit needs extra code and can leave orphans; still
   needs encryption for the same reason.
4. **No refresh token: online access, the manager's own browser carries a short-lived token.**
   Pros: nothing stored. Cons: nobody else could upload or view; contradicts the spec.

## Decision
Option 1.
- Table `drive_connection` (one row per unit, `unit_id` primary key): Google account email
  (shown to the manager), `token_enc` (bytea: 12-byte nonce + ciphertext), `key_version`,
  `status` (`ok` | `lost`), root folder id, connected by and at. Row-level security
  `unit_isolation`; `ON DELETE CASCADE` from `unit`.
- Encryption: AES-256-GCM, key from secret `DRIVE_TOKEN_KEY` (32 random bytes, base64), nonce
  random per write, additional data = `unit:<id>:v<key_version>`, so a row copied to another
  unit does not decrypt. A missing or wrong key fails closed (Drive screens say "chưa cấu hình",
  nothing else breaks).
- The token is never logged, rendered, put in a debug payload (spec 008) or in the unit export
  (spec 006); a test greps the export and the feedback debug for it.
- OAuth flow separate from login: same Google client, its own callback route, scope
  `drive.file openid email`, `access_type=offline`, `prompt=consent`, PKCE/state/nonce through
  openid-client as in `google.ts`. The callback checks the signed-in person is a manager of that
  unit (the unit id travels in the flow cookie and is re-checked), that the granted scope
  contains `drive.file` (Google lets people untick scopes), and that a refresh token came back.
- One connection per unit: connecting while one exists is refused until the manager disconnects.
- Access tokens (about 1 hour) are fetched from the refresh token when needed and kept only in the
  isolate's memory, never in the database.
- `invalid_grant` from Google sets `status = 'lost'`; the Drive screens then say "Mất kết nối
  Drive, kết nối lại". Reconnecting with the same account regains the files the app created.
- Disconnect: revoke the token at Google (best effort), delete the connection row **and** the
  unit's `drive_file` / `drive_folder` rows (ADR 0024). Files stay on Drive (PO).
- The Google Cloud OAuth app must be **In production**: in "Testing" Google expires refresh tokens
  after 7 days. `drive.file` is not a sensitive scope, so no security review is needed; the
  consent screen text and the runbook list the steps (T9).

## Consequences
- Easier: leaks of the database or a backup do not leak Drive access; the secret is one
  value in the existing secrets process.
- Harder: a new secret to set, back up and rotate (runbook); if it is lost all units reconnect.
- Harder: the manager's disconnect forgets the app's file list; reconnecting the same account
  restores access to the files but not the list. Accepted; the disconnect page says so.
- ADR 0008's "store only email" now has one named exception: this table.
