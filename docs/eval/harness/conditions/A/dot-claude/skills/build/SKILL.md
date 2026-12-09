---
name: build
description: Implement and test the next task(s) of a planned spec and open a PR. Use when the PO asks to build, implement or continue a spec, or to fix a bug from an issue.
argument-hint: <spec number [task id] | issue number>
---

1. Take the next unticked task in `docs/specs/$ARGUMENTS-*/tasks.md` (or the issue). Stop if the
   spec is not Approved or an ADR it needs is still Proposed.
2. New or reworked screen: stop before UI code. `/uiux`, mock every screen and state as static
   HTML in the scratchpad, send phone and laptop screenshots to the PO and end your turn. Build
   only after the PO's OK, even for combined tasks or in a hurry.
3. Branch `feat/NNN-task` or `fix/<issue>`. Write tests from the acceptance criteria first, then
   the smallest change that meets them.
4. Verify as `CLAUDE.md` says (checks, app run, screenshots against the checklist).
5. `spec-reviewer` agent; `/security-review` too if personal data, login, permissions, input or
   secrets are touched. Fix what is real; unfixed security findings go in the PR.
6. Tick the task; update stale docs, and `CLAUDE.md` with any gotcha a future session needs.
7. Draft PR from the template with the test output.
