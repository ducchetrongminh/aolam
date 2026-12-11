# 0018. Feedback images: stored in Postgres, compressed on the phone

- Status: Proposed
- Date: 2026-12-11
- Decider: product owner

## Context
Spec 008 lets a Huynh trưởng attach up to 3 images to a góp ý or báo lỗi. The PO wants a size
limit and compression to save storage (PO, 11/12/2026). Submissions are kept 6 months and go
with the unit when it is deleted. The app runs on Cloudflare Workers and Neon free tier (ADR 0009,
0010). Workers have no image library (no `sharp`); the CPU time per request is short.

## Options
1. **Compress on the phone (canvas), store as `bytea` in Postgres.** Pros: no new service or
   dependency; deletes by unit and by age are plain SQL and cascade; one backup; the upload is
   already small (about 300 KB), good on slow phones. Cons: needs script (text-only without
   it); the server can only check size and type, not re-encode; Neon free storage is limited.
2. **Compress on the Worker, store in Postgres.** Pros: works without script. Cons: needs a WASM
   image library or Cloudflare Images (paid), CPU limits, a new dependency (constitution VIII).
3. **Store in Cloudflare R2.** Pros: cheap storage, no database growth. Cons: a new service,
   binding and credentials; deleting with the unit and the 6-month purge need extra code and can
   leave orphans; new place holding children's photos to document in the data terms.

## Decision
Option 1 (proposal). Limits: choose ≤ 10 MB, stored JPEG longest side 1280 px, ≤ 300 KB each (hard
cap 400 KB), 3 images, ≤ 1.2 MB per submission. If storage grows, supersede with option 3.

## Consequences
Easier: one data store, cascade deletes, no new moving parts. Harder: no images without script;
database size must be watched (runbook); a later move to R2 needs a copy step.
