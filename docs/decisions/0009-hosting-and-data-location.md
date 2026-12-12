# 0009. Hosting: free tiers first, data location decided before real data

- Status: Accepted; data-location rule superseded by ADR 0010
- Date: 2026-12-07
- Decider: product owner (accepted 2026-12-07, PR #9)

## Context
- ADR 0006: the community project runs one deployment for all units; units do nothing
  technical. The data includes children's personal data (ngành Oanh Vũ, 6–12).
- **No budget** (PO, 2026-12-07): start on free plans.
- Each unit is the data controller and the project is the processor (PO, spec 002).
  Vietnam's personal data law (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định
  356/2025/NĐ-CP) places extra duties on transferring personal data abroad (an impact
  assessment for cross-border transfer, kept and filed with the authority). A database
  outside Vietnam would most likely count as such a transfer. This is our reading, not
  legal advice; a legal review is already required before real use.
- No free hosting we found is in Vietnam.
- Load is tiny: about 50 people per unit, a few leaders active at once, forms and lists.
- Constitution VIII: a volunteer working with an AI agent must be able to run it. A lost
  database means lost records for every unit, so backups are not optional.
- ADR 0007: the app is TypeScript on Hono, runs on Cloudflare Workers or Node, with
  PostgreSQL.

## Options
1. **Free tiers abroad now; decide the data location before real data.** App on
   Cloudflare Workers (free: 100,000 requests a day, 10 ms CPU per request, cron
   triggers, static files); PostgreSQL on Neon's free plan in Singapore (1 GB, 100
   compute-hours a month, sleeps after 5 minutes idle, no card); Hyperdrive between them
   (free: about 100,000 database queries a day).
   Pros: costs nothing; managed, so nothing to patch; fast enough (a sleeping database
   wakes in about a second). Cons: data is in Singapore; free plans change without
   notice. Hyperdrive's query cap is the real ceiling: a unit page runs about 6–8
   queries, so roughly 12,000–15,000 page loads a day; beyond that, the US$5/month
   Workers plan.
2. **One virtual server in a Vietnamese data center** (Docker Compose: app on Node,
   PostgreSQL, Caddy for HTTPS). Pros: data stays in Vietnam. Cons: about
   150,000–400,000 VND a month; we patch the server and run backups ourselves.
3. **Vercel Hobby or Supabase Free.** Vercel's Hobby plan is for personal,
   non-commercial use only, which a community organization's app does not clearly meet.
   Supabase's free plan pauses after a week of low activity and has no backups.
4. **Oracle Cloud Always Free virtual server (Singapore).** Free and roomy, but Oracle
   reportedly cut the free allowance in 2026 and reclaims idle servers; needs a card;
   we run the server ourselves.

## Decision
Option 1 (PO, 2026-12-07).
- Cloudflare Workers for the app, its static files and the daily `purge_expired()` cron
  trigger. Neon Free in Singapore (`aws-ap-southeast-1`) for PostgreSQL, reached through
  Hyperdrive with caching off (ADR 0007).
- Backups: while there is only test data, Neon's own restore window is enough. Before
  real data: a nightly encrypted dump stored off Neon (for example Cloudflare R2, free
  but needs a payment card on the account), an alert when a backup fails or is stale
  (GitHub pauses scheduled workflows in quiet repositories), and a tested restore.
- **Login is limited to listed test accounts:** the Google OAuth consent screen stays in
  "Testing" status, which lets only the Google accounts the project lists (at most 100)
  log in. Anyone else cannot create a unit, so no real data can arrive by accident.
- Deploys: GitHub Actions runs migrations as the owner role, then deploys the Worker, on
  merge to `main`. Secrets live in GitHub and Cloudflare, never in the repo.
- **Only test units and fake data until the PO decides where real data lives.** Before
  real data: the legal review, then either the cross-border duties are met, or the app
  moves to option 2 (dump, restore, deploy on Node with a small Node entry point for
  the server, static files and cron; no change to the app's logic).

## Consequences
- Easier: no cost and no server to maintain while the app is built and piloted.
- Harder: free-plan limits and terms can change; the setup must stay portable (ADR 0007),
  and the runbook says how to move.
- Harder: Google login may require the project's own domain (about 250,000 VND a year)
  once the OAuth consent screen is published; the free `workers.dev` address is enough
  for testing.
- Logins go through Google (the user's own account); the legal review should cover that
  too.
- Someone besides Claude must hold the Cloudflare, Neon, GitHub and backup-key
  credentials.

## Note, 12/12/2026 (spec 013)
Files (photos, papers, backups) are not stored on this stack: they live in each unit's own Google
Drive (`drive.file` scope; the browser uploads straight to Google). Google therefore also holds
unit data, with the unit's own account. See ADR 0024 and 0029, and the data terms (Điều 5, 7, 8).
