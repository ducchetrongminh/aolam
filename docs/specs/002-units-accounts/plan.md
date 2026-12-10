# Plan 002: Units, accounts, login, roles

Spec: `./spec.md`. Depends on ADRs 0006 (isolation), 0007 (stack), 0008 (login) and 0009
(hosting), all Accepted. Acceptance criteria are referred to by the IDs in
"Testing" below, in spec order.

## Approach
A Hono app in TypeScript on Cloudflare Workers, with Drizzle and PostgreSQL (ADR 0007,
ADR 0009). Pages are HTML rendered on the server with Hono JSX; every form posts to a
normal route that validates its input with Zod, so everything works without JavaScript.
Small inline scripts only for "Chia sẻ" (Web Share API) and "Sao chép" (Clipboard API),
with a visible link as fallback.

**Identity and sessions (ADR 0008).** Google login through openid-client, with our own
`Session` table; a session holds only the verified, lowercased email. There is no user
table: a person exists in the data only as `Leader`, `AllowedEmail` or `JoinRequest`
rows, each inside one unit. The app role cannot read `Session` directly; it goes through
the session functions under Data, keyed by the hash of the cookie's token.

**Cookies.** A Hono middleware on every request renews the session cookie's 30-day
lifetime (AC L6) and puts the unit of a `/don-vi/<unit_id>/…` path first in `recent_units`.
The session row's expiry is extended in the database when the session is read.

**Unit context and isolation (ADR 0006, ADR 0007).** Every unit page lives under
`/don-vi/<unit_id>/…`, so the unit comes from the page itself, never from a session-wide
"selected unit" (AC L4). One function, `withUnit(session, unitId, fn)`, called
by every unit route (pages and form posts alike):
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
without it, the policies would hide every row. A daily Workers cron trigger calls it. Pages and functions also treat requests older than 30 days
as absent, so the result is exact even if the job runs late.

**Terms (AC C1–C2).** The terms text is a separate spec that must be done before real use.
Until then the terms page shows a placeholder and version `draft`; the unit still records
who accepted which version and when, so nothing changes in code when real terms arrive
except the text and version string.

**Spec 001 overlap.** `Troop` (Đoàn) belongs to spec 001, but positions and "Tạo đơn vị" need it. T4
creates the `Troop` table with spec 001's fields (name, branch, gender, unique name per unit) and
no screens; plan 001 adds the screens. Deleting a unit's last trace of Đoàn sinh (AC D3)
needs spec 001's `Member` table, so T11 waits for it. To make sure no Đoàn sinh can be
deleted with a unit in the meantime, the PR that adds Đoàn sinh (plan 001 T2) adds a `BEFORE
DELETE ON unit` trigger that refuses while any `member` with `kind = doan_sinh` exists (the
database refuses; `ON DELETE RESTRICT` no longer works because Huynh trưởng rows share the table,
ADR 0011), and T11's check ships in the same PR. Spec 002's
own tables cascade from `Unit`, so deleting a unit with no Đoàn sinh removes everything
of it (AC D2).

## Members and accounts (ADR 0011, added 2026-12-08; task T13)
`Leader` below is split: `Member` (every member of the unit, `kind` = `doan_sinh` or
`huynh_truong`: names, status, later the profile of spec 001) and `Account` (`member_id`,
`email`, `is_admin`; exists only for people who log in). Read "Leader" in this plan as a
`Member` of kind `huynh_truong` with an `Account`. `Position` and `TroopAssignment` point at
`Member`; `Leader.status` becomes `Member.status`; login needs an `Account` and an active
member. `unitGuard`, `rolesOf`, `my_units`, `join_unit`, `retire()` and the leaders pages change
accordingly, behaviour for users does not. T13 does it in one PR: migration of test data,
code, tests (the isolation and role tests of T3–T10 rerun unchanged in meaning), glossary.

## Data
All ids are UUIDs (not guessable, and the app can create a unit's id before inserting it).
`*` = personal data (constitution VI). Every table with `unit_id` has row-level security
with the policy `unit_id = NULLIF(current_setting('app.unit_id', true), '')::uuid`
(`Unit` uses `id`); the app role owns no table and has no bypass (ADR 0007).

| Table | Fields | Notes |
|---|---|---|
| `Province` | `code`, `name` | Reference data, no unit. Official 2-level administrative list (34 provinces), loaded by a data migration with its source cited |
| `Commune` (Phường/xã) | `code`, `name`, `province` | Same; about 3,300 rows |
| `Unit` | `id`, `name`, `commune`, `temple_name`, `temple_address`, `join_token` (unique, random 128-bit), `created_at`, `terms_version`, `terms_accepted_at`, `terms_accepted_by_email`* | Spec "Đơn vị"; terms record per spec. `terms_accepted_by_email` is kept when that leader is deleted (PO, Risks) |
| `Leader` | `id`, `unit_id`, `email`*, `full_name`*, `dharma_name`*, `status` (active / inactive), `is_admin`, `created_at` | Unique (`unit_id`, `email`) |
| `Position` | `id`, `unit_id`, `leader`, `kind`, `troop` (null except for Đoàn trưởng, Đoàn phó) | `kind` ∈ unit_head, head_leader, deputy_head_leader, secretary, treasurer, troop_leader, assistant_troop_leader, trainee_leader (Huynh trưởng Tập sự, no rights). Partial unique indexes: one per unit for unit_head, head_leader, secretary, treasurer; one troop_leader per troop; one row per (leader, troop) for troop positions (no one is both Đoàn trưởng and Đoàn phó). "At most 2 Đoàn phó" is checked under the unit lock. Cascade on `troop` delete (AC P10) |
| `TroopAssignment` (giao tạm) | `id`, `unit_id`, `leader`, `troop` | Unique (`leader`, `troop`); cascade on `troop` delete |
| `Troop` (spec 001) | `id`, `unit_id`, `name`, `branch`, `gender` | Created in T4 (the create page enters the first Đoàn), screens in plan 001. Name unique per unit ignoring case and extra spaces (index) |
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
| `purge_expired()` | Deletes expired sessions and join requests older than 30 days | Daily cron trigger (J9) |
| `my_units(token_hash)` | Rows of `kind` (`member` or `pending`), unit id, unit name, request id (pending only): units where the email is an active leader, and its own pending requests | "Đơn vị của tôi", landing (L2, L3) |
| `unit_by_token(join_token, token_hash)` | Id, name, province, commune of the unit with that join token, or nothing; plus the caller's status there when logged in: none, allowlisted, pending, inactive, active. Lets the page skip the name form for pending, inactive and active people | Join link page (J2–J7) |
| `units_in_commune(code)` | Unit name, temple name, temple address | Create unit page (C3, C4) |
| `join_unit(join_token, token_hash, full_name, dharma_name)` | One of: joined (allowlist matched, leader created, allowlist row removed), requested, already_pending, inactive, already_member; or invalid link | Join flow (J3–J7) |
| `cancel_my_request(request_id, token_hash)` | Deletes the request only if it is the caller's | "Đơn vị của tôi" (J9) |

Creating a unit needs no function. `createUnit` is the only code besides `withUnit` that
sets `app.unit_id`: it generates the new unit's id, sets it, and inserts `Unit`, the first
`Leader` (admin) and the chosen positions in one transaction.

## Screens / routes
Vietnamese UI (ADR 0002); one shared layout: unit name at the top of every unit page, a
menu with "Đơn vị của tôi" and "Đăng xuất". Mobile first: 360px up, then wider layouts from
the `md` breakpoint (768px) to 1920px; tap targets ≥ 44×44px at every size.

| Route | Screen | Who |
|---|---|---|
| `/` | Home: login button; logged-in users go to their landing unit | Anyone |
| `/dang-nhap`, `/dang-nhap/google/phan-hoi`, `/dang-xuat` | Login (with in-app-browser help), callback, logout | Anyone |
| `/don-vi-cua-toi` | Đơn vị của tôi: own units, pending requests (cancel), "Tạo đơn vị mới", or the "Mở link đơn vị…" hint | Logged in |
| `/tao-don-vi` | Create unit: province → commune → existing units in that commune + reminder → form, terms checkbox | Logged in |
| `/dieu-khoan` | Terms text (placeholder until its spec); behind login like every page but `/` and `/tham-gia/<token>` (AC L1). The intro-page spec may make it public | Logged in |
| `/tham-gia/<token>` | Join link page: unit name, province, commune, login; then name form; "Đang chờ duyệt" / inactive / invalid link messages | Anyone |
| `/don-vi/<unit>/` | Unit home: pending request count and single-manager reminder for managers | Active leader |
| `/don-vi/<unit>/huynh-truong` | Leaders list (active); `?trang-thai=da-nghi` for managers | Active leader |
| `/don-vi/<unit>/huynh-truong/<id>` | Leader detail: edit name/dharma name; managers: positions, admin, giao tạm, status, delete | Leader (own) / managers |
| `/don-vi/<unit>/moi` | Mời Huynh trưởng: link, share, copy, "Đổi link"; allowlist add/remove | Managers |
| `/don-vi/<unit>/yeu-cau` | Join requests: approve / reject | Managers |
| `/don-vi/<unit>/thong-tin` | Unit info edit; "Xóa đơn vị" when no Đoàn sinh | Managers |
| `/don-vi/<unit>/roi-don-vi` | Leave unit (confirm) | Active leader |

Paths are Vietnamese without diacritics and hyphenated (`don-vi`, `tao-don-vi`; PO, 2026-12-07: no `u`, `j` or English words) because users see them in Zalo; code names stay
English (ADR 0004).

## Testing
Vitest against a real PostgreSQL, queries running as the app role. "Int" = an
integration test that sends a request through the Hono app (`app.request()`) with a test
session cookie (real routes, middleware, cookies, database, row-level security,
permissions). "E2E" = Playwright against the built Worker running locally (`wrangler
dev`), logging in through the test login of ADR 0008; it covers each flow once through
the browser.
"DB" = a test of SQL functions and policies directly. "UI" = a Playwright check in CI at
360px (phone) and 1280px (desktop): no horizontal scroll, every link and button at least 44×44px, on every screen of the
task (run once per task, extended as screens are added). Google is mocked in tests; one
test covers the callback with a faked token response.

Every task that touches unit data also adds isolation tests (ADR 0006): for each of its
routes and actions, the same request with an id from unit B (where the user is also a
leader) under unit A's URL gives the same response as a non-existent id, and changes
nothing in B.

| AC | Spec criterion (short) | Test | Task |
|---|---|---|---|
| L1 | Not logged in → login, then back to the page | Int, E2E | T2, T3 |
| L2 | Landing order: most recent unit on device still active in → only unit → Đơn vị của tôi | Int | T3 |
| L3 | Đơn vị của tôi: units, pending requests with cancel, create; empty-state hint, no other names | Int, DB | T3, T5 |
| L4 | Page acts on its own unit; old tab of A saves into A | Int | T3 |
| L5 | Đã nghỉ / deleted mid-work → next request blocked, back to Đơn vị của tôi; other units fine | Int | T3, T7 |
| L6 | Login lasts 30 days from last use | DB (`session_email` expiry, renewal), Int (cookie renewed) | T2 |
| L7 | Logout ends the session on that device | Int, DB | T2 |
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
| P5 | Not Đoàn trưởng and Đoàn phó of the same Đoàn | Int, DB (index) | T4, T9 |
| P6 | Đoàn positions or giao tạm → in charge; giao tạm to someone already in charge refused | Int | T9 |
| P7 | Removing a position / admin / giao tạm → rights gone next request | Int | T8, T9 |
| P8 | Change that leaves no active manager → refused with reason | Int | T7, T8 |
| P9 | Only one active manager → reminder on their home page | Int | T8 |
| P10 | Deleting a Đoàn removes its positions and giao tạm | DB (cascade) | T4 |
| P11 | Non-manager denied every manager action, also by direct request; buttons hidden | Int (each manager route posted directly without rights) | T5–T10 |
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
| G1 | Vietnamese UI, phone and desktop, 44×44px targets | UI, review | T1–T10 |

## Decisions
- ADR 0006: unit isolation (Accepted).
- ADR 0007: TypeScript, Hono, Drizzle, PostgreSQL with row-level security (Accepted).
- ADR 0008: Google login with openid-client, own sessions, no user table (Accepted).
- ADR 0009: free tiers first (Cloudflare Workers, Neon in Singapore); data location
  decided before real data (Accepted).

## Risks
- **Zalo's in-app browser may block Google login.** Google refuses OAuth inside embedded
  browsers. Most users arrive from a Zalo link. Mitigation in T2/T5: detect in-app
  browsers and guide users to Chrome/Safari; must be tried on real Android and iOS phones
  before launch. If it is worse than expected, the PO may need to reconsider the
  login method (spec change).
- **Row-level security is only as good as its setup.** Mitigations: app role without
  ownership or bypass, catalog test, tests running as the app role,
  isolation tests per task, `/security-review` on every task touching data.
- **Free-tier limits (ADR 0009).** Hyperdrive allows about 100,000 queries a day (roughly
  12,000–15,000 page loads); Neon allows 100 compute-hours a month, which a connection
  pool that keeps the database awake would exceed. T12 measures both.
- **Legal: personal data of children, processor role, data location.** No real data before
  the legal review, the terms spec and a tested restore (ADR 0009).
- **Administrative list changes.** The 2025 two-level list may still be amended; units
  keep the code they chose, and a migration can rename or merge communes.
- **Reference data source (gate before real data).** The 34 provinces and 3,321 communes in
  migration 0007 come from the npm package `vietnam-address-database@1.0.0`, not an official
  publication. The PO must compare them with the General Statistics Office list before real data.
- **Email as identity** (ADR 0008): an email change locks a leader out until a spec adds
  a way to update it.
- **Spec 001 coupling:** T4 creates `Troop` ahead of plan 001; plan 001 must reuse it,
  not redefine it.
- **Terms record vs deleting a leader (decided).** PO, 2026-12-07: when the leader who
  accepted the terms is deleted, their email stays in the terms record as proof of
  consent, the one exception to AC R5 (spec amended).
- **"Store nothing" reading (decided).** PO, 2026-12-07: the login session (email only,
  expires, deleted on logout) is allowed.

## Amendment 2026-12-10: integer ids (ADR 0015)
The lines above that say ids are UUIDs, and the policy's `::uuid` cast, are superseded by
ADR 0015: every `id` is `integer GENERATED BY DEFAULT AS IDENTITY`, every `*_id` an integer, the
policy casts `::integer`. `createUnit` takes the unit's id with `nextval` before the insert.
Built in plan 006, task T1 (migration `drizzle/0025_integer_ids.sql`).
