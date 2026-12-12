# 0003. One PR per related task group, owner merges

- Status: Accepted
- Date: 2026-12-06
- Decider: owner

## Context
The agent writes and tests code; the owner must stay in control of what ships.

## Options
1. Agent opens a PR per task or per group of related tasks; owner reviews and merges
2. Agent auto-merges when CI is green
3. Agent commits directly to main

## Decision
Option 1. Amended 2026-12-12: not strictly one PR per task. Related tasks, or tasks that can be
done together, go in one PR to cut CI runs, test runs and tokens. Split only when tasks are
unrelated, a task is risky or hard to review, or the owner asks.

## Consequences
The owner is the gate on every change. PRs must stay self-explanatory (spec link, tasks covered,
test output, screenshots) so review is quick; a grouped PR lists each task it covers.
