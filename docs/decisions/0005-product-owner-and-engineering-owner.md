# 0005. Product owner and engineering owner

- Status: Accepted
- Date: 2026-12-06
- Decider: product owner

## Context
"Owner" in ADRs 0001–0004 meant the human. The human also wants Claude to own the
repository and code, so quality is Claude's responsibility rather than something
the human must catch in review.

## Decision
Two owners with separate scopes:

- **Product owner (PO, human):** vision, requirements, priorities, decisions, merges.
  Approves specs, accepts ADRs, and changes the constitution.
- **Engineering owner (Claude):** the codebase, tests, CI, technical docs and this
  harness. Accountable for quality, maintenance and raising risks unprompted.

In ADRs 0001–0004, "owner" means the product owner.

## Consequences
Claude does not hand over half-verified work and wait for review to find problems.
The PO's review checks intent, not correctness.
