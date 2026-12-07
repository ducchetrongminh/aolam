# 0006. Unit isolation in one shared deployment

- Status: Accepted
- Date: 2026-12-06
- Decider: product owner (accepted 2026-12-07, PR #9)

## Context
The app serves the Gia Đình Phật Tử (GĐPT) organization. GĐPT has four levels:
central, province, district and the local unit, "đơn vị cơ sở" (`NQ III.15`, see
`docs/domain/noi-quy-gdpt.md`). The app runs the operations of local units: any GĐPT
unit can use it, and only a unit's Huynh trưởng log in.

The PO's requirements:
- Units share no data and cannot see each other, like separate GCP projects.
- Most Huynh trưởng are not technical and cannot deploy or run software. The
  community project deploys and runs the app; units only use it.

A unit has about 50 people (Đoàn sinh + Huynh trưởng).

## Options
1. **Separate deployment per unit** (own app + own database). Strongest isolation. Each
   unit needs someone to deploy and run it — ruled out by the PO: units can't.
2. **One deployment, one database per unit.** Isolation at the data layer, but the
   operator must create, migrate and back up one database per unit.
3. **One deployment, one shared database, a unit id on every row** (multi-tenant).
   One thing to run, upgrade and back up. A missed filter in code would leak one
   unit's data to another, so isolation must not rest on code review alone.

## Decision
Option 3 (PO). Isolation is a hard requirement, enforced in depth (proposed):
- Every table holding unit data has a non-null unit id.
- A user (Google account) may belong to several units (PO, 2026-12-06), with a
  separate leader record in each, and works in one unit at a time. Each page carries the
  unit it shows (e.g. in its URL), so a page of unit A can only ever act on unit A even
  if the user opened unit B elsewhere. The server never trusts that unit id: on every
  request it checks the logged-in user is an active leader of that unit, and answers as
  for a missing unit otherwise. A session-wide "selected unit" is not used: an old tab
  would then write into the wrong unit.
- A few narrow checks cross units: by the user's own email (their own units and
  pending requests), by a unit's join link, and the list of unit names in a ward when
  creating a unit. None returns another unit's data.
  The business rules (who may join where, what each check may show) are in spec 002, in
  Vietnamese: sections "Huynh trưởng" and "Cách ly".
- The database itself enforces the unit filter (e.g. row-level security), so a query
  that forgets it returns nothing instead of another unit's data. Exact mechanism
  goes in the tech stack ADR.
- Automated tests prove that, through every screen and API, a page or request for
  unit A cannot read, change or delete any row of unit B, including when the user is
  also a leader of B, and that a user cannot open a unit they are not active in. These tests are required for every feature
  that touches unit data.
- No screen shows data from more than one unit. The one exception is the user's own
  list of their units and pending requests (names only).
- Any Huynh trưởng of a unit, with or without a position, can create the unit
  (PO, 2026-12-06); the operator does not have to. Whoever creates the unit gets its
  first account and manages it (spec 002). A new unit needs no check
  before it holds data for now (PO, 2026-12-06; anyone could claim to be a real unit);
  the operator only steps in for support or abuse, never as a cross-unit user.

## Consequences
- One deployment to run, upgrade and back up; units need no technical skills.
- The community project becomes the custodian of many units' personal data,
  including children's (ngành Oanh Vũ, 6–12 tuổi). That brings legal duties under
  Vietnam's personal data rules (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 and Nghị
  định 356/2025/NĐ-CP, in force since 2026-01-01, replacing Nghị định 13/2023/NĐ-CP):
  consent, security, breach notification. Who is responsible, and on what terms units hand over data,
  must be decided before real data goes in. PO (2026-12-06): each unit is the data
  controller for its own data and the project is the processor; whoever creates a unit
  accepts terms saying so (spec 002). Legal review is still advised before real use.
- One bug or breach can expose every unit at once; the isolation tests and access to
  the production database matter more than in option 1.
- A new actor exists: the project operator, who runs the deployment but does not
  normally create units or read their data.
- Data leaves a unit only by an explicit export (a file or printout), never by a
  shared view. Under the Nội quy this is routine, not an edge case, and it carries
  member data (constitution VI):
  - reports to the district and province boards (`NQ III.16.4.b`);
  - lists of Huynh trưởng and Đoàn sinh kept by the district (`NQ III.16.3`);
  - Đoàn sinh sent to district exams and camps, certificates coming back
    (`NQ V.24.6–7`, `NQ V.25.6–7`);
  - rank reviews: proposal, sách tịch and minutes to the province (`NQ VI.32.1.b`,
    `NQ VI.34.1`);
  - discipline cases referred to the province (`NQ VIII.43.2.c`);
  - transfer of a Huynh trưởng (with sách tịch) or Đoàn sinh to another unit
    (`NQ IV.20.4`). Even with a shared database, a transfer copies data on purpose; it
    never makes one unit's rows visible to another.
- Whether the boards themselves use the app is not decided.
