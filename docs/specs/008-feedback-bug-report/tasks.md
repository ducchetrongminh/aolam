# Tasks 008: Feedback and bug report

Plan: `./plan.md`. Tick a task in the PR that completes it. ADR 0018 must be accepted by the PO
before T1.

- [x] T1 Data: Drizzle schema, migration `0028_feedback.sql` (`feedback`, `feedback_image`,
  `feedback_submit()`, `purge_expired()` with 6 months); tests: function inserts, app role cannot
  read, purge by age, unit delete cascades — covers retention, no-read ACs
- [x] T2 Form and save (mock first): `src/feedback.tsx`, `GET|POST /gop-y`, server validation of
  kind, body, images (count, type, size), debug whitelist; text only without script; banner after
  send; header link in `Layout`; terms sentence — covers button, Góp ý, refusals, empty, not
  logged in, no sensitive debug
- [x] T3 Script: `public/feedback.js` image compression and preview, 10 MB refusal; collector in
  `Layout`; "Thông tin kèm theo" details; runbook paragraph; e2e `feedback.spec.ts` and layout
  360/1280 — covers compression, Báo lỗi data, layout, camera
