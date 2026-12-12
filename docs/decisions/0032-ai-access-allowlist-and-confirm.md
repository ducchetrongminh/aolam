# 0032. What the AI sees and writes: allowlist, preview and confirm, audit

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #106)

## Context
Spec 016: the AI has the rights of the manager who connected it, in one unit; phone and address are never
read by the AI but may be written (PO, 2026-12-12, amended the same day: users hand the AI raw data and want
it saved); every write goes through a preview the person confirms; edits to existing Đoàn
sinh are allowed, deletes are not; every write is logged without personal content. Children's data is
involved (ADR 0010, constitution VI). ADR 0012 already chose, for imports, that rows wait only in the
browser and the server keeps ids and hashes. Here the "browser" is the AI conversation.

## Options
**What tools return**
1. **Allowlist of fields per tool** (default deny): new columns stay hidden until someone adds them.
2. **Deny list** (everything except phone and address): new columns, e.g. from later specs, would flow to
   the AI by accident. Rejected.

**Where a pending write waits**
A. **Stateless, as ADR 0012 option 2:** the AI sends rows; the server stores `ai_preview` (id, unit,
   connection, hash of the rows and of the result, time) and no personal data; confirm sends the rows and id
   back and is accepted only if the hash and a fresh classification match. Pros: no children's data waits on
   our server or in backups. Cons: the AI must resend the rows (up to 100 rows, a few tens of KB).
B. **Rows stored on the server** until confirm. Pros: confirm is just an id. Cons: pending personal data
   in the database and Neon history, which ADR 0012 rejected.

**Edits**
X. **One preview/confirm pair per kind** (`preview_member_edit`/`confirm_member_edit`) reusing the web
   validators. Y. **A generic "update" tool**: fewer tools, but it bypasses the per-field rules and the diff.

## Decision
1, A, X (proposed).
- **Allowlist (phase 1)**: full name, pháp danh, birth date, gender, Đoàn, Đội/Chúng/Đàn, squad role,
  joined, vow, bậc and trại dates, current bậc, guardian name, status. Not returned: guardian
  phone, address, birthplace, parents' names, register numbers, refuge, ordination, decision numbers, ids of
  other tables.
- **Write-only fields**: guardian phone and address. The write tools accept them (import template column
  `phone` stays in `IMPORT_COLUMNS`; edit accepts both), validated by the web rules (`parsePhone`, address
  length). No read tool returns them, `describe_schema` lists them as "chỉ ghi". The preview shows the new
  value as the AI sent it (the AI already holds it) and, for the old one, only "đã có giá trị, sẽ thay" or
  "chưa có"; a test seeds an old value and scans every response for it. The audit stores which fields
  changed (names of fields), never values. Duplicate detection (name + birth date) needs no write-only field.
  Birthplace, parents' names and the other spec 009 fields stay neither readable nor writable in phase 1.
- **Tools, phase 1**: `describe_schema`, `list_troops`, `list_members`, `preview_import`, `confirm_import`,
  `preview_member_edit`, `confirm_member_edit`. No delete, no role or position change, no join approval,
  no connection management, no export.
- **Preview/confirm**: option A with the rules in plan 016; preview valid 1 hour; confirm re-runs the same
  validators as the web pages (`classify`, `validateMemberChange`) under `FOR UPDATE` on the unit row, as
  `import.tsx` does; any change → refuse with "xem trước lại"; second confirm finds no row. Write tools are
  annotated `readOnlyHint: false` and are not `destructiveHint`, so the AI apps show their approval prompt.
- **Audit**: one `ai_audit` row per tool call that writes or is refused: grantor id, client name, tool,
  outcome, count, time. No names, birth dates, phones or row contents. Kept 12 months. The unit's managers
  see the whole log; any other grantor, later, only their own.
- **Errors** returned to the AI are fixed Vietnamese sentences with row numbers and column names, never
  values from other rows and never SQL.
- The allowlist is one exported constant with a test that fails if a column is returned outside it.

## Consequences
- Easier: a new column cannot leak by accident; no personal data waits on the server; one rule set for web
  and AI.
- Harder: the AI resends rows at confirm; a phase-1 AI cannot read fields humans can (address, parents), and cannot check what it wrote to the phone and address fields (it knows only what it sent);
  which the PO can widen later with a spec per field group; refactoring `import.tsx` and `doan-sinh-form.tsx`
  to share their write and validate parts is part of T5 and T6.
- The server cannot see the person's "yes" in the chat. The two-call shape, the AI apps' approval prompt, hash
  binding, the rate limit and the audit are the controls; the consent page says this plainly.
