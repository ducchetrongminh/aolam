# 0008. Google login and sessions without a user table

- Status: Proposed
- Date: 2026-12-06
- Decider: product owner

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
1. **A full auth library (Auth.js or Better Auth) with its database adapter.**
   Pros: the most used login libraries for Next.js; configuration only. Cons: they create
   a user row (and an account row) for everyone who ever logs in, which conflicts with
   "store nothing" unless we purge them; they bring flows we don't need (passwords,
   email links, account linking) that we must switch off and keep switched off.
2. **Arctic (a small, widely used OAuth 2.0 client library) for the Google flow + our own
   session table; the verified email is the identity; no user table.** Pros: nothing is
   stored about a person except their session row, which expires and is deleted at
   logout; the leader record per unit (`Leader.email`) is the only profile, as the spec
   describes. Arctic handles the authorization URL, PKCE and the code exchange; we check
   state and the ID token's claims. Cons: we own about 100 lines of login, session and
   logout code, so they need careful tests and `/security-review`.
3. **Google Identity Services button (browser script posts an ID token; the server
   verifies it).** Pros: no redirect. Cons: depends on Google's JavaScript and
   third-party cookies; One Tap behaves badly in in-app browsers; the server still needs
   the same session code as option 2.

## Decision
Option 2 (proposed).
- Scopes `openid email` only (no name, no photo: constitution VI). Accept only tokens with
  `email_verified`; store the email lowercased.
- Authorization code flow with PKCE and a `state` cookie. The ID token comes straight
  from Google's token endpoint over TLS; we still check its issuer, audience, expiry and
  `email_verified`.
- Server-side sessions in a `session` table: the cookie holds a random 256-bit token, the
  table stores only its SHA-256 hash, the email and the expiry. Cookie `Secure`,
  `HttpOnly`, `SameSite=Lax`; 30-day expiry renewed on use; logout deletes the row. A
  daily job removes expired sessions.
- The session holds only the email (no user table). Unit access and roles are read from the database on
  every request, so a revoked role or a "Đã nghỉ" status takes effect on the next request.
- After login the user returns to the page they first asked for (same-site paths only).
- A separate long-lived cookie remembers the units recently opened on the device (unit
  ids only, newest first) for spec 002's landing rule; it survives logout and grants
  nothing by itself.
- When the browser looks like an in-app browser (Zalo, Facebook and similar), the login
  page explains in Vietnamese how to open the link in Chrome or Safari, and on Android
  offers a button that opens Chrome directly.
- A development-only fake login (no Google) exists for local runs and screenshots. It is
  only active when `NODE_ENV` is not `production` and an explicit environment flag is
  set; a test checks that it is absent in a production build.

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
