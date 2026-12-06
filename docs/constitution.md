# Constitution

Non-negotiable principles. Only the owner changes this file. Specs, plans and code
that conflict with it are wrong, not the constitution.

Status: **Draft** — items marked *(proposed)* await owner confirmation.

## I. Owner decides
The agent proposes, the owner approves. Every requirement, design choice and merge
traces back to an owner decision recorded in this repo (spec, ADR, or issue).

## II. Spec before code
No feature code without an approved spec. Every PR links the spec or issue it serves.

## III. Written, traceable, auditable
Decisions, operations and analysis live in `docs/` under version control. Accepted
records are never rewritten — they are superseded, so history stays as proof.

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
Prefer mainstream, well-known tools and the fewest dependencies. Volunteers with
little time must be able to run and maintain it.

## IX. Works on phones *(proposed)*
Most users will be on mobile; every screen must work on a small screen.
