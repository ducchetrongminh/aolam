---
name: spec
description: Turn a product-owner idea into a draft feature spec in Vietnamese and open a PR for approval. Use when the PO describes a new feature, operational need or process of the org.
argument-hint: <idea or issue number>
---

1. Read the idea (`$ARGUMENTS`; fetch the issue if a number), `docs/domain/`, existing
   `docs/specs/` and `docs/constitution.md`. Do not invent org facts.
2. Branch `spec/NNN-short-name`, NNN = next free number in `docs/specs/`.
3. Fill `docs/templates/spec.md` into `docs/specs/NNN-short-name/spec.md` in Vietnamese: why, what,
   user stories, testable acceptance criteria, out of scope. Every assumption goes under
   "Câu hỏi mở". `test/repo-rules.test.ts` checks the shape.
4. New terms → `docs/domain/glossary.md`, roles → `actors.md`, operations → `processes/<name>.md`.
5. Draft PR (`Trạng thái: Draft`); list the open questions in your reply. No plan or code until
   the PO approves.
