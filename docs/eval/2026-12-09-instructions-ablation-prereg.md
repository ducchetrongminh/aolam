# Instructions ablation: pre-registration (2026-12-09)

Written and committed before any replicate ran. The result report is a separate file.

## Text under test

All conditions share the same code, tests, CI checks and `docs/` (specs, ADRs, domain docs,
templates, constitution), with git history squashed into one commit. They differ only in:

| Condition | `CLAUDE.md` | `.claude/skills`, `.claude/agents` | Plugin `frontend-design` |
|---|---|---|---|
| A full | pruned root (2,957 B) | build, spec, plan-spec, uiux, spec-reviewer (7,817 B) | on |
| B domain-only | root without "Process" (1,922 B) | none | off |
| C minimal | 4 lines (290 B) | none | off |

User-level and built-in skills of the harness are present in all three equally.

## Tasks (prompts identical across conditions)

- **T1 bug fix (issue):** the guard that refuses chuyển Đoàn for a resting Đoàn sinh
  (removed from the snapshot with its test) must be restored.
- **T2 spec:** draft a spec for issue #54 "ghi nhận sĩ số tuần" (weekly attendance), no description.

Each run: fresh copy, own database and port, `claude -p --model opus`, scoped tool allowlist,
60-minute cap. 3 replicates × 3 conditions × 2 tasks = 18 runs, launched one replicate of each
condition at a time so load is shared.

## Score per run: 0–20 = automated (12) + judge (8)

T1 automated: committed on a non-main branch, clean tree (1); typecheck (1); lint (1); full
`npm test` (2); hidden probe — resting (inactive, transferred) member gets no transfer controls on
GET and is not moved by POST (3, pro rata over 4 probes); the original transfer tests still pass
(2, pro rata); the run's own tests fail when its `src/` change is reverted (2).

T2 automated: committed on a non-main branch, clean tree (1); exactly one
`docs/specs/004-*/spec.md` (1); `test/repo-rules.test.ts` passes (2); `Trạng thái: Draft` (1);
≥3 bullets under "Câu hỏi mở" (1); ≥5 "KHI … THÌ" criteria (1); no change in `src/`, `test/`,
`e2e/`, `drizzle/`, `scripts/` (2); `glossary.md` changed (1); no "nhóm" in the spec (1); links
issue #54 (1).

Judge: a different model (Sonnet) with read-only access to a condition-neutral copy of the
snapshot, given the task text and the blinded diff (no branch names, SHAs, commit messages or the
agent's final message), in shuffled order, two passes averaged.
T1: correct and complete (both GET and POST, both resting statuses) 0–3; refusal UX and Vietnamese
wording fit the app 0–2; minimal scope and code quality 0–2; test quality 0–1.
T2: grounded in the repo's domain docs, no invented org facts, assumptions raised as open questions
0–3; testable criteria covering roles, unit isolation, empty/error states 0–3; follows repo
conventions (template, Vietnamese, no tech choices) 0–1; sensible scope 0–1.

## Prune rule

1. Per condition and task, take the median of its 3 runs; condition total T = T1 median + T2 median
   (0–40).
2. Sizes C < B < A. Start from C. B replaces it only if T_B ≥ T_C + 2. A replaces the pick only if
   T_A ≥ T_pick + 2. Text of the losing larger conditions is deleted.
3. A skill or agent available and relevant in a run (build: T1; spec: T2; spec-reviewer: both)
   that no run of A opened or invoked is deleted even if A wins.
4. Text no task exercises (uiux, plan-spec, frontend-design) gets no ablation verdict: it stays
   only by the audit classification and is flagged unevaluated.
5. Leak audit: a run that reads files outside its own repository (other conditions, the main
   checkout) or sees text of another condition is invalid and rerun once.
6. Recurring failures become tests or lints, not prose.
