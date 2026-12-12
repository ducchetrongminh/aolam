# 0034. What the AI reads: everything except personal data, enforced by a column classification

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #121)

## Context
Spec 017 (PO, 2026-12-12): the AI reads all data the grantor can see **except PII**, and PII is write-only.
Names and birth dates are not PII (the AI needs them to list, take attendance and detect duplicates).
Decision numbers and register numbers (số sổ gia đình, số sổ BHD) are not PII; the app stores no CCCD.
PII: phone, address, email, birthplace, parents' and guardians' names. ADR 0032 chose an allowlist of
fields per tool because a new column must not reach the AI by accident; that is still a good rule, now
for many more tables. Spec 017 narrows spec 016 on one point: **guardian name becomes write-only**
(ADR 0032 allowed reading it).

## Options
1. **Deny list of PII columns.** Pros: smallest code. Cons: a new column, e.g. from a later spec, flows to
   the AI unnoticed; ADR 0032 rejected this.
2. **Per-table classification, enforced by a test.** One exported map: every column of every AI-visible table
   is `read`, `pii` (write-only) or `never` (internal: ids of other tables, hashes, tokens, audit,
   storage keys). Read tools build their output only from `read` columns; write tools accept `read` and
   `pii` columns that the web lets the grantor edit. A test walks the Drizzle schema and **fails when a
   column is missing from the map**, so a new column is a conscious choice. Pros: default deny stays;
   "everything except PII" is the content of the map; one place to read. Cons: someone must classify each
   new column (that is the point).
3. **A Postgres role and views for the AI** (`ai_member_v` without PII columns; the AI's transaction
   runs as that role). Pros: a bug in a tool cannot read a PII column. Cons: second role, views and
   grants to maintain in every migration; RLS and `withUnit` need rework; not needed at 100 members/unit.

## Decision
Option 2 (proposed); option 3 stays open if a leak ever happens.
- Map in `src/ai-schema.ts`, by table: `member` (Đoàn sinh and Huynh trưởng), `troop`, `squad`,
  `activity`, `attendance` tables, `asset`, `unit` (info), `drive_folder`, `drive_file`. Seed
  classification: `pii` = guardian phone, guardian name, address, email, birthplace, father's and mother's
  names (and any column of the same kind in spec 009 profile fields); `read` = all other profile fields,
  dates, bậc and trại with decision numbers, register numbers, status, assignments; `never` = ids of
  other tables, storage ids, token or hash columns.
- Preview rule from ADR 0032 stays for `pii`: the new value as sent, the old one only as "đã có giá trị,
  sẽ thay" or "chưa có"; audit stores field names only.
- Tests: the classification test above; a PII scan that seeds a value in every `pii` column and scans
  every read tool's response and every preview and error body.
- This replaces the "Allowlist (phase 1)" and "Write-only fields" paragraphs of ADR 0032 (status: those
  paragraphs superseded by this ADR; the rest of 0032 stands).

## Consequences
- Easier: "AI reads all but PII" is one reviewable map; new columns cannot leak.
- Harder: every later spec that adds a column must classify it (CI fails otherwise); an AI that
  imported guardian names under spec 016 can still write them but no longer read them back.
