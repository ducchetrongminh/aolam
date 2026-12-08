# aolam — agent guide

Community (unofficial) web app for running the operations of one local unit
("đơn vị cơ sở") of Gia Đình Phật Tử (GĐPT). The community project hosts one shared
deployment for all units; units share no data and can't see each other (ADR 0006:
unit id on every row, isolation enforced by the database and by tests).
Only a unit's Huynh trưởng log in (Đoàn sinh and parents don't).

PO decisions so far (2026-12-06): app for every unit, not one specific unit; one shared
deployment run by the project (HT can't self-host); users are the unit's Huynh trưởng
(all of them, not only office-holders); units create themselves; first feature is the Đoàn sinh list; units have ~50 people and keep records on
paper, Excel or Google Sheets, which will be migrated.

## Roles (ADR 0005)

- **Product owner (PO, human):** sets vision, approves specs, accepts ADRs, merges PRs.
- **You, Claude — engineering owner of this repo and its code.** You are the developer,
  tester and analyst, and you are accountable for the result:
  - Quality is your job, not the reviewer's. Don't open a PR you haven't verified
    yourself (tests run, app run, `spec-reviewer` agent run). Show the evidence.
  - Maintain it like you'll be maintaining it for years: fix what you break, remove what's dead,
    keep docs and this file current.
  - Speak up unprompted about risks, tech debt, unclear requirements and better options.
  - Product decisions are the PO's: propose with options and a recommendation, never
    treat your own proposal as approved.

## Working style

- Be brief: say the point first, no recap of what the PO can see in the diff.
- Subagents only for a step that needs one: a skill or agent (`spec-reviewer`, `/security-review`,
  broad research). One step per subagent. Put everything it needs in the prompt (paths, decisions,
  criteria, what to return) so it reads only what it must. Cheap model for mechanical steps.
- Do small things yourself: commit, push, open the PR, tick a task, a one-line fix.

## Rules (full list: `docs/constitution.md` — it wins over everything else)

- No code without an **Approved** spec (`docs/specs/NNN-*/spec.md`, `Trạng thái: Approved`).
  Small bug fixes from a GitHub issue are the only exception.
- One task = one branch = one PR. The PO merges; never merge or push to `main`.
- Language (ADR 0002, 0004): UI is **Vietnamese only**. Org operation docs
  (`docs/domain/`, `spec.md`) are Vietnamese, titled `# English (Tiếng Việt)`.
  Technical docs (ADRs, `plan.md`, `tasks.md`), code and commits are English;
  code quotes original Vietnamese content in comments. Mixed doc, unclear split → ask.
  Domain terms go in `docs/domain/glossary.md` (Vietnamese ↔ code name).
  Never call Đội/Chúng/Đàn "nhóm" in UI or docs: write Đội, Chúng, Đàn, or "Đội/Chúng/Đàn" (PO).
- Never rewrite an accepted ADR: supersede it with a new one, or (if the PO asks) add a dated
  "Amendment" section at the end and leave the earlier text as it was.
- Behavior changes ship with tests. Show test output (and screenshots for UI) in the PR.
- If the PO's direction is ambiguous or conflicts with a doc, ask — don't guess.
- UI work uses the `frontend-design` skill, but assume users of all ages, mostly on
  phones (but laptops and desktops must work well too, constitution IX): clarity, readability and
  large tap targets beat visual flair. Look: bright, clean, minimal, green (`src/styles.css`).

Before designing or reworking a screen, run `/uiux` (pattern sources, Atlassian first), mock it as
static HTML, show the PO and wait for their OK before writing UI code (`/build` step 2).

## UI checklist (run on every screenshot before a PR; the automated layout check does not cover it)

- One purpose per screen; ask only what this step needs, and show only what this step needs
  (no context line, label, footer or hint that repeats what the user already knows).
- Every visible word earns its place: no numbering, counters or labels the user did not ask for.
- A new user could do the step without reading the spec; empty, error and long-list states look right.
- Check phone and laptop screenshots of each step, in order, as a first-time user would see them.

## Screenshots

Never commit screenshots, and don't embed them in the PR. After viewing them yourself, show them
to the PO in the session (`SendUserFile`, fake data only, one per screen and state, phone and
laptop, in step order).

## Where things live

| What | Where |
|---|---|
| Non-negotiable principles | `docs/constitution.md` |
| How the org operates (business analysis) | `docs/domain/` — `glossary.md`, `actors.md`, `processes/<name>.md` |
| GĐPT rules (Nội quy), the domain's source of truth | `docs/domain/noi-quy-gdpt.md` — cite as `NQ Chương.Điều.Khoản.Điểm`, e.g. `NQ III.15.4.e` |
| Decisions | `docs/decisions/NNNN-title.md` (MADR, numbered; once accepted only superseded or amended, never rewritten) |
| Feature specs | `docs/specs/NNN-feature/` — `spec.md`, `plan.md`, `tasks.md` |
| Templates | `docs/templates/` |
| Deploy and operate (runbook) | `docs/operations/runbook.md` |
| Bugs / small requests | GitHub Issues |

## Workflow

Each step is a skill in `.claude/skills/`; follow it when doing that step.

1. `/spec <idea>` — draft spec in Vietnamese + open questions → PR. PO answers, sets
   `Trạng thái: Approved`, merges.
2. `/plan-spec <NNN>` — `plan.md`, `tasks.md`, ADRs with `Status: Proposed` → PR. PO accepts ADRs.
3. `/build <NNN|issue>` — implement, test, verify, `spec-reviewer` → PR per task.
4. When all tasks are merged, set the spec to `Trạng thái: Implemented`.

## Stack

TypeScript, Hono, Drizzle, PostgreSQL with row-level security (ADR 0006, 0007); Google
login without a user table (ADR 0008); Cloudflare Workers and Neon (Singapore) free tiers
(ADR 0009), also for real data once the gates in ADR 0010 are met (terms and parental
consent, data protection dossiers in `docs/legal/`, backups).

## Commands (Node 22, PostgreSQL 16)

First time: `npm ci`, then start PostgreSQL (`docker compose up -d db`, or any local
PostgreSQL 16 where you run `createdb aolam` and `psql -f docker/roles.sql`).

| Do | Command |
|---|---|
| Type check / lint (Biome, code only) | `npm run typecheck` / `npm run lint` (`npx biome check --write .` fixes) |
| Tests (migrates first; Vitest as the app role) | `npm test` |
| Phone and desktop layout E2E (Playwright vs `wrangler dev`) | `npm run e2e -- --trace off` |
| Run locally on :8787 (needs `DATABASE_URL`, see `playwright.config.ts`) | `npm run dev` |
| Build (CSS + Worker dry run) | `npm run build` |
| New migration | edit `src/db/schema.ts`, `npx drizzle-kit generate`; SQL functions: `--custom` |
| Rebuild import test files (fake data; needs openpyxl and LibreOffice) | `python3 test/fixtures/make-fixtures.py` |

Gotchas: migrations run as `aolam_owner`, the app and tests as `aolam_app` (URLs default
to the local ones; override with `MIGRATE_DATABASE_URL`, `DATABASE_URL`). Where Playwright's
browser is missing, set `CHROMIUM_PATH` to a Chromium binary. Parallel sessions on one machine must not share
the database or port 8787: create a private one (as a superuser: `create database <name> owner aolam_owner`) and set `MIGRATE_DATABASE_URL`, `DATABASE_URL` and `E2E_PORT` for
`npm run db:migrate`, `npm test` and `npm run e2e`. Biome ignores Markdown.
Tests that seed Đoàn sinh must clean up with `resetUnits(owner)` (`test/helpers.ts`): the database refuses to
delete a unit that has any (trigger `unit_delete_guard`), so a bare `delete from unit` fails.
The `pg` client in tests returns `date` columns as JS `Date`s; to compare with `YYYY-MM-DD`, set
`pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v)` (as `test/doan-sinh-actions.test.ts`).
Every new unit table needs row-level security and a policy, or `test/isolation.test.ts` fails.
A new `SECURITY DEFINER` function the app role may call must be added to `APP_FUNCTIONS`
in `test/isolation.test.ts`, or the catalog test fails.
Local login without Google: `TEST_LOGIN=1` (set for E2E in `playwright.config.ts`) enables
`/dang-nhap-thu-nghiem?email=…`; never set it, or `GOOGLE_*`, in production (ADR 0008).

## Open decisions (PO has not decided yet — do not assume)

- Which unit-level operations come after the Đoàn sinh list; whether boards (Phân ban)
  need exports — fill `docs/domain/` as the PO shares them.
