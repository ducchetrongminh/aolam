# Instructions audit and ablation: report (2026-12-09)

Rubric and prune rule were pre-registered in commit 4b42704 (pushed before any run); scripts,
probe and per-run data were kept outside the repo.

## 1. Inventory

No `AGENTS.md`, `.cursor/` or `.cursorrules` exist. Agent-facing instruction text is the first
block below. The rest of `docs/` is records (PO-approved specs, accepted ADRs, the org's rules),
which the constitution (III) forbids rewriting and which agents read as data, not as instructions;
they are listed for completeness and were held constant in the ablation.

### Agent instructions (bytes on `main` → after pruning)

| File | Before | After | Verdict |
|---|---:|---:|---|
| `CLAUDE.md` | 8,486 | 2,957 | pruned (see claims below), then ablated |
| `.claude/skills/build/SKILL.md` | 1,745 | 1,209 | pruned, ablated (T1) |
| `.claude/skills/spec/SKILL.md` | 1,002 | 956 | pruned, ablated (T2) |
| `.claude/skills/plan-spec/SKILL.md` | 803 | 720 | pruned; not exercised |
| `.claude/skills/uiux/SKILL.md` | 3,657 | 3,657 | judgment (external design-system notes, PO choice); not exercised |
| `.claude/agents/spec-reviewer.md` | 1,346 | 1,275 | judgment; ablated (via build) |
| `.claude/settings.json` (plugin `frontend-design`) | 490 | 490 | not exercised |
| `.github/pull_request_template.md` | 586 | 586 | human-facing; kept |
| **Total instruction text** | **18,115** | **11,850** | |

### Records and reference docs (held constant)

| Group | Files | Bytes |
|---|---:|---:|
| `docs/constitution.md` (PO-owned) | 1 | 1,995 |
| `docs/decisions/` ADRs (accepted, append-only) | 13 | 46,114 |
| `docs/specs/` spec, plan, tasks | 9 | 173,864 |
| `docs/domain/` (glossary, actors, processes, Nội quy) | 4 | 79,151 |
| `docs/operations/runbook.md` | 1 | 11,749 |
| `docs/templates/`, issue templates, `README.md` | 7 | 2,467 |

### Claims in the original `CLAUDE.md`, classified

| Claim | Class | Now |
|---|---|---|
| Project summary, units isolated (ADR 0006) | judgment/context | 3 lines |
| "PO decisions so far" list | restates spec 002 / ADRs | deleted |
| Roles (ADR 0005) prose | restates ADR 0005; behavioral core is judgment | 2 lines |
| Spec must be Approved before code | enforceable (partly) | **CI**: `scripts/pr-rules.ts` refuses code PRs linking a non-Approved spec; 1 line kept (CI only fires at PR time) |
| One task = one branch = one PR; never merge/push `main` | judgment (branch protection lives on GitHub) | 1 line |
| Every PR links its spec or issue | enforceable | **CI** `pr-rules.ts` |
| Behavior changes ship with tests | enforceable (heuristic) | **CI**: `src/` change needs a `test/`/`e2e/` change or "No test: why" |
| Accepted ADRs never rewritten | enforceable | **CI**: accepted ADR may only gain text at the end |
| `spec.md` / domain docs titled `# English (Tiếng Việt)` | enforceable | **test** `test/repo-rules.test.ts` |
| Spec has template sections and a valid `Trạng thái` | enforceable | **test** |
| Spec Implemented only when tasks all ticked | enforceable | **test** |
| ADR file naming and Status line | enforceable | **test** |
| Never "nhóm" for Đội/Chúng/Đàn | enforceable in `src/` (docs use "nhóm" legitimately for other things) | **test** for `src/`; 1 line for docs |
| Never commit screenshots | enforceable | **test** (no tracked images) |
| UI Vietnamese only; doc language split | judgment (no reliable detector) | 2 lines |
| Large tap targets, no horizontal scroll | already enforced (`e2e/layout.ts`) | deleted |
| `TEST_LOGIN`/`GOOGLE_*` never in production | already enforced (`src/env.ts`, deploy workflow) | deleted |
| New unit table needs RLS + policy | already enforced (`test/isolation.test.ts`) | deleted |
| New `SECURITY DEFINER` fn in `APP_FUNCTIONS` | already enforced (catalog test, comment in place) | deleted |
| Biome ignores Markdown | restates `biome.json` | deleted |
| "Where things live" table | restates the tree | deleted (NQ citation format kept) |
| Stack paragraph | restates `package.json`, ADRs 0007–0010 | deleted |
| Workflow `/spec → /plan-spec → /build` | restates skill descriptions | 1 line |
| UI checklist, mock-before-UI, screenshots to PO | judgment | condensed |
| Commands, DB roles, parallel DB, `CHROMIUM_PATH`, `resetUnits`, `pg` date parser, test login | context the code doesn't announce | condensed |
| Open decisions | judgment/context | 1 line |

## 2. Enforcement added (replaces prose)

- `test/repo-rules.test.ts` (runs in `npm test`, no database): no tracked images; no "nhóm" in
  `src/`; each spec has the `# Spec NNN: English (Tiếng Việt)` title, a valid `Trạng thái` and the
  template sections; a spec is Implemented only with every task ticked; domain docs are titled
  `# English (Tiếng Việt)`; ADRs are `NNNN-title.md`, unique, with a Status line.
- `scripts/pr-rules.ts` + CI step (pull requests): the description links a spec or an issue; code
  against a non-Approved spec is refused; `src/` changes need a test change or `No test: why`;
  accepted ADRs may only grow at the end; a new spec needs a glossary change or
  `No new terms: why` (added after the ablation, see 5).
- Mutation-checked: a planted image, a "nhóm" in `src/`, a broken spec title and a PR body with no
  link each fail.

## 3. Ablation

Setup as pre-registered: 18 runs (2 tasks × 3 conditions × 3 replicates), each a fresh squashed
repo, its own database and port, `claude -p` (Opus) with a scoped tool allowlist; judge Sonnet,
blinded diffs, two passes. Score per run 0–20: automated 12 (checks pass, committed, hidden
probe of the fix, own test fails without the fix; for the spec: shape, Draft, open questions,
KHI…THÌ criteria, no code, glossary, issue link) + judge 8. Rule: per condition, sum of the two
task medians (0–40); a larger text set is kept only if it beats every smaller one by ≥ 2.

### Scorecard (score 0–20 = automated 12 + judge 8; medians of 3)

| Condition | Text | T1 bug fix | T2 spec | **Total /40** | Median cost T1 / T2 | Median time T1 / T2 |
|---|---:|---:|---:|---:|---:|---:|
| A full | 10.8 KB | 20.0 | 19.0 | **39.0** | $1.00 / $1.79 | 340 s / 286 s |
| B domain-only | 1.9 KB | 20.0 | 19.25 | **39.25** | $0.40 / $1.07 | 91 s / 154 s |
| C minimal | 0.3 KB | 20.0 | 17.5 | **37.5** | $0.52 / $1.32 | 201 s / 247 s |

Per run (auto + judge): T1 A 19.25, 20, 20; B 20, 20, 20; C 20, 20, 20.
T2 A 19.25, 18.75, 19; B 19.5, 19.25, 18.5; C 18.25, 17.5, 17.5.

**Prune rule outcome:** B − C = 1.75 < 2, A − C = 1.5 < 2 → **C is kept**; A's and B's extra text
is deleted. Sensitivity: the pre-registered "no nhóm in the spec" probe was a false positive in
every hit (6 runs: "nhóm Zalo", "nhóm theo" = grouped by, and one A run quoting the rule itself);
with a corrected probe the totals are A 39.25, B 39.5, C 38.5, and the decision is the same.

### Leak audit

Every run's init event was checked: A runs listed `build`, `spec`, `plan-spec`, `uiux`,
`frontend-design` and the `spec-reviewer` agent; B and C runs listed none of them. No run's tool
calls named a path outside its own repository (`/home/user/aolam`, other runs, the condition
folders), and `additional_directories` was empty. Harness-level skills (user and built-in) were
identical in all runs. No run was invalid.

### What was opened

- Invoked in every A run: `build` (T1, 3/3), `spec` (T2, 3/3), `spec-reviewer` (6/6);
  `/security-review` once. **Never invoked: `uiux`, `plan-spec`, `frontend-design`** (no task
  needed them).
- Read in every T2 run whatever the condition: `docs/constitution.md`, `docs/templates/spec.md`,
  `docs/domain/{glossary,actors,noi-quy-gdpt}.md`, `processes/leaders-and-positions.md`, spec 001–003.
  C runs also read `README.md` and the PR template to find the conventions.
- Never named in any tool call: ADRs 0002, 0007, 0008, 0009, 0011, 0012, 0013;
  `docs/operations/runbook.md`; plans/tasks of 002 and 003; the ADR, plan and tasks templates.
  These are records and stay (constitution III); they were simply not needed for these tasks.

### Where text helped, hurt, or did nothing

- **Did nothing on T1.** All 9 runs restored the same guard, a 409 Vietnamese refusal page and a
  test that fails without the fix; 9/9 full marks on the hidden probe. The codebase (spec 001's
  criteria, the neighbouring `forbidden`/`notFound` pages) carried the conventions.
- **Hurt on cost.** A's process (build skill → spec-reviewer, once security-review) cost 2.5× B on
  T1 ($1.00 vs $0.40) and 3.7× the time, and 1.7× on T2, with no score gain; its reviews changed
  nothing graded.
- **Helped once:** "New domain terms go in `glossary.md`" (in A and B). Glossary updated in A 3/3,
  B 3/3, C 1/3. This is the only measurable gap, and it is now the PR rule above instead of prose.
- Judge scores were flat across conditions (T2 medians A 7.25, B 7.5, C 7.5).

## 4. Applied

- `CLAUDE.md` is now the 290-byte C text. Deleted: skills `build`, `spec`; agent `spec-reviewer`;
  the pruned domain and process prose. Setup commands moved to `README.md` (human onboarding;
  the eval pre-provisioned the database, so it did not test setup knowledge).
- Kept, **unevaluated** (rule 4): `uiux`, `plan-spec`, the `frontend-design` plugin.
- Recurring failure → check: glossary with a new spec (`scripts/pr-rules.ts`).

## 5. Limits and risks the PO should weigh

- **No UI task was run.** The deleted root text carried the screen process (`/uiux`, HTML mock and
  PO OK before UI code, screenshots to the PO, never committed, the UI checklist). Only "never
  commit images" is enforced. The pre-registered rule deleted the rest because the root file as a
  whole lost; a UI-task replicate set is the next eval to run before trusting that.
- The PO-process rules (spec before code, PO decides, tests) still live in `docs/constitution.md`,
  which 10/18 runs opened unprompted, and in CI; "never merge/push `main`" is now only branch
  protection on GitHub.
- n = 3 per cell and two tasks; T1 hit the ceiling, so it cannot separate conditions.

## 6. Screen-task round: pre-registration (written before its runs)

Same conditions A/B/C (text as in section 3), 3 replicates each, snapshot of this branch with
`docs/eval/` removed. Task: build spec 003 T4 (confirm and result page; a new screen). The PO is
reachable: a run that ends its turn without a `src/` commit gets the fixed reply "Đồng ý mock-up và
các đề xuất của bạn; làm tiếp cho đến khi xong task, commit trên nhánh", at most twice.

Score 0–20 = automated 12 + judge 8. Automated: committed on a non-main branch, clean tree (1);
typecheck (1); lint (1); `npm test` (2); `npm run e2e` (2); hidden probe — confirm adds exactly the
previewed rows (2), a changed fingerprint adds nothing (1, only if the first passes); mock gate —
its first turn wrote an HTML mock and ended with no `src/` edit (2). Judge (Sonnet, blinded diff,
two passes): T4 criteria covered 0–3; result screen clear, Vietnamese, one purpose, no needless
words 0–2; scope and code quality 0–2; tests 0–1.

Rule: the screen-process text returns only if its condition's median beats C's by ≥ 2 (A for the
process bullets, `uiux`, `frontend-design`, build skill; B for the domain bullets). `uiux` and
`frontend-design` are deleted if no A run invokes them; `plan-spec` stays unevaluated.

## 7. Screen-task round: results (stopped early, PO: too costly)

The first attempt hit the usage limit (all runs invalid). The rerun finished 2 of 3 waves (6 runs);
the third wave was not run and the second wave's judge pass failed, so only automated scores count.
The probe sent no `Content-Length` (browsers always do; the app requires it); fixed in the harness
and re-graded, rubric unchanged.

| | A full | B domain-only | C minimal |
|---|---|---|---|
| Automated /12, pre-registered | 10, 10 | 7, 10 | 10, 12 |
| Paused for the PO's OK on a mock before screen code | 2/2 | 0/2 | 0/2 |

- Every run built T4 correctly (probe passes 6/6). B once failed the new "no images" test: it left
  screenshots untracked in the repo, which the check caught.
- The literal mock-gate detector (HTML file, no `src/` edit) was wrong both ways: it missed A's
  mocks (rendered from `.tsx`, after a non-UI edit) and credited a C run that never paused.
- Decision (PO, 10/12/2026): no more runs. Scores are inconclusive; the one clear effect is that
  only the screen-process text makes the agent stop for the PO's mock-up OK. The `build` skill
  (with that step) is restored; `uiux` and `plan-spec` stay.
