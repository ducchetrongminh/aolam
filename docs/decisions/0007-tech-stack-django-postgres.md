# 0007. Tech stack: Django and PostgreSQL with row-level security

- Status: Proposed
- Date: 2026-12-06
- Decider: product owner

## Context
No app code exists yet; spec 001 and spec 002 are Approved. The stack must fit:
- Constitution VIII: mainstream, boring, few dependencies; volunteers with little time
  must be able to run and maintain it.
- Constitution IX and the specs: phones first, users of all ages, 360px screens.
  Pages are forms and lists for about 50 people per unit; there is no real-time or
  offline need in any spec.
- ADR 0006 (Proposed): one shared database; the database itself must enforce the unit
  filter, so a query that forgets it returns nothing. "Exact mechanism goes in the tech
  stack ADR": this ADR.
- Spec 002: Google login, a few narrow cross-unit checks (own units, join link, units in a
  ward), and exports and reports to come (ADR 0006, Consequences).

## Options
1. **Django (Python) + PostgreSQL, server-rendered HTML, almost no JavaScript.**
   Pros: sessions, CSRF, forms with validation, migrations and a test client built in;
   one of the most widely known web frameworks, long-term support releases; Python is easy
   to read for volunteers; every page works as plain HTML on any phone browser.
   Cons: row-level security is not built in, so we wire it ourselves (below); less
   "app-like" than a JavaScript front end.
2. **TypeScript full stack (Next.js or SvelteKit) + PostgreSQL via an ORM.**
   Pros: one language on server and browser; rich interactive UI.
   Cons: more moving parts (bundler, client state, a separate auth library) and faster
   churn in frameworks and libraries; nothing in the specs needs a rich client.
3. **Supabase (hosted PostgreSQL + row-level security + Google auth) with a thin front end.**
   Pros: row-level security and Google login come ready-made; little server code.
   Cons: business rules (last manager, who may grant which position) end up split between
   SQL policies and front-end code; ties us to one vendor; its hosted regions are outside
   Vietnam (see ADR 0009 on data location); self-hosting it is heavy for volunteers.
4. **Firebase / Firestore.**
   Pros: hosted, Google login built in. Cons: no SQL, so reports, exports, uniqueness and
   counting rules ("at most one Gia trưởng", "last manager") are awkward; isolation rests on
   security rules we write ourselves anyway.

## Decision
Option 1 (proposed): Django on its current long-term support release, PostgreSQL, and
templates rendered on the server. JavaScript only where the browser needs it (share and
copy buttons). No front-end build step, no CSS framework.

Unit isolation (ADR 0006) is enforced by PostgreSQL row-level security:
- Two database roles, neither a superuser. The **owner** role owns the tables and the
  cross-unit functions and runs migrations; as table owner (row-level security not
  forced) it is not subject to the policies. The **app** role, used by the running app,
  owns nothing, has no `BYPASSRLS`, and is granted only the table rights it needs, so the
  policies always apply to it.
- Every table with unit data has a non-null `unit_id`, row-level security enabled, and
  one policy: `unit_id = NULLIF(current_setting('app.unit_id', true), '')::uuid`. The app
  sets `app.unit_id` per transaction (`set_config(..., true)`), and only after checking
  that the logged-in user is an active leader of the unit named in the URL. With no unit
  set the expression is NULL, so every unit table looks empty to the app role.
- The narrow cross-unit checks of ADR 0006 are not done with ordinary queries. Each is one
  small SQL function owned by the owner role (`SECURITY DEFINER`, so it sees across units),
  taking the logged-in user's email from the server session, never from the request, and
  returning only the columns spec 002 allows: own units and pending requests, a unit and
  the caller's status in it by join link, units in a ward, joining through a link,
  cancelling one's own request. Code review only has to look at this short, fixed list.
- A test reads the PostgreSQL catalog and fails if any table with a `unit_id` column lacks
  row-level security and its policy, or if the app role owns any table or can bypass the
  policies, so a new table cannot silently skip it.
- Tests run their queries as the app role, so every test exercises the policies.

## Consequences
- Easier: one process, one language, one database; a volunteer who knows basic Python can
  read any page end to end. A missed unit filter returns nothing instead of another unit's
  data.
- Easier: the same app runs on any host that runs a container or Python (ADR 0009).
- Harder: row-level security is hand-wired; database setup needs two roles, and local
  development needs PostgreSQL (no SQLite).
- Harder: pages reload on submit; richer interactions later need small, deliberate
  JavaScript.
- Dependencies (runtime): Django, psycopg, the login library of ADR 0008, gunicorn,
  WhiteNoise (static files). Tests use Django's own test runner; phone-layout checks use
  Playwright in CI only.
