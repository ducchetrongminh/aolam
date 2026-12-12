---
name: build
description: Implement and test the next task(s) of a planned spec and open a PR. Use when the PO asks to build, implement or continue a spec, or to fix a bug from an issue.
argument-hint: <spec number [task id] | issue number>
---

1. Take the next unticked task in `docs/specs/$ARGUMENTS-*/tasks.md` (or the issue). Also take
   following tasks that are related or can be done together; one PR for the group, to save CI,
   test runs and tokens. Split only if unrelated, risky or the PO asks. Stop if the spec is not
   Approved or an ADR it needs is still Proposed.
2. New or reworked screen: stop before UI code. `/uiux`, mock every screen and state as static
   HTML in the scratchpad, send phone and laptop screenshots to the PO and end your turn. Build
   only after the PO's OK, even for combined tasks or in a hurry.
3. Write tests from the acceptance criteria first, then the smallest change that meets them.
4. Run the checks in `CLAUDE.md`; for UI, view phone and laptop screenshots (fake data) of every
   step and state as a first-time user. Never commit screenshots.
5. `/security-review` if personal data, login, permissions, input or secrets are touched.
6. Tick the tasks; update stale docs. Run the checks once for the whole group. Draft PR from the
   template listing every task covered, with the test output.
