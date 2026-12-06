# 0007. Tech stack: TypeScript, Next.js and PostgreSQL with row-level security

- Status: Proposed
- Date: 2026-12-06
- Decider: product owner

## Context
No app code exists yet; spec 001 and spec 002 are Approved. The stack must fit:
- **The repo is maintained by AI** (ADR 0005). PO, 2026-12-06: volunteers who join are
  expected to work through AI too, so "easy for a human volunteer to read" matters less
  than "easy for an AI agent to change safely". For an agent that means: one language
  end to end; static types from the database to the screen, so mistakes fail at
  compile time instead of in production; schema, security policies and input validation
  as code; fast checks an agent can run itself (type check, tests, a headless browser);
  and mainstream tools with plenty of current examples, so the agent's knowledge is
  accurate. The PO wants a modern stack.
- Constitution VIII (proposed) says: "Prefer mainstream, well-known tools and the fewest
  dependencies. Volunteers with little time must be able to run and maintain it." The
  constitution wins over ADRs, so this ADR can only be accepted together with an
  amendment of VIII by the PO (see Consequences for proposed wording).
- Constitution IX and the specs: phones first, users of all ages, 360px screens.
  Pages are forms and lists for about 50 people per unit; no real-time or offline need.
- ADR 0006 (Proposed): one shared database; the database itself must enforce the unit
  filter, so a query that forgets it returns nothing. "Exact mechanism goes in the tech
  stack ADR": this ADR.
- ADR 0009 (Proposed): host in Vietnam, so the app must run in a plain container, not
  only on one vendor's platform.

## Options
1. **Next.js (App Router) + TypeScript + Drizzle ORM + PostgreSQL.**
   Pros: the most widely used React framework, so AI agents know it best; pages render
   on the server (React Server Components) and forms post to Server Actions, so pages
   load fast on cheap phones and forms work before JavaScript loads; one language and
   one type system from the database schema to the page; Drizzle declares tables and
   row-level security policies in TypeScript and writes SQL-shaped queries, so what
   runs in the database is visible in code; runs as one container (`standalone` output).
   Cons: Next.js changes a lot between major versions (caching rules changed twice in
   2024–2025); the server/client boundary has sharp edges (a page's layout does not
   protect its Server Actions); documentation leans toward Vercel hosting.
2. **React Router v7 framework mode (formerly Remix) + TypeScript + Drizzle.**
   Pros: built on plain web forms and loaders, a very good fit for form-and-list apps;
   simpler mental model than Server Components. Cons: much smaller user base; the
   Remix → React Router rename and Remix's later change of direction mean examples and
   AI knowledge are split across names and versions.
3. **SvelteKit + TypeScript + Drizzle.**
   Pros: least code per screen; fast pages. Cons: Svelte 5 changed component syntax
   (runes), and AI agents still often write the old syntax; smaller ecosystem.
4. **Supabase (hosted PostgreSQL, row-level security, Google auth) + a Next.js front end.**
   Pros: row-level security and login ready-made; least server code. Cons: hosted only
   outside Vietnam (ADR 0009); business rules split between SQL policies and front-end
   code; one-vendor lock-in; self-hosting Supabase is heavy.
5. **Django (Python) + PostgreSQL, server-rendered templates** (the first draft of this
   ADR). Pros: very stable, batteries included. Cons: two languages (Python, plus
   templates and JavaScript for anything interactive); no static typing through
   templates, so agents get less compile-time feedback; the PO considers it dated.

## Decision
Option 1 (proposed).
- **Runtime and language:** Node.js LTS, TypeScript in strict mode, pnpm.
- **Web:** Next.js App Router on the current major version, stable features only (no
  experimental flags). Server Components for pages, Server Actions for every write,
  client components only where the browser is needed (share, copy, live form hints).
- **Data:** PostgreSQL, Drizzle ORM and drizzle-kit migrations, node-postgres driver.
  Every form and action input is validated with Zod at the server.
- **UI:** Tailwind CSS. No component library until a screen needs one.
- **Checks:** `tsc` (strict), Biome (lint and format, one tool), Vitest (unit and
  integration tests against a real PostgreSQL), Playwright (end-to-end, phone viewport).
  CI runs all of them on every PR.

Unit isolation (ADR 0006) is enforced by PostgreSQL row-level security, declared in the
Drizzle schema:
- Two database roles, neither a superuser. The **owner** role owns the tables and the
  cross-unit functions and runs migrations; as table owner (row-level security not
  forced) it is not subject to the policies. The **app** role, used by the running app,
  owns nothing, has no `BYPASSRLS`, and is granted only the table rights it needs, so the
  policies always apply to it.
- Every table with unit data has a non-null `unit_id`, row-level security enabled, and
  one policy: `unit_id = NULLIF(current_setting('app.unit_id', true), '')::uuid`. With no
  unit set the expression is NULL, so every unit table looks empty to the app role.
- Only two functions set `app.unit_id`, each for one transaction only. `withUnit` first
  checks that the logged-in user is an active leader of the unit; every unit page and
  every Server Action calls it, and one that forgets sees an empty database instead of
  another unit's data. `createUnit` sets the id of the unit it is creating, because the
  creator is not a leader there yet.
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
  row-level security and its policy, or if the app role owns any table, is a member of the
  owner role, is a superuser or has `BYPASSRLS`, or can call a function not on the list.
  A new table or a careless grant cannot silently switch isolation off.
- Tests run their queries as the app role, so every test exercises the policies.

## Consequences
- Easier: an agent changes schema, query, validation and page in one language, and the
  type checker connects them; most mistakes surface in `tsc` or a test before review.
- Easier: one container plus PostgreSQL; runs on the Vietnamese server of ADR 0009 or any
  container host, Vercel included if hosting ever changes.
- Harder: Next.js major upgrades need deliberate work (pin the major version, upgrade in
  its own PR with the official codemods and a full test run).
- Harder: Server Actions are public endpoints. Each must check login, unit and role
  itself; a test calls every action without rights and expects a refusal (spec 002 AC
  P11, ADR 0006).
- Harder: more dependencies than Django's built-ins (Next.js, React, Drizzle, Zod,
  Tailwind, the login library of ADR 0008, plus dev tools). Each is mainstream and
  pinned; Dependabot or Renovate keeps them current.
- Requires amending constitution VIII (only the PO changes it). Proposed wording: "Prefer
  mainstream, well-typed tools that AI agents know well, and the fewest dependencies. A
  volunteer working with an AI agent must be able to run and maintain it."
