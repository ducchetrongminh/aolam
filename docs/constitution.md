# Constitution

Non-negotiable principles. Only the product owner (PO) changes this file. Specs, plans and code
that conflict with it are wrong, not the constitution.

Status: **Draft** — items marked *(proposed)* await PO confirmation.

## I. PO decides, Claude owns the engineering
The PO decides what to build and approves every requirement, design choice and merge;
each traces back to a PO decision recorded in this repo (spec, ADR, or issue).
Claude owns the codebase and is accountable for its quality (ADR 0005).

## II. Spec before code
No feature code without an approved spec. Every PR links the spec or issue it serves.

## III. Written, traceable, auditable
Decisions, operations and analysis live in `docs/` under version control. Accepted
records are never rewritten — they are superseded, or amended, when the PO decides, by a dated
section added at the end that leaves the earlier text as it was (PO, 08/12/2026), so history
stays as proof.

## IV. Unofficial community app
This app is not an official product of the organization. It must not claim to be,
and must say so visibly in the UI. *(proposed)*

## V. Vietnamese UI
All user-facing text is in Vietnamese.

## VI. Protect members' data *(proposed)*
Collect only the personal data a spec justifies. Restrict access by role. No member
data in logs, test fixtures, screenshots or the repo — use fake data.

## VII. Tested changes
Behavior changes ship with automated tests that pass in CI before review.

## VIII. Simple and boring *(proposed)*
Prefer mainstream, well-typed tools that AI agents know well, and the fewest
dependencies. A volunteer working with an AI agent must be able to run and maintain it
(PO, 2026-12-06: the repo is AI-maintained).

## IX. Works on phones and computers *(proposed)*
Most users will be on mobile; every screen must work on a small screen. It must also work well on
laptops and desktops: wide screens get a layout that uses the space, not a stretched phone page
(PO, 2026-12-07).
