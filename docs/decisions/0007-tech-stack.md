# 0007. Tech stack: TypeScript, Hono and PostgreSQL with row-level security

- Status: Accepted
- Date: 2026-12-07
- Decider: product owner (accepted 2026-12-07, PR #9)

## Context
No app code exists yet; spec 001 and spec 002 are Approved. The stack must fit:
- **The repo is maintained by AI** (ADR 0005). Constitution VIII, amended by the PO on
  2026-12-06: "Prefer mainstream, well-typed tools that AI agents know well, and the
  fewest dependencies. A volunteer working with an AI agent must be able to run and
  maintain it." For an agent that means: one language end to end; static types from the
  database to the page, so mistakes fail at compile time; schema, security policies and
  input validation as code; fast checks it can run itself (type check, tests, a headless
  browser); tools with plenty of current examples.
- **Lightweight, fast, clean** (PO, 2026-12-07). Users are on phones, many cheap; pages
  are forms and lists for about 50 people per unit; no real-time or offline need.
- **No budget** (PO, 2026-12-07): start on free tiers (ADR 0009). Cloudflare Workers'
  free plan allows 10 ms of CPU per request, so rendering must be cheap.
- ADR 0006 (Proposed): one shared database; the database itself must enforce the unit
  filter, so a query that forgets it returns nothing. "Exact mechanism goes in the tech
  stack ADR": this ADR.

## Options
1. **Hono + TypeScript + Drizzle + PostgreSQL, HTML rendered on the server with Hono's
   JSX, almost no browser JavaScript.**
   Pros: very small and fast; runs on Cloudflare Workers, Node, Bun or Deno with only a
   different entry file, so moving host is cheap; plain routes and middleware, nothing hidden (any handler
   can set cookies, every route is visibly protected or not); tests call
   `app.request()` without starting a server; pages ship no framework JavaScript.
   Cons: no ready-made UI components or client-side state (none is needed); fewer
   full-app examples than Next.js, though Hono itself is widely used and simple.
2. **Next.js + TypeScript + Drizzle** (the previous draft of this ADR).
   Pros: the most used React framework. Cons: every page loads React in the browser
   (about 100 KB of JavaScript); Server Components cannot set cookies and Server Actions
   are public endpoints that a layout does not protect, so isolation needs workarounds;
   frequent breaking changes; React rendering is tight within Workers' free CPU limit.
3. **Astro (server output) + TypeScript + Drizzle.**
   Pros: ships no JavaScript by default; good on Workers. Cons: built mainly for content
   sites; its form actions are newer and less proven for an app like this.
4. **SvelteKit + TypeScript + Drizzle.**
   Pros: little code per screen; small runtime. Cons: Svelte 5 changed component syntax,
   and AI agents still often write the old one.
5. **Supabase** (database, row-level security and login ready-made) **or Django.**
   Supabase's free plan pauses after a week of low activity and has no backups; it splits
   rules between SQL and front-end code. Django is two languages and untyped templates.

## Decision
Option 1.
- **Language and runtime:** TypeScript (strict). The app targets Cloudflare Workers (ADR
  0009) and uses only web-standard APIs plus Workers' Node.js compatibility, so it can
  also run on Node.
- **Web:** Hono; pages are Hono JSX rendered on the server; forms post to normal routes
  and work without JavaScript. Small inline scripts only where the browser is needed
  (share, copy).
- **Data:** PostgreSQL, Drizzle ORM and drizzle-kit migrations, the `pg` driver
  everywhere (tests, local, production; on Workers through Cloudflare Hyperdrive with
  query caching **off**: cached results would ignore the per-transaction unit setting
  below, and would keep showing a session or a unit list after logout or "Đã nghỉ").
  On Workers a database client is created per request and closed when it ends; a
  shared pool, the usual Node pattern, does not work there. Every form input is
  validated with Zod at the route.
- **UI:** Tailwind CSS compiled to one static file. No component library.
- **Checks:** `tsc` (strict), Biome (lint and format), Vitest (unit and integration tests
  through `app.request()` against a real PostgreSQL), Playwright (end to end, phone
  viewport, against the built Worker running locally). CI runs all of them on every PR.

Unit isolation (ADR 0006) is enforced by PostgreSQL row-level security:
- Two database roles. The **owner** role owns the tables and the cross-unit functions and
  runs migrations; as table owner (row-level security not forced) it is not subject to
  the policies. The **app** role, used by the running app, owns nothing, is not a
  superuser, has no `BYPASSRLS` and is a member of no role that has either or owns
  tables, and is granted only the table rights it needs. On Neon (ADR 0009) roles made
  in the console join `neon_superuser`, so the app role is created with SQL instead.
- Every table with unit data has a non-null `unit_id`, row-level security enabled (in the
  Drizzle schema), and one policy: `unit_id = NULLIF(current_setting('app.unit_id', true),
  '')::uuid`. With no unit set the expression is NULL, so every unit table looks empty to
  the app role.
- Only two functions set `app.unit_id`, each for one transaction only. `withUnit` first
  checks that the logged-in user is an active leader of the unit; every unit route calls
  it, and one that forgets sees an empty database instead of another unit's data.
  `createUnit` sets the id of the unit it is creating, because the creator is not a
  leader there yet.
- The narrow cross-unit checks of ADR 0006 are not done with ordinary queries. Each is one
  small SQL function owned by the owner role (`SECURITY DEFINER`, so it sees across units),
  returning only the columns spec 002 allows: own units and pending requests, a unit and
  the caller's status in it by join link, units in a ward, joining through a link,
  cancelling one's own request; plus the session functions of ADR 0008 and a daily purge.
  They take the hash of the caller's session token, never an email, and look the email up
  themselves, so app code cannot act as someone else. Each has a fixed `search_path`,
  `EXECUTE` revoked from `PUBLIC` and granted only to the app role. Drizzle cannot
  declare functions, so they live in hand-written SQL migrations; code review only has to
  look at this short, fixed list.
- A test reads the PostgreSQL catalog and fails if any table with a `unit_id` column lacks
  row-level security and its policy, or if the app role owns any table, is a superuser,
  has `BYPASSRLS`, is a member of any role that does, or can call a function not on the
  list. A new table or a careless grant cannot silently switch isolation off.
- Tests run their queries as the app role, so every test exercises the policies.

## Consequences
- Easier: an agent changes schema, query, validation and page in one language, and the
  type checker connects them; most mistakes surface in `tsc` or a test before review.
- Easier: pages are plain HTML and one small CSS file; fast on cheap phones, and well
  within Workers' free CPU limit.
- Easier: the same code runs on Workers or Node, so leaving Cloudflare (for example to a
  server in Vietnam, ADR 0009) needs only a small Node entry file (server, static files,
  cron), not a rewrite.
- Harder: interactive widgets, if a later spec needs them, are written by hand or added
  deliberately (for example htmx or a small island of client code).
- Harder: Hyperdrive caching must stay off; a test or deployment check guards it.
- Dependencies (runtime): Hono, Drizzle, `pg`, Zod, the login library of ADR 0008. Dev:
  TypeScript, Wrangler, drizzle-kit, Tailwind, Biome, Vitest, Playwright. Each is
  mainstream and pinned; Dependabot or Renovate keeps them current.
