---
name: tech-plan
description: Write the technical plan, task list and proposed ADRs for an approved spec. Use when the PO asks to plan a spec whose status is Approved.
argument-hint: <spec number>
---

1. Open `docs/specs/$ARGUMENTS-*/spec.md`. If it is not `Trạng thái: Approved`, stop
   and tell the PO.
2. Read the code and ADRs it touches. Prefer what already exists over new code or
   dependencies.
3. Write `plan.md` and `tasks.md` from `docs/templates/` (English). Map every
   acceptance criterion to a test in "Testing" and to a task. Tasks are PR-sized.
4. Each hard-to-reverse choice (dependency, data model, hosting, auth) gets an ADR from
   `docs/templates/adr.md` with `Status: Proposed` and real options.
5. Open a PR. Name the ADRs the PO must accept before `/build` can start.
