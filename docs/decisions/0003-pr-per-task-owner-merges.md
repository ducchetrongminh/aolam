# 0003. One PR per task, owner merges

- Status: Accepted
- Date: 2026-12-06
- Decider: owner

## Context
The agent writes and tests code; the owner must stay in control of what ships.

## Options
1. Agent opens a PR per task; owner reviews and merges
2. Agent auto-merges when CI is green
3. Agent commits directly to main

## Decision
Option 1.

## Consequences
The owner is the gate on every change. PRs must be small and self-explanatory
(spec link, test output, screenshots) so review is quick.
