# Ablation harness (2026-12-09)

Scripts as run, kept to re-run the eval. Condition text is stored as `root-CLAUDE.md` and
`dot-claude/` so Claude Code does not load it from here. `run.py` builds each replicate from a
snapshot (`/home/user/eval/base`: this repo at commit 9d26809, git history squashed, `CLAUDE.md`
and `.claude/` removed, the resting-member guard of `src/doan-sinh-actions.tsx` and its test
removed); `grade.py` scores, `judge.py` blinds and judges, `audit.py` checks leaks and usage.
