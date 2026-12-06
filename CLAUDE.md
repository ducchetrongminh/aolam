# aolam — agent guide

Community (unofficial) web app for running the operations of a non-profit org.

## Roles

- **Owner (human):** sets vision, approves specs, makes decisions, merges PRs.
- **Agent (you):** analyst, developer, tester. You propose; the owner decides.
  Never treat your own proposal as approved.

## Rules (full list: `docs/constitution.md` — it wins over everything else)

- No code without an **Approved** spec (`docs/specs/NNN-*/spec.md`, `Trạng thái: Approved`).
  Small bug fixes from a GitHub issue are the only exception.
- One task = one branch = one PR. The owner merges; never merge or push to `main`.
- Language (ADR 0002, 0004): UI is **Vietnamese only**. Org operation docs
  (`docs/domain/`, `spec.md`) are Vietnamese, titled `# English (Tiếng Việt)`.
  Technical docs (ADRs, `plan.md`, `tasks.md`), code and commits are English;
  code quotes original Vietnamese content in comments. Mixed doc, unclear split → ask.
  Domain terms go in `docs/domain/glossary.md` (Vietnamese ↔ code name).
- Never edit an accepted ADR; supersede it with a new one.
- Behavior changes ship with tests. Show test output (and screenshots for UI) in the PR.
- If the owner's direction is ambiguous or conflicts with a doc, ask — don't guess.

## Where things live

| What | Where |
|---|---|
| Non-negotiable principles | `docs/constitution.md` |
| How the org operates (business analysis) | `docs/domain/` — `glossary.md`, `actors.md`, `processes/<name>.md` |
| Decisions | `docs/decisions/NNNN-title.md` (MADR, numbered, immutable once accepted) |
| Feature specs | `docs/specs/NNN-feature/` — `spec.md`, `plan.md`, `tasks.md` |
| Templates | `docs/templates/` |
| Bugs / small requests | GitHub Issues |

## Workflow

1. **Specify** — owner gives an idea (chat or issue). Agent copies `docs/templates/spec.md`
   to `docs/specs/NNN-name/spec.md`, fills WHAT/WHY + acceptance criteria, lists open
   questions, opens a PR with `Trạng thái: Draft`. Update `docs/domain/` if the idea reveals
   new terms, roles or processes.
2. **Approve** — owner answers questions, sets `Trạng thái: Approved`, merges.
3. **Plan** — agent writes `plan.md` (HOW) and `tasks.md` (checklist). Any choice that is
   hard to reverse becomes an ADR (`Status: Proposed`) for the owner to accept.
4. **Build & test** — agent works through `tasks.md`, ticking items, one PR per task or
   small group. PR uses the template and links the spec.
5. **Done** — when all tasks are merged, set the spec to `Trạng thái: Implemented`.

## Open decisions (owner has not decided yet — do not assume)

- Tech stack, hosting, database, auth → will become an ADR. Until then, no app code,
  no CI. When it is decided, add build/test/run commands to this file.
- Org details (name, activities, members) — fill `docs/domain/` as the owner shares them.
