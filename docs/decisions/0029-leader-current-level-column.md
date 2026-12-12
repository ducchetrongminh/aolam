# 0029. Where to store a Huynh trưởng's current bậc

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #109)

## Context
Spec 016: when a Đoàn sinh is promoted, the manager picks the Huynh trưởng bậc being studied now
(Kiên, Trì, Định, Lực; Trì by default). A Đoàn sinh's "bậc đang học" is `member.current_level`
(spec 001), a stored column constrained to the Đoàn sinh bậc codes (`LEVELS`). The two lists share
one code: `kien` is Kiến (ngành Thanh) in `LEVELS` and Kiên in `LEADER_LEVELS`. Spec 016 also lets
the promotion be reversed, which must give back a Đoàn sinh bậc.

## Options
1. **Reuse `current_level`, with a distinct value for the Huynh trưởng Kiên** (PO's proposal).
   The column accepts the Đoàn sinh codes plus `kien_huynh_truong`, `tri`, `dinh`, `luc`. One
   column, no new migration of existing rows (only the check is widened). Cons: the check must
   tie the values to the kind; a small mapping from `LEADER_LEVELS` code to this value (only
   `kien` differs); the code that reads `current_level` as a Đoàn sinh bậc must not see the
   Huynh trưởng values.
2. **New nullable column `leader_current_level`.** No clash, nothing to map. Cons: one more column and
   a second place to read.
3. **Compute from the dates.** No column. Cons: spec 001 chose a stored bậc on purpose; a
   just-promoted Huynh trưởng with no dates would show nothing.
4. **Rename the Huynh trưởng `kien` code everywhere.** Cons: renames the `leader_lv_kien_*`
   columns, a bigger migration for one clash.

## Decision
Option 1 (PO). `current_level` allowed values: the `LEVELS` codes, and the Huynh trưởng values
`kien_huynh_truong`, `tri`, `dinh`, `luc`. Checks: a `doan_sinh` row holds only a `LEVELS` code
(or null); a `huynh_truong` row holds only a Huynh trưởng value (or null). Promotion writes the
chosen Huynh trưởng value; reversal writes a Đoàn sinh bậc again (`suggestLevel`, else the
smallest bậc of the Đoàn's ngành). One mapping function `leaderCurrentLevel(code)` in
`src/levels.ts` turns `kien` into `kien_huynh_truong` and leaves the others as they are.

## Consequences
- Easier: one column and one "bậc đang học" cell for both kinds; no new column to migrate or export.
- Harder: lists and filters that show `current_level` must label by kind (`levelLabel` for Đoàn
  sinh, the Huynh trưởng label for the others); tests for the kind check, both directions.
