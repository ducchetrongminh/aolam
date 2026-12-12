# 0030. Linking a login to an existing Huynh trưởng record

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #109)

## Context
ADR 0011 left open "linking an email to an existing Huynh trưởng record". Spec 016 needs it: a
promoted Đoàn sinh is a `huynh_truong` member **without an `account`**, and must still be invited
and approved like any Huynh trưởng (spec 002). Today an email on the list (`allowed_email`) or an
approved `join_request` always makes a **new** member plus account: SQL function `join_unit`
(allow list) and `requests.tsx` (approval). A second record would split the person's history and
take a second số danh bộ. Unit isolation (ADR 0006) must hold; `join_unit` is a security-definer
function reached before any unit is open.

## Options
1. **Create the `account` at promotion** with the email the manager types. No change to
   `join_unit`. Cons: no invitation step, so a mistyped email gives login to whoever owns it,
   without opening the link, and the person never confirms their own name. Skips the rule "invited
   and approved as usual".
2. **`allowed_email.member_id` (nullable, same unit, cascade) and a choice at approval.** An
   allow-list entry may point at a record without an account; `join_unit` then inserts only the
   `account` for that member and leaves the name alone. At approval the manager may choose a
   record without an account instead of creating a new one (a field in the POST; no column on
   `join_request`). Pros: same invite and approve path; no duplicate record; deleting the member
   removes the entry. Cons: `join_unit` and `unit_by_token` change (new migration, tests for both
   paths); leader queries must accept a member without account.
3. **Merge two records later.** Cons: moves numbers, dates and attendance between rows; far
   riskier than choosing the record at the start.

## Decision
Option 2 (PO). Rules: the target must be an active `huynh_truong` of the same unit with no
account (the foreign key `(unit_id, member_id)` and a check in the function); one entry per
email as now; an email that is already an account, an entry or a request is refused as today.

## Consequences
- Easier: promotion, and later "Huynh trưởng without login" records, use one path.
- Harder: every Huynh trưởng query that joined `account` with an inner join (`leaders.tsx`,
  `positions.tsx`) must become a left join, or promoted people vanish from the list; tests for
  each.
