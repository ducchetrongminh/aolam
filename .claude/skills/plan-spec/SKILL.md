---
name: plan-spec
description: Write the technical plan, task list and proposed ADRs for an approved spec. Use when the PO asks to plan a spec whose status is Approved.
argument-hint: <spec number>
---

1. Stop unless `docs/specs/$ARGUMENTS-*/spec.md` is `Trạng thái: Approved`.
2. Read the code and ADRs it touches; prefer what exists over new code or dependencies.
3. `plan.md`, `tasks.md` from `docs/templates/` (English). Map every acceptance criterion to a
   test and a task. Tasks are small units; related ones
   can ship together in one PR, so mark which tasks group well.
4. Each hard-to-reverse choice (dependency, data model, hosting, auth) gets an ADR from
   `docs/templates/adr.md`, `Status: Proposed`, with real options.
5. PR naming the ADRs the PO must accept before `/build`.
