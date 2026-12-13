# 0010. Real data on the free tier abroad

- Status: Accepted
- Date: 2026-12-07
- Amended: 2026-12-09 — PO drops the dossiers (see "Amendment")
- Decider: product owner (PR #9)
- Supersedes: the "test data only until the PO decides where real data lives" part of
  ADR 0009

## Context
ADR 0009 put the app on Cloudflare Workers and Neon (Singapore) and allowed only test data
until the PO decided where real data would live. Since then (PO discussion, 2026-12-07):
- Luật 91/2025/QH15 does not require personal data to stay in Vietnam. Transfer abroad is
  allowed with a cross-border transfer impact assessment dossier submitted to the Ministry
  of Public Security (Bộ Công an) within 60 days of the first transfer (Điều 20, as cited
  by the PO's source; to be checked against the official text).
- The data-localization duty in the Cybersecurity Law (Luật An ninh mạng 2025, số
  116/2025/QH15, in force since 2026-07-01, which merged the 2018 law) is placed on
  enterprises providing telecom, Internet or value-added services. The project is an
  unregistered, unpaid community project, so it most likely falls outside it (to be
  confirmed by a lawyer).
- A processing impact assessment (Điều 21) is most likely required of any controller or
  processor, not only enterprises; it is a document we write and keep.

## Options
1. **Stay on the free tier abroad for real data; prepare both dossiers.** Free; legal
   path is paperwork.
2. **Move to a server in Vietnam before real data** (ADR 0009 option 2). About
   150,000–400,000 VND a month; no cross-border dossier.
3. **Test data only, indefinitely.** No legal duties; no real use.

## Decision
Option 1 (PO, 2026-12-07): production runs on Cloudflare Workers and Neon (Singapore)
until the PO decides otherwise. Real unit data may go in once all of these are done:
- The intro page, data terms and parental consent are built (the separate spec that
  spec 002 already requires before real use). The consent text says the data is stored
  and processed outside Vietnam.
- The processing impact assessment and the cross-border transfer impact assessment
  (`docs/legal/`) are finalized on the official forms of Nghị định 356/2025/NĐ-CP and
  signed; the cross-border dossier is submitted within 60 days of the first real data.
- Backups, a failure alert and a tested restore are in place (ADR 0009).
- The Google OAuth consent screen is published (it stays in "Testing" until then, ADR
  0009), which may need the project's own domain.

A lawyer's review of the dossiers, the terms and the consent wording remains strongly
recommended (ADR 0006); the PO decides whether to wait for it.

## Amendment (PO, 2026-12-09)
The PO drops both dossiers (processing impact assessment, cross-border transfer
assessment) and deletes the drafts in `docs/legal/`; no lawyer is available. The PO accepts
the legal risk of not preparing or submitting them. What remains before real data: the
public data terms (`/dieu-khoan`, done), parental consent collected by each unit, backups
and a tested restore, the Google consent screen. Superseded: the dossier gate above and
"each new spec updates `docs/legal/`" below. If a regulator or lawyer later says the
dossiers are required, write them then; the content is in git history (PR #13 branch).

## Consequences
- Easier: no hosting cost; no migration before launch.
- Harder: the dossiers must be kept current (Điều 22) whenever data, purposes or
  providers change; each new spec that adds personal data updates `docs/legal/`.
- Harder: the project carries the legal risk of its reading of the law until a lawyer
  confirms it. If the reading turns out wrong, the fallback is ADR 0009 option 2, with no
  change to the app's logic.

## Note, 12/12/2026 (spec 013)
Unit files are kept in the unit's own Google Drive, not on the free tiers. The dossiers in
`docs/legal/` must name Google Drive as a place where unit data lives (terms version 2026-12-12b, AI providers since 2026-12-13
already does). The refresh token is stored encrypted (`DRIVE_TOKEN_KEY`, runbook).
