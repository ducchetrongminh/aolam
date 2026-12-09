# 0012. Where an import's rows wait between preview and confirm

- Status: Accepted
- Date: 2026-12-08
- Decider: product owner (accepted 2026-12-08, PR #57)

## Context
Spec 003 (import Đoàn sinh from a file) reads a file, shows a preview, and adds the rows only
when the manager confirms. Between the two requests the parsed rows (children's names, birth
dates, parents' phone numbers) must be somewhere. The spec says:
- the original file is deleted once it has been read; only the template columns are kept;
- cancelling deletes the import's data at once; an abandoned import is gone within 24 hours;
- the pending data is **not in backups** and its content is **never in logs**;
- only the person who started the import can see or confirm it; a changed URL answers like an
  import that does not exist; confirming twice adds nothing twice.

The database is Neon (ADR 0009). Neon keeps a point-in-time restore history of every write for
its retention window, and the planned nightly dump (ADR 0010, runbook) would copy every table
unless told otherwise. A unit imports a file a few times in its life; files have about 50 rows,
at most 1,000.

## Options
1. **Rows in a database table** (`member_import` with a `jsonb` column, row-level security,
   purged after 24 hours, excluded from the nightly dump with `--exclude-table-data`).
   Pros: simplest code; the preview can be a normal `GET` page. Cons: the rows still enter
   Neon's restore history for its retention window, which is a backup the app cannot exclude
   them from, so the spec's "not in backups" holds only for our own dump; children's data sits
   on the server for up to 24 hours for an import nobody finishes.
2. **Rows only in the manager's browser; the server keeps an id and a hash.** The preview page
   carries the parsed rows (template columns only, normalised) in a hidden form field. The
   server stores one row without personal data: `member_import` (`id`, `unit_id`,
   `member_id` of the starter, SHA-256 of the rows, SHA-256 of the preview result,
   `created_at`). Confirm posts the rows back; the server accepts them only if the import row
   exists for this unit and this person, is under 24 hours old and the hash matches, then checks
   every row again. Cancel and confirm delete the import row; a daily job deletes rows older than
   24 hours. Pros: no personal data of a pending import is ever stored on the server, so it is
   in no backup, Neon history included; nothing to purge but ids; double confirm and replay
   after cancel fail because the row is gone. Cons: the preview exists only as the response to
   the upload and confirm posts (refreshing the page re-posts the file); the confirm post carries
   the rows again (about 30 KB for 50 rows, under 1 MB for 1,000); while the preview is open the
   rows sit in that browser tab, often on a shared phone, so responses must send `Cache-Control:
   no-store` to keep them out of the back/forward cache and history; a little more code (hashing,
   hidden field).
3. **Read the file again at confirm** (the manager selects it a second time). Pros: nothing kept
   at all. Cons: an extra step that people will get wrong (another file, an edited file); the
   result could differ from the preview without the manager noticing.
4. **Rows encrypted in the database with a key only the browser holds** (the key in a cookie or
   the URL fragment, the ciphertext in `member_import`). Pros: a normal `GET` preview that can be
   reloaded; backups and Neon history hold only ciphertext. Cons: key handling (where the key
   lives, that it never reaches a log or the server at rest) is easy to get subtly wrong; the
   ciphertext still sits in backups, so "not in backups" depends on the encryption being right;
   more code than option 2 for a page people use a few times.
5. **Workers KV or Durable Object with a 24-hour TTL.** Pros: expiry built in. Cons: a second
   data store to secure, back up or not, and test; KV is eventually consistent, so double
   confirm needs the database anyway; data leaves the Singapore region by design (KV replicates
   globally), which touches ADR 0010's cross-border dossier.

## Decision
Option 2. It is the only option where "not in backups" is true without relying on a
provider's retention settings, and the spec's other rules (only the starter, 24 hours, cancel
deletes, no double add) follow from the import row's existence. The extra code is small and is
tested like everything else. Option 4 buys a reloadable preview, which the spec does not ask
for, at the cost of key management.

## Consequences
- Easier: the pending data needs no purge, no backup exclusion and no mention in the data
  protection dossiers beyond "processed in memory during the request".
- Harder: the preview cannot be bookmarked or reopened; leaving the page means uploading the
  file again (the spec already accepts that abandoned imports are lost).
- The confirm request is the one place where rows come from the client after the preview, so it
  must re-validate everything (it would anyway: the spec requires a recheck at confirm).
- `purge_expired()` also deletes `member_import` rows older than 24 hours.

## Amendment (2026-12-08, PO)
Decided by the product owner while approving the T3 mock-ups; the text above is kept as the
record of the first decision.

The server keeps **nothing** of a pending import: no `member_import` row, so no id, no hashes, no
24-hour expiry and no purge. Reloading, leaving or cancelling returns the manager to the start
page to choose the file again. The rows still live only in the preview page (template columns,
hidden field, `Cache-Control: no-store`), and the confirm form posts them back with the preview's
fingerprint.

Why the import row is not needed:
- Confirm re-parses and re-classifies the posted rows against the unit's current data under the
  unit lock, and adds only if the result's fingerprint equals the one posted with the form;
  otherwise it shows the new preview. The posted fingerprint is the client's claim, but forging it
  only lets a manager add rows that pass every check, which the manager may do anyway.
- Confirming twice, or the same file in two tabs: the lock runs the confirms one after the other;
  the second finds the people "Đã có", so its fingerprint differs and nothing is added twice.
- "Only the starter may confirm" and the 24-hour window protected the stored row; with no row
  they protect nothing (any manager of the unit may import the same file).

Consequences instead of the ones above: no `member_import` table and no change to
`purge_expired()`; no "this import is gone" page; reloading the preview makes the browser offer
to post the file again, which only reads it again and stores nothing.
