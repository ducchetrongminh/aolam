# 0009. Hosting and where the data is stored

- Status: Proposed
- Date: 2026-12-06
- Decider: product owner

## Context
- ADR 0006: the community project runs one deployment for all units; units do nothing
  technical. The data includes children's personal data (ngành Oanh Vũ, 6–12).
- Each unit is the data controller and the project is the processor (PO, spec 002).
  Vietnam's personal data law (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định
  356/2025/NĐ-CP) places extra duties on transferring personal data abroad (an impact
  assessment for cross-border transfer, kept and filed with the authority). Hosting the
  database outside Vietnam would most likely count as such a transfer. This is our reading,
  not legal advice; the PO has already been advised to get a legal review before real use.
- Load is tiny: about 50 people per unit, a few leaders active at once, forms and lists.
- Constitution VIII (proposed): it must stay simple to run; the PO expects whoever runs it
  to work with AI agents (ADR 0007). A lost database means lost records for every unit,
  so backups are not optional.
- ADR 0007 (Proposed) makes the app one Next.js container plus PostgreSQL, so
  any host that runs a container works and moving later is cheap.

## Options
1. **One virtual server in a Vietnamese data center** (e.g. Viettel IDC, VNG Cloud, FPT
   Cloud, BizFly), running the app, PostgreSQL and a web server with automatic HTTPS (Caddy)
   in Docker Compose. Nightly encrypted database dump copied to object storage in Vietnam,
   with a restore tested before launch.
   Pros: data stays in Vietnam; cheapest (roughly 150,000–400,000 VND a month); one
   file describes the whole setup.
   Cons: we patch the server, watch the disk and run backups ourselves; no automatic
   failover (a few hours of downtime is tolerable for this app).
2. **Managed services in Singapore** (e.g. Google Cloud Run + Cloud SQL, or a platform
   such as Vercel, Render or Fly with managed PostgreSQL).
   Pros: the provider patches, backs up and restores the database (point-in-time
   recovery); least operations work.
   Cons: data leaves Vietnam, with the cross-border duties above; higher cost (roughly
   US$15–40 a month); billing in USD with a card.
3. **Managed PostgreSQL and app hosting from a Vietnamese cloud** (e.g. VNG Cloud or Viettel
   Cloud managed database).
   Pros: data stays in Vietnam and backups are managed.
   Cons: fewer people know these services, documentation is thinner, cost is closer to
   option 2; we would rely on one local vendor's tooling.

## Decision
Option 1 (proposed): it keeps children's data in Vietnam at the lowest cost, and the
setup carries over unchanged to option 2 or 3 if running a server becomes a burden. The
provider is the PO's choice (account and billing are the project's); Claude writes the
setup, the backup and restore runbook, and the monitoring.

This ADR only blocks the deployment task. Building and testing need only ADR 0007 and
ADR 0008.

## Consequences
- Easier: no cross-border transfer of personal data from the database; low fixed cost.
- Harder: the project owns server upkeep: security updates (automatic), disk and uptime
  alerts, backups and a restore drill. Someone besides Claude must hold the server and
  backup credentials.
- Logins still go through Google (the user's own account) and email addresses pass through
  Google during login; the legal review should confirm this is acceptable.
- Real unit data must not go in before: the legal review, the terms (spec 002
  dependency), and a tested restore.
