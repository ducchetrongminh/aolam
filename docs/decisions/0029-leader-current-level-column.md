# 0029. Where to store a Huynh trưởng's current bậc

- Status: Proposed
- Date: 2026-12-12
- Decider: product owner

## Context
Spec 016: when a Đoàn sinh is promoted, the manager picks the Huynh trưởng bậc being studied now
(Kiên, Trì, Định, Lực; Trì by default). A Đoàn sinh's "bậc đang học" is `member.current_level`
(spec 001), a stored column constrained to the Đoàn sinh bậc codes (`LEVELS`). The two lists share
a code: `kien` is Kiến (ngành Thanh) in `LEVELS` and Kiên in `LEADER_LEVELS`. Spec 016 also lets
the promotion be reversed, which must give back the Đoàn sinh's own bậc.

## Options
1. **Widen `current_level` to both lists.** One column. Cons: the code `kien` clashes, so one
   list needs new codes (a data migration of every Đoàn sinh row, import files and tests); the
   check must also tie the code to the kind; reversing a promotion loses the Đoàn sinh bậc.
2. **New nullable column `leader_current_level`** (check: Kiên, Trì, Định, Lực; only for
   `huynh_truong`). `current_level` is cleared on promotion and recomputed on reversal with the
   existing `suggestLevel`. Pros: no code clash, no migration of existing rows, each kind keeps
   its own meaning. Cons: one more column; screens pick the column by kind.
3. **Compute from the dates** (latest `leader_lv_*_on` + 1). No column. Cons: spec 001 chose a
   stored bậc on purpose (the PO proposes, the user sets it); a Huynh trưởng with no dates yet,
   like a just-promoted one, would show nothing.

## Decision
Option 2 (proposed). Migration adds the column and its check; a check keeps it null for
`doan_sinh` rows.

## Consequences
- Easier: Đoàn sinh code, import and filters stay as they are.
- Harder: Huynh trưởng list, detail page and Excel export show the second column by kind.
