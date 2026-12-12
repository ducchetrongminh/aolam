# 0019. Where to store decision numbers, camp dates and Huynh trưởng training

- Status: Accepted
- Date: 2026-12-11
- Decider: product owner (accepted 2026-12-12, PR #84)

## Context
Spec 009 prints the unit's đoàn phả page: for every bậc and every training camp a date and a
"Quyết định số" (decision number, text, optional). Today a Đoàn sinh's bậc dates and camp
year/passed are **columns on `member`** generated from the lists in `src/levels.ts` (plan 001:
"a bậc once, a camp one row" is true by construction). New in spec 009: a decision number for
each bậc and camp; camps stored as a **date** instead of a year (PO, 12/12/2026); Huynh trưởng
can record the bậc and camps they did as Đoàn sinh (the same columns, now also filled for
`huynh_truong` rows); and Huynh trưởng training of their own: bậc Kiên, Trì, Định, Lực and
camps Lộc Uyển, A Dục, Huyền Trang, Vạn Hạnh, each with a date and a decision number. A unit has at most about
100 Đoàn sinh (issue #50) and a few dozen Huynh trưởng.

## Options
1. **More generated columns on `member`.** Names spell things out: `lv_<code>_decision_no`
   and `camp_<code>_decision_no` for the existing Đoàn sinh lists; `camp_<code>_year` becomes
   `camp_<code>_on` (date, migrated as 1 January of the year); for Huynh trưởng
   `leader_lv_<code>_on`, `leader_lv_<code>_decision_no`, `leader_camp_<code>_on`,
   `leader_camp_<code>_decision_no`, from two new lists `LEADER_LEVELS`, `LEADER_CAMPS`. Pros:
   same pattern as today, checks per column (decision number needs a date) as now, export and
   form code just iterate lists. Cons: about 15 + 16 more nullable columns on a wide table; the
   year → date change touches 001, 003, 006 code; a new bậc or camp is a migration.
2. **One `member_training` table** (`unit_id`, `member_id`, `kind` bậc|camp, `code`, `on_date`,
   `exam_on`, `passed`, `decision_no`), unique per member and code. Pros: narrow
   `member`; a new bậc is data, not a migration. Cons: rewrites 001 (forms, list, rules), 003
   (import), 006 (export) and migrates live data; "a bậc once" now needs a unique index and
   joins everywhere; large change for no user-visible gain.
3. **Hybrid: keep old columns, new table for decision numbers and Huynh trưởng.** Cons: two
   places for one idea (a bậc's date and its number); every screen merges both.

## Decision
Option 1. It costs a wide table, but the table is tiny (about 100 rows per unit) and nothing
that works changes except the camp year → date. Huynh trưởng's own lists are separate
(`LEADER_LEVELS`, `LEADER_CAMPS` in `src/levels.ts`), so Đoàn sinh logic (`suggestLevel`,
branch rules) is untouched and the Đoàn sinh bậc and camp columns are reused as they are for a
Huynh trưởng's history. Revisit (option 2) if a third kind of record needs the same shape.

## Consequences
- Easier: one migration, forms and exports iterate lists; existing tests keep passing.
- Harder: `member` keeps growing; a Nội quy change to bậc names is a migration.
- Camp `passed` is dropped (PO, 12/12/2026: a camp date means passed; migration 0031 clears the date of a camp not passed); `year` is replaced by a date. The migration cannot know the real day, so
  it writes 1 January; people correct it when they know.
