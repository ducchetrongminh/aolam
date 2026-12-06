# 0006. One isolated instance per GĐPT unit

- Status: Proposed
- Date: 2026-12-06
- Decider: product owner

## Context
The app serves the Gia Đình Phật Tử (GĐPT) organization. GĐPT has four levels:
central, province, district and the local unit, "đơn vị cơ sở" (`NQ III.15`, see
`docs/domain/noi-quy-gdpt.md`). The app runs the operations of one local unit.

The PO decided: each unit gets its own instance, like a GCP project or an AWS
account. Instances share no data and cannot see each other.

## Options
1. **Separate deployment per unit** (own app + own database). Strongest isolation, no
   cross-unit leak possible by a code bug. Cost and upkeep grow with each unit.
2. **One deployment, one database per unit.** Isolation at the data layer; one app to
   upgrade. Routing to the right database is security-critical code.
3. **One deployment, shared database with a unit id on every row** (multi-tenant).
   Cheapest; a missed filter leaks one unit's data to another. Contradicts "không
   chia sẻ, không thấy nhau".

## Decision
Hard isolation: one unit = one instance, no shared data, no cross-unit view. Option 3
is ruled out. The choice between 1 and 2 is made with the tech stack / hosting ADR.

The code models **exactly one unit** per instance: no unit id on data, no unit
switcher, no cross-unit queries. The unit's name and temple are instance settings.

## Consequences
- Simpler code and access control: everything in an instance belongs to its one unit.
- A member's data never leaves its unit except by an explicit export.
- Things that cross units need an export/import, not shared data:
  - transfer of a Huynh trưởng or Đoàn sinh to another unit, with their sách tịch
    (`NQ IV.20.4`);
  - reports to the district and province boards (`NQ III.16.4.b`).
- Each unit needs someone to set up and run its instance. Setup must be simple
  enough for a volunteer (constitution VIII).
- Upgrades must reach every instance; the release process must allow that.
