# 0019. Where to store decision numbers and Huynh trưởng training

- Status: Proposed
- Date: 2026-12-11
- Decider: product owner

## Context
Spec 009 prints the unit's đoàn phả page: for every bậc and every training camp a date and a
"Quyết định số" (decision number, text). Today a Đoàn sinh's bậc dates and camp year/passed are
**columns on `member`** generated from the lists in `src/levels.ts` (plan 001: "a bậc once, a
camp one row" is true by construction). Decision numbers are new (12 bậc + 3 camps for Đoàn
sinh). Huynh trưởng training is new too: bậc Kiên, Trì, Định, Lực and camps Lộc Uyển, A Dục
Sơn, Huyền Trang, Vạn Hạnh, each with a date and a decision number. A unit has at most about
100 Đoàn sinh (issue #50) and a few dozen Huynh trưởng.

## Options
1. **More generated columns on `member`.** `lv_<code>_no`, `camp_<code>_no` for Đoàn sinh;
   `ll_<code>_on`, `ll_<code>_no`, `lc_<code>_on`, `lc_<code>_no` for Huynh trưởng, from two new
   lists. Pros: same pattern as today, no change to spec 001/003/006 code, checks per column
   (decision number needs a date) as now, export and form code just iterate lists. Cons: about 15
   + 16 more nullable columns on a wide table; a new bậc or camp is a migration.
2. **One `member_training` table** (`unit_id`, `member_id`, `kind` bậc|camp, `code`, `on_date`,
   `exam_on`, `year`, `passed`, `decision_no`), unique per member and code. Pros: narrow
   `member`; a new bậc is data, not a migration. Cons: rewrites 001 (forms, list, rules), 003
   (import), 006 (export) and migrates live data; "a bậc once" now needs a unique index and
   joins everywhere; large change for no user-visible gain.
3. **Hybrid: keep old columns, new table for decision numbers and Huynh trưởng.** Cons: two
   places for one idea (a bậc's date and its number); every screen merges both.

## Decision
Option 1. It costs a wide table, but the table is tiny (about 100 rows per unit) and nothing
that works changes. Huynh trưởng lists are separate (`LEADER_LEVELS`, `LEADER_CAMPS` in
`src/levels.ts`), so Đoàn sinh logic (`suggestLevel`, branch rules) is untouched. Revisit
(option 2) if a third kind of record needs the same shape.

## Consequences
- Easier: one migration, forms and exports iterate lists; existing tests keep passing.
- Harder: `member` keeps growing; a Nội quy change to bậc names is a migration.
- Existing Đoàn sinh camp `year` and `passed` stay (spec 009 open question 1); Huynh trưởng camps
  store a date.
