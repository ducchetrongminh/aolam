---
name: build
description: Implement and test the next task(s) of a planned spec and open a PR. Use when the PO asks to build, implement or continue a spec, or to fix a bug from an issue.
argument-hint: <spec number [task id] | issue number>
---

1. Pick the next unticked task in `docs/specs/$ARGUMENTS-*/tasks.md` (or the issue).
   Stop if its spec is not Approved or a Proposed ADR it needs is not Accepted.
2. Branch `feat/NNN-task` or `fix/<issue>`. Implement the smallest change that meets
   the acceptance criteria. Write the tests first from the criteria where you can.
3. Verify it yourself: run the test/lint/build commands in `CLAUDE.md`; for UI, run the
   app, take screenshots with fake data of every screen and state, and review each one
   against the UI checklist in `CLAUDE.md` before the PR (layout checks alone are not UX). Never call it done without output.
4. Run the `spec-reviewer` agent. If the change touches personal data, login,
   permissions, input handling or secrets, also run `/security-review`. Fix what is
   real; rerun checks. Security findings you can't fix go in the PR for the PO.
5. Tick the task, update stale docs, and update `CLAUDE.md` if you learned a command
   or gotcha a future session needs.
6. Open a draft PR from the template with the test output and screenshots. Screenshots go
   to the `screenshots` branch, never into the PR (see "Screenshots for PRs" in `CLAUDE.md`).
