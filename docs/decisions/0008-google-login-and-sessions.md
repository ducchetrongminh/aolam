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
1. **django-allauth with Django's user model.** Pros: the most used Django login library;
   configuration only. Cons: creates a user row (and a social-account row) for everyone who
   ever logs in, which conflicts with "store nothing" unless we purge them; brings
   password, email-confirmation and signup flows we must switch off.
2. **Authlib's Django OpenID Connect client + Django sessions; the verified email is the
   identity; no user table.** Pros: nothing is stored about a person except their
   session row, which expires and is deleted at logout; the leader record per unit
   (`Leader.email`) is the only profile, as the spec describes. Authlib handles state,
   nonce and ID token checks, so we don't write any token checking ourselves. Cons: we
   write the login and logout views ourselves (one short module); Django's `User`,
   `login_required` and admin login are not used.
3. **Google Identity Services button (browser script posts an ID token; server verifies
   with google-auth).** Pros: no redirect. Cons: depends on Google's JavaScript and
   third-party cookies; One Tap behaves badly in in-app browsers; the server still needs
   the same session code as option 2.

## Decision
Option 2 (proposed).
- Scopes `openid email` only (no name, no photo: constitution VI). Accept only tokens with
  `email_verified`; store the email lowercased.
- Server-side database sessions (Django's default): cookie `Secure`, `HttpOnly`,
  `SameSite=Lax`; 30-day expiry renewed on each request; logout deletes the session row.
  A daily job removes expired sessions.
- The session holds only the email. Unit access and roles are read from the database on
  every request, so a revoked role or a "Đã nghỉ" status takes effect on the next request.
- After login the user returns to the page they first asked for (same-site paths only).
- A separate long-lived cookie remembers the units recently opened on the device (unit
  ids only, newest first) for spec 002's landing rule; it survives logout and grants
  nothing by itself.
- When the browser looks like an in-app browser (Zalo, Facebook and similar), the login
  page explains in Vietnamese how to open the link in Chrome or Safari, and on Android
  offers a button that opens Chrome directly.
- A development-only fake login (no Google) exists for local runs and screenshots. It is
  only registered when `DEBUG` is on, and a test checks that it is absent otherwise.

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
