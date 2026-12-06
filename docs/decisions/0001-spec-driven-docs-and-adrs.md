# 0001. Spec-driven development with ADRs

- Status: Accepted
- Date: 2026-12-06
- Decider: owner

## Context
An AI agent is the developer and tester; the owner gives vision and decisions.
Specs, decisions, operations and business analysis must stay in the repo for
explicitness, clarification, audit and proof. Bugs and small requests may use
GitHub Issues.

## Options
1. Spec-driven (GitHub Spec Kit style) + MADR ADRs + domain docs
2. arc42 + ADRs — thorough but architecture-centric, heavy, weak on business processes
3. ADRs + use cases only — least ceremony, weak traceability

## Decision
Option 1. Constitution → per-feature spec/plan/tasks → PRs that cite them.
Decisions as numbered, immutable ADRs. How the org operates in `docs/domain/`.

## Consequences
Every change traces back to an owner-approved document. Costs a spec step before
each feature; small bug fixes go through issues to keep that light.
