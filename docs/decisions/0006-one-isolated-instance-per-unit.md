# 0006. One isolated instance per GĐPT unit

- Status: Proposed
- Date: 2026-12-06
- Decider: product owner

## Context
The app serves the Gia Đình Phật Tử (GĐPT) organization. GĐPT has four levels:
central, province, district and the local unit, "đơn vị cơ sở" (`NQ III.15`, see
`docs/domain/noi-quy-gdpt.md`). The app runs the operations of one local unit.

The PO decided: each unit gets its own instance, like a GCP project or an AWS
account. Instances share no data and cannot see each other. The app is for any GĐPT
unit, not one specific unit, and only the unit's Ban Huynh trưởng log in.

## Options
1. **Separate deployment per unit** (own app + own database). Strongest isolation, no
   cross-unit leak possible by a code bug. Cost and upkeep grow with each unit.
2. **One deployment, one database per unit.** Isolation at the data layer; one app to
   upgrade. The app must resolve the unit on every request and route to its database:
   security-critical code, and the app is no longer single-unit.
3. **One deployment, shared database with a unit id on every row** (multi-tenant).
   Cheapest; a missed filter leaks one unit's data to another. Contradicts "không
   chia sẻ, không thấy nhau".

## Decision
Hard isolation: one unit = one instance, no shared data, no cross-unit view (PO).
Option 3 is ruled out.

Proposed: option 1. The code then models **exactly one unit**: no unit id on data, no
unit switcher, no cross-unit queries; the unit's name and temple are instance settings.
If the hosting ADR shows option 1 is too costly for volunteers, revisit with option 2.

## Consequences
- Simpler code and access control: everything in an instance belongs to its one unit.
- Data leaves a unit only by an explicit export (a file or printout), never by shared
  storage. Under the Nội quy this is routine, not an edge case, and it carries member
  data (constitution VI):
  - reports to the district and province boards (`NQ III.16.4.b`);
  - lists of Huynh trưởng and Đoàn sinh kept by the district (`NQ III.16.3`);
  - Đoàn sinh sent to district exams and camps, certificates coming back
    (`NQ V.24.6–7`, `NQ V.25.6–7`);
  - rank reviews: proposal, sách tịch and minutes to the province (`NQ VI.32.1.b`,
    `NQ VI.34.1`);
  - discipline cases referred to the province (`NQ VIII.43.2.c`);
  - transfer of a Huynh trưởng (with sách tịch) or Đoàn sinh to another unit
    (`NQ IV.20.4`).
- Whether the boards themselves use the app is not decided.
- Each unit needs someone to set up and run its instance. Setup must be simple
  enough for a volunteer (constitution VIII).
- Upgrades must reach every instance; the release process must allow that.
