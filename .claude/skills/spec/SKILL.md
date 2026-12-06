---
name: spec
description: Turn a product-owner idea into a draft feature spec in Vietnamese and open a PR for approval. Use when the PO describes a new feature, operational need or process of the org.
argument-hint: <idea or issue number>
---

1. Read the idea (`$ARGUMENTS`; fetch the issue if it is a number), `docs/domain/`,
   existing `docs/specs/` and `docs/constitution.md`. Do not invent org facts.
2. Branch `spec/NNN-short-name`, NNN = next free number in `docs/specs/`.
3. Copy `docs/templates/spec.md` to `docs/specs/NNN-short-name/spec.md`. Fill it in
   Vietnamese (ADR 0004): why, what, user stories, testable acceptance criteria,
   out of scope. Every assumption you made goes under "Câu hỏi mở".
4. Add new terms to `docs/domain/glossary.md`, roles to `actors.md`, operations to
   `processes/<name>.md` (Vietnamese).
5. Open a draft PR (`Trạng thái: Draft`) and list the open questions in your reply so
   the PO can answer them. Do not plan or code until the PO approves.
