# 0004. Documentation language by document type

- Status: Accepted
- Date: 2026-12-06
- Decider: owner

## Context
The org operates in Vietnamese. Translating its operations into English loses the
original meaning. Technical material reads best in English, the language of the code.

## Decision
Pick a doc's main language by its type; use the other language only where needed.

| Type | Main language | Examples |
|---|---|---|
| Org operations / business analysis | Vietnamese | `docs/domain/*`, `spec.md` (what & why) |
| Technical | English | ADRs, `plan.md`, `tasks.md`, `CLAUDE.md`, constitution |
| Code, commits | English | identifiers, comments |

- Operation docs keep an English name in the title for navigation, e.g.
  `# Actors (Tác nhân)`; the content is Vietnamese.
- Code that refers to original org content quotes the Vietnamese in a comment.
- UI text stays Vietnamese (ADR 0002).
- When a doc is both technical and operational and the split is unclear, the agent
  asks the owner instead of choosing.

## Consequences
The original wording of the org's operations is preserved for audit and proof.
Readers of operation docs need Vietnamese; the glossary maps terms to code names.
