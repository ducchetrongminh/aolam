---
name: build
description: Implement and test the next task(s) of a planned spec and open a PR. Use when the PO asks to build, implement or continue a spec, or to fix a bug from an issue.
argument-hint: <spec number [task id] | issue number>
---

1. Pick the next unticked task in `docs/specs/$ARGUMENTS-*/tasks.md` (or the issue).
   Stop if its spec is not Approved or a Proposed ADR it needs is not Accepted.
2. **New or reworked screen? Stop before any UI code.** Run `/uiux`, mock every screen and state
   as static HTML in the scratchpad, screenshot it (phone and laptop), send it to the PO with
   `SendUserFile` and **end your turn**. Build the screens only after the PO says OK. Combined
   tasks or a hurry are no exception.
3. Branch `feat/NNN-task` or `fix/<issue>`. Implement the smallest change that meets
   the acceptance criteria. Write the tests first from the criteria where you can.
4. Verify it yourself: run the test/lint/build commands in `CLAUDE.md`; for UI, run the
   app, take screenshots with fake data of every screen and state, and review each one
   against the UI checklist in `CLAUDE.md` before the PR (layout checks alone are not UX). Never call it done without output.
5. Run the `spec-reviewer` agent. If the change touches personal data, login,
   permissions, input handling or secrets, also run `/security-review`. Fix what is
   real; rerun checks. Security findings you can't fix go in the PR for the PO.
6. Tick the task, update stale docs, and update `CLAUDE.md` if you learned a command
   or gotcha a future session needs.
7. Open a draft PR from the template with the test output. Screenshots are shown to the PO in
   the session, never committed or embedded (see "Screenshots" in `CLAUDE.md`).
