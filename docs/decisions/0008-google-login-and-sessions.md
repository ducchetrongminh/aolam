# 0008. Google login and sessions without a user table

- Status: Accepted
- Date: 2026-12-06
- Decider: product owner (accepted 2026-12-07, PR #9)

## Context
Spec 002 (Approved): Huynh trưởng log in only with Google (PO). A login lasts 30 days
from the last use on that device; logging out ends it on that device. One Google account
may be a leader in several units, with a separate leader record in each unit, matched by
email. "Người đã đăng nhập mà chưa thuộc đơn vị nào và chưa gửi yêu cầu nào thì ứng dụng
không lưu gì về họ" — the app must store nothing about someone who logged in but has no
unit and no pending request.

Most users open the unit link from Zalo. Google refuses sign-in inside embedded in-app
browsers ("disallowed_useragent"), which may include Zalo's; users then have to open the
link in Chrome or Safari.

## Options
1. **Better Auth, or Auth.js with a database adapter.** Pros: the most used TypeScript
   login libraries (both work with Hono); configuration only. Cons: they create a user row (and an
   account row) for everyone who ever logs in, which conflicts with "store nothing"
   unless we purge them; they bring flows we don't need (passwords, email links, account
   linking) that must stay switched off.
2. **Auth.js without a database adapter (sessions in an encrypted cookie).** Pros:
   configuration only; stores nothing on the server at all. Cons: logout only clears the
   cookie on that device (enough for AC L7), but a copied cookie stays valid until it
   expires and cannot be revoked; a role change still has to be read from the database
   anyway. Auth.js v5 stayed in beta for years and its team has since joined Better
   Auth, so its future is uncertain.
3. **openid-client (a certified OpenID Connect client library) for the Google flow + our
   own session table; the verified email is the identity; no user table.** Pros: nothing
   is stored about a person except their session row, which expires, can be revoked, and
   is deleted at logout; the leader record per unit (`Leader.email`) is the only profile,
   as the spec describes. The library checks state, nonce, PKCE and the whole ID token
   (signature, issuer, audience, expiry), so we write no token checks ourselves. Cons:
   we own the session code (about 60 lines plus the session functions of ADR 0007), so it
   needs careful tests and `/security-review`.
4. **Arctic (a smaller OAuth 2.0 client) + our own session table.** Same as option 3,
   but Arctic does not check the ID token: we would hand-write the claim checks.
5. **Google Identity Services button (browser script posts an ID token; the server
   verifies it).** Pros: no redirect. Cons: depends on Google's JavaScript and
   third-party cookies; One Tap behaves badly in in-app browsers; the server still needs
   the same session code as option 3.

## Decision
Option 3.
- Scopes `openid email` only (no name, no photo: constitution VI). Accept only tokens with
  `email_verified`; store the email lowercased.
- Authorization code flow with PKCE, `state` and `nonce`, all checked by openid-client,
  which also checks the issuer against Google's discovery document
  (`https://accounts.google.com`). No hand-written token checks.
- Server-side sessions in a `Session` table: the cookie holds a random 256-bit token, the
  table stores only its SHA-256 hash, the email and the expiry. Cookie `Secure`,
  `HttpOnly`, `SameSite=Lax`; logout deletes the row. 30 days from last use: the database
  expiry is extended when the session is read, and a Hono middleware re-sets the
  cookie's lifetime on every request. The app role
  reaches the table only through owner functions (ADR 0007); a daily purge removes
  expired rows.
- The session holds only the email (no user table). Unit access and roles are read from
  the database on every request, so a revoked role or a "Đã nghỉ" status takes effect
  on the next request.
- After login the user returns to the page they first asked for (same-site paths only).
- A separate long-lived cookie remembers the units recently opened on the device (unit
  ids only, newest first) for spec 002's landing rule; it survives logout and grants
  nothing by itself.
- When the browser looks like an in-app browser (Zalo, Facebook and similar), the login
  page explains in Vietnamese how to open the link in Chrome or Safari, and on Android
  offers a button that opens Chrome directly.
- A test login (no Google) exists for local runs, screenshots and end-to-end tests, which
  run against the built Worker locally (`wrangler dev`). Its route answers only when
  `TEST_LOGIN=1` is set and `APP_ENV` is not `production`, checked on every request
  (Workers have no startup step); otherwise it is a 404. The deploy workflow fails if
  the production configuration sets `TEST_LOGIN`. Tests check both.

## Consequences
- Easier: no user table to protect or purge; no password flows; identity is exactly the
  spec's "email (tài khoản Google)".
- Harder: if a Google account's email changes (rare; possible with Google Workspace or
  non-Gmail addresses), the person loses access until a manager updates them. Spec 002
  has no "change email" action; that needs a spec change if it happens in practice.
- Harder: someone who gets a recycled address (a deleted Workspace account re-created for
  another person) would inherit its leader records. Accepted for now; Google's `sub` could
  be stored on the leader record later.
- The project needs a Google Cloud project (OAuth consent screen and client) owned by the
  community project, and a domain for the redirect address.
- The in-app-browser screen is part of the join flow and must be tested on real phones
  (Zalo on Android and iOS) before launch.
