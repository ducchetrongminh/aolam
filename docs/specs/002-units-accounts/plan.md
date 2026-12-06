# Plan 002: Units, accounts, login, roles

Spec: `./spec.md`. Depends on ADR 0006 (isolation), and on ADRs 0007 (stack), 0008 (login)
and 0009 (hosting), all Proposed. Acceptance criteria are referred to by the IDs in
"Testing" below, in spec order.

## Approach
A Next.js app in TypeScript with Drizzle and PostgreSQL (ADR 0007). Pages are Server
Components; every write is a Server Action validated with Zod, so forms work before
JavaScript loads. Client components only for "Chia sẻ" (Web Share API) and "Sao chép"
(Clipboard API), with a visible link as fallback.

**Identity and sessions (ADR 0008).** Google login through openid-client, with our own
`Session` table; a session holds only the verified, lowercased email. There is no user
table: a person exists in the data only as `Leader`, `AllowedEmail` or `JoinRequest`
rows, each inside one unit. The app role cannot read `Session` directly; it goes through
the session functions under Data, keyed by the hash of the cookie's token.

**Cookies.** Server Components cannot set cookies, so the Next.js middleware (`proxy.ts`
since Next.js 16) does it on every page request: it renews the session cookie's 30-day
lifetime (AC L6) and puts the unit of a `/u/<unit_id>/…` path first in `recent_units`.
The session row's expiry is extended in the database when the session is read.

**Code shape (for testing).** Each page and Server Action is a thin Next.js wrapper:
it reads the session cookie, then calls a plain function `(session, input)` that holds
all the logic. Integration tests call those plain functions directly; anything that
depends on cookies, redirects or Next.js itself is tested end to end with Playwright.

**Unit context and isolation (ADR 0006, ADR 0007).** Every unit page lives under
`/u/<unit_id>/…`, so the unit comes from the page itself, never from a session-wide
"selected unit" (AC L4). One function, `withUnit(session, unitId, fn)`, called by every unit page and every unit
Server Action (a layout does not protect the actions under it):
1. requires a session (otherwise redirect to login with `next`);
2. opens a transaction and sets `app.unit_id` to the URL's unit (transaction-local);
3. loads the active `Leader` with the session's email. If there is none (unit missing,
   never a member, Đã nghỉ, deleted), it rolls back and redirects to "Đơn vị của tôi"
   with one generic message. The response is the same for all of those cases (AC I2, L5);
4. computes roles from the database and passes them, with the transaction, to `fn`. Nothing about
   roles is cached in the session, so changes apply on the next request (AC P1, P2, P7,
   R4). These are the only role checks; plan 001 must reuse them, not recompute them:
   - `is_manager`: Thường vụ position or admin. Spec 002's manager actions and spec 001's
     Thường vụ rights.
   - `can_grant_key_roles`: Gia trưởng, Liên Đoàn trưởng, Thư ký or admin. Granting those
     positions and admin (spec 002) and chuyển Đoàn (spec 001), which the specs give to
     the same people.
   - `troops_in_charge`: Đoàn trưởng, Đoàn phó or giao tạm of each Đoàn (spec 001's
     "phụ trách").

Records are looked up by id **within the unit** (row-level security makes other units'
rows invisible), so an id from unit B under unit A's URL gives the same 404 as an id that
does not exist (AC I1). Pages without a unit (home, login, "Đơn vị của tôi", create
unit, join link) never set `app.unit_id` and read across units only through the SQL
functions listed under Data.

**Concurrency and invariants.** Writes that check a rule across rows lock the unit row
first (`SELECT … FOR UPDATE` on `Unit`), so two managers cannot both pass a check:
"email at most once per unit", "at most one holder", "at most 2 Đoàn phó", "at least one
active manager". Approving or rejecting a request deletes it with `DELETE … RETURNING`;
when no row comes back, the request was already handled (AC J10). Unique indexes back up
the rules that can be written as indexes.

**Landing after login (AC L2).** A long-lived cookie `recent_units` holds the ids of the
last 10 units opened on this device, newest first (a unit is also added when a join
request is sent from this device). After login: the first unit in the cookie where the
email is an active leader → that unit; else if exactly one active unit → it; else "Đơn
vị của tôi". The cookie grants nothing by itself.

**Expiry jobs.** `purge_expired()` (an owner function, see Data) deletes join requests
older than 30 days (AC J9) and expired sessions in every unit; run as the app role
without it, the policies would hide every row. The server's cron calls it daily with
`psql`, so no Node tooling is needed in the deployed image (T12). Pages and functions also treat requests older than 30 days
as absent, so the result is exact even if the job runs late.

**Terms (AC C1–C2).** The terms text is a separate spec that must be done before real use.
Until then the terms page shows a placeholder and version `draft`; the unit still records
who accepted which version and when, so nothing changes in code when real terms arrive
except the text and version string.

**Spec 001 overlap.** `Troop` (Đoàn) belongs to spec 001, but positions need it. T9
creates the `Troop` table with spec 001's fields (name, branch, unique name per unit) and
no screens; plan 001 adds the screens. Deleting a unit's last trace of Đoàn sinh (AC D3)
needs spec 001's `Member` table, so T11 waits for it. To make sure no Đoàn sinh can be
deleted with a unit in the meantime, `Member.unit_id` must be `ON DELETE RESTRICT` (the
database refuses), and T11's check ships in the same PR that adds `Member`. Spec 002's
own tables cascade from `Unit`, so deleting a unit with no Đoàn sinh removes everything
of it (AC D2).

## Data
All ids are UUIDs (not guessable, and the app can create a unit's id before inserting it).
`*` = personal data (constitution VI). Every table with `unit_id` has row-level security
with the policy `unit_id = NULLIF(current_setting('app.unit_id', true), '')::uuid`
(`Unit` uses `id`); the app role owns no table and has no bypass (ADR 0007).

| Table | Fields | Notes |
|---|---|---|
| `Province` | `code`, `name` | Reference data, no unit. Official 2-level administrative list (34 provinces), loaded by a data migration with its source cited |
| `Commune` (Phường/xã) | `code`, `name`, `province` | Same; about 3,300 rows |
| `Unit` | `id`, `name`, `commune`, `temple_address`, `join_token` (unique, random 128-bit), `created_at`, `terms_version`, `terms_accepted_at`, `terms_accepted_by_email`* | Spec "Đơn vị"; terms record per spec. Open question for the PO: what happens to `terms_accepted_by_email` when that leader is deleted (Risks) |
| `Leader` | `id`, `unit_id`, `email`*, `full_name`*, `dharma_name`*, `status` (active / inactive), `is_admin`, `created_at` | Unique (`unit_id`, `email`) |
| `Position` | `id`, `unit_id`, `leader`, `kind`, `troop` (null for Thường vụ) | `kind` ∈ unit_head, head_leader, deputy_head_leader, secretary, treasurer, troop_leader, assistant_troop_leader. Partial unique indexes: one per unit for unit_head, head_leader, secretary, treasurer; one troop_leader per troop; one row per (leader, troop) for troop positions (no one is both Đoàn trưởng and Đoàn phó). "At most 2 Đoàn phó" is checked under the unit lock. Cascade on `troop` delete (AC P10) |
| `TroopAssignment` (giao tạm) | `id`, `unit_id`, `leader`, `troop` | Unique (`leader`, `troop`); cascade on `troop` delete |
| `Troop` (spec 001) | `id`, `unit_id`, `name`, `branch` | Created in T9, screens in plan 001 |
| `AllowedEmail` | `id`, `unit_id`, `email`*, `created_at` | Unique (`unit_id`, `email`) |
| `JoinRequest` | `id`, `unit_id`, `email`*, `full_name`*, `dharma_name`*, `created_at` | Unique (`unit_id`, `email`); deleted on approve, reject, cancel, or after 30 days |
| `Session` | `token_hash`, `email`*, `expires_at` | No unit. The app role has no rights on it; only the session functions below touch it. Deleted at logout or expiry (ADR 0008) |

"Email at most once per unit" across `Leader`, `AllowedEmail` and `JoinRequest` is checked
in code under the unit lock; each table's own unique index is the backstop.

Owner functions (`SECURITY DEFINER`, owned by the owner role, written in custom SQL
migrations because Drizzle cannot declare functions). Each has `SET search_path =
pg_catalog, public`, `EXECUTE` revoked from `PUBLIC` and granted to the app role only.
None takes an email: they take `token_hash` (the hash of the session cookie's token) and
look the email up themselves, so even code that passes a wrong argument cannot act as
someone else.

| Function | Returns / does | Used by |
|---|---|---|
| `session_create(token_hash, email)` | Creates a 30-day session. The only function that takes an email: called right after Google's ID token is checked | Login (L1, L6) |
| `session_email(token_hash)` | The session's email, extending its expiry; nothing if expired | Every request |
| `session_delete(token_hash)` | Deletes the session | Logout (L7) |
| `purge_expired()` | Deletes expired sessions and join requests older than 30 days | Daily cron (J9) |
| `my_units(token_hash)` | Id and name of units where the email is an active leader; id, unit name of own pending requests | "Đơn vị của tôi", landing (L2, L3) |
| `unit_by_token(join_token, token_hash)` | Id, name, province, commune of the unit with that join token, or nothing; plus the caller's status there when logged in: none, allowlisted, pending, inactive, active. Lets the page skip the name form for pending, inactive and active people | Join link page (J2–J7) |
| `units_in_commune(code)` | Name, temple address, month/year created | Create unit page (C3, C4) |
| `join_unit(join_token, token_hash, full_name, dharma_name)` | One of: joined (allowlist matched, leader created, allowlist row removed), requested, already_pending, inactive, already_member; or invalid link | Join flow (J3–J7) |
| `cancel_my_request(request_id, token_hash)` | Deletes the request only if it is the caller's | "Đơn vị của tôi" (J9) |

Creating a unit needs no function. `createUnit` is the only code besides `withUnit` that
sets `app.unit_id`: it generates the new unit's id, sets it, and inserts `Unit`, the first
`Leader` (admin) and the chosen positions in one transaction.

## Screens / routes
Vietnamese UI (ADR 0002); one shared layout: unit name at the top of every unit page, a
menu with "Đơn vị của tôi" and "Đăng xuất", 360px wide, tap targets ≥ 44×44px.

| Route | Screen | Who |
|---|---|---|
| `/` | Home: login button; logged-in users go to their landing unit | Anyone |
| `/dang-nhap`, `/dang-nhap/google/callback`, `/dang-xuat` | Login (with in-app-browser help), callback, logout | Anyone |
| `/don-vi-cua-toi` | Đơn vị của tôi: own units, pending requests (cancel), "Tạo đơn vị mới", or the "Mở link đơn vị…" hint | Logged in |
| `/tao-don-vi` | Create unit: province → commune → existing units in that commune + reminder → form, terms checkbox | Logged in |
| `/dieu-khoan` | Terms text (placeholder until its spec); behind login like every page but `/` and `/j/<token>` (AC L1). The intro-page spec may make it public | Logged in |
| `/j/<token>` | Join link page: unit name, province, commune, login; then name form; "Đang chờ duyệt" / inactive / invalid link messages | Anyone |
| `/u/<unit>/` | Unit home: pending request count and single-manager reminder for managers | Active leader |
| `/u/<unit>/huynh-truong` | Leaders list (active); `?trang-thai=da-nghi` for managers | Active leader |
| `/u/<unit>/huynh-truong/<id>` | Leader detail: edit name/dharma name; managers: positions, admin, giao tạm, status, delete | Leader (own) / managers |
| `/u/<unit>/moi` | Mời Huynh trưởng: link, share, copy, "Đổi link"; allowlist add/remove | Managers |
| `/u/<unit>/yeu-cau` | Join requests: approve / reject | Managers |
| `/u/<unit>/thong-tin` | Unit info edit; "Xóa đơn vị" when no Đoàn sinh | Managers |
| `/u/<unit>/roi-don-vi` | Leave unit (confirm) | Active leader |

Paths are Vietnamese without diacritics because users see them in Zalo; code names stay
English (ADR 0004).

## Testing
Vitest against a real PostgreSQL, queries running as the app role. "Int" = an
integration test that calls the plain function behind a page or Server Action with a test
session (real database, row-level security, permissions). "E2E" = Playwright against the
production build, logging in through the test login of ADR 0008; it covers cookies,
redirects and each flow once through the browser.
"DB" = a test of SQL functions and policies directly. "UI" = a Playwright check in CI at
360px: no horizontal scroll, every link and button at least 44×44px, on every screen of the
task (run once per task, extended as screens are added). Google is mocked in tests; one
test covers the callback with a faked token response.

Every task that touches unit data also adds isolation tests (ADR 0006): for each of its
routes and actions, the same request with an id from unit B (where the user is also a
leader) under unit A's URL gives the same response as a non-existent id, and changes
nothing in B.

| AC | Spec criterion (short) | Test | Task |
|---|---|---|---|
| L1 | Not logged in → login, then back to the page | E2E, Int (`withUnit` without session) | T2, T3 |
| L2 | Landing order: most recent unit on device still active in → only unit → Đơn vị của tôi | Int | T3 |
| L3 | Đơn vị của tôi: units, pending requests with cancel, create; empty-state hint, no other names | Int, DB | T3, T5 |
| L4 | Page acts on its own unit; old tab of A saves into A | Int | T3 |
| L5 | Đã nghỉ / deleted mid-work → next request blocked, back to Đơn vị của tôi; other units fine | Int | T3, T7 |
| L6 | Login lasts 30 days from last use | DB (`session_email` expiry, renewal), E2E (cookie renewed) | T2 |
| L7 | Logout ends the session on that device | E2E, DB | T2 |
| C1 | Create unit with all fields → first leader, admin, chosen positions, enters unit | Int | T4 |
| C2 | Missing field / terms not accepted → error per field; terms viewable | Int | T4 |
| C3 | Existing units in the chosen commune, with reminder, no buttons | Int, DB | T4 |
| C4 | Exact duplicate allowed; nothing else of the other unit visible | Int, DB | T4 |
| C5 | New unit empty, link exists | Int | T4 |
| J1 | Mời Huynh trưởng: link, share, copy | Int, UI | T5 |
| J2 | Valid link (logged out): name, province, commune, login only; old link: error only | Int | T5 |
| J3 | Allowlisted email → name form → joins; leaves allowlist | Int, DB | T5 |
| J4 | Other email → request → "Đang chờ duyệt"; sees nothing | Int, DB | T5 |
| J5 | Pending person opens link → "Đang chờ duyệt", no second request | Int, DB | T5 |
| J6 | Đã nghỉ person opens link → no request, told to ask a manager | Int, DB | T5 |
| J7 | Active in A opens A → enters; opens B → normal flow, A unaffected | Int | T5 |
| J8 | Manager sees requests (name, dharma name, email, time); approve / reject | Int | T6 |
| J9 | Cancel own request; requests older than 30 days deleted | Int, DB (job) | T5, T6 |
| J10 | Two managers handle one request → first wins, one leader record | Int (two sequential handlers on the same request; DB unique backstop) | T6 |
| J11 | Manager home shows pending count | Int | T6 |
| J12 | Allowlist add: valid format, not already in unit (with the right hint), case-insensitive; remove if not joined | Int | T5 |
| J13 | Đổi link: old link dead; requests and allowlist kept | Int | T5 |
| U1 | Edit unit info: required fields; new name shown everywhere; listed under new commune | Int, DB | T7 |
| P1 | Assign Thường vụ position → rights from next request | Int: manager routes; unit test of `is_manager` and `can_grant_key_roles` per position. Spec 001 actions (incl. chuyển Đoàn) tested in plan 001 with the same flags | T8 |
| P2 | Grant admin → manager with all Thường vụ rights | As P1 | T8 |
| P3 | Liên Đoàn phó / Thủ quỹ cannot grant key positions or admin; no self-grant | Int | T8 |
| P4 | Single-holder position taken → refused, holder named | Int, DB (index) | T8, T9 |
| P5 | Not Đoàn trưởng and Đoàn phó of the same Đoàn | Int, DB (index) | T9 |
| P6 | Đoàn positions or giao tạm → in charge; giao tạm to someone already in charge refused | Int | T9 |
| P7 | Removing a position / admin / giao tạm → rights gone next request | Int | T8, T9 |
| P8 | Change that leaves no active manager → refused with reason | Int | T7, T8 |
| P9 | Only one active manager → reminder on their home page | Int | T8 |
| P10 | Deleting a Đoàn removes its positions and giao tạm | DB (cascade) | T9 |
| P11 | Non-manager denied every manager action, also by direct request; buttons hidden | Int (each manager Server Action called directly without rights) | T5–T10 |
| R1 | Leaders list: active, sorted by given name then family name, with details | Int | T7 |
| R2 | Đã nghỉ list (managers); reactivating gives no positions | Int | T7 |
| R3 | Edit own name; managers edit anyone's; others refused | Int | T7 |
| R4 | Set Đã nghỉ → no access next request, loses roles, profile kept; other units fine | Int | T7 |
| R5 | Delete leader (confirm) → as R4 and no data of them left; Đoàn sinh untouched | Int, DB | T7 |
| D1 | Leave unit → Đã nghỉ there; last manager can't leave | Int | T7 |
| D2 | Delete unit without Đoàn sinh: two confirmations (type the name); nothing left; link dead | Int, DB (all tables empty for that unit) | T10 |
| D3 | Unit with Đoàn sinh: no button; direct request refused | Int | T11 |
| I1 | Ids of unit B under unit A's page = non-existent; also when a leader of both | Int (per task) | T3–T10 |
| I2 | Opening unit B's URL without being active there = non-existent unit | Int | T3 |
| I3 | Leader of A and B: only the open unit's data; A's leaders don't see B | Int | T3, T7 |
| I4 | No page lists or suggests other units, except the allowed places | DB (each function returns only allowed columns), Int; catalog test that every `unit_id` table has row-level security and the app role cannot bypass it | T1, T3, T4, T5 |
| G1 | Vietnamese UI, 360px, 44×44px targets | UI, review | T1–T10 |

## Decisions
- ADR 0006: unit isolation (Proposed; needs acceptance).
- ADR 0007: TypeScript, Next.js, Drizzle, PostgreSQL with row-level security (Proposed;
  needs the PO to amend constitution VIII first).
- ADR 0008: Google login with openid-client, own sessions, no user table (Proposed).
- ADR 0009: hosting on a server in Vietnam (Proposed; blocks only T12).

## Risks
- **Zalo's in-app browser may block Google login.** Google refuses OAuth inside embedded
  browsers. Most users arrive from a Zalo link. Mitigation in T2/T5: detect in-app
  browsers and guide users to Chrome/Safari; must be tried on real Android and iOS phones
  before launch. If it is worse than expected, the PO may need to reconsider the
  login method (spec change).
- **Row-level security is only as good as its setup.** Mitigations: app role without
  ownership or bypass, catalog test, tests running as the app role,
  isolation tests per task, `/security-review` on every task touching data.
- **Legal: personal data of children, processor role, data location.** No real data before
  the legal review, the terms spec and a tested restore (ADR 0009).
- **Administrative list changes.** The 2025 two-level list may still be amended; units
  keep the code they chose, and a migration can rename or merge communes.
- **Email as identity** (ADR 0008): an email change locks a leader out until a spec adds
  a way to update it.
- **Spec 001 coupling:** T9 creates `Troop` ahead of plan 001; plan 001 must reuse it,
  not redefine it.
- **Terms record vs deleting a leader (question for the PO).** The unit records who
  accepted the terms (spec, "Đơn vị"), but deleting a leader must leave "không còn dữ liệu
  nào của người đó trong đơn vị" (AC R5). If the creator is deleted, the two rules collide.
  Options: (a) keep the email in the terms record as legal proof of consent, the one
  exception to R5 (recommended: consent records are what the law asks the controller to
  be able to show); (b) erase it and keep only version and time. Until the PO answers, T7
  builds (a) and the PR says so.
- **"Store nothing" reading:** we treat the login session (email, expires, deleted on
  logout) as not "storing something about them". If the PO reads the spec more strictly,
  sessions would have to live in a signed cookie instead (weaker logout).
