# Tasks 018: Donate by QR code

Plan: `./plan.md`. Tick a task in the PR that completes it. T1 and T2 ship together in one PR;
T3 can be the same PR. Each task runs `/uiux` for screens and `/security-review` before the PR.

- [ ] T1 `src/donate.tsx` (`DonateCard`, `GET /ung-ho`), mount in `app.tsx`, block on the home page,
  tests — covers `/`, public page, first-party image, wording
- [ ] T2 Links: "Ủng hộ" in the "Khác ▾" menu, `Layout` footer and home footer; update
  `docs/domain/glossary.md` if names are added; tests — covers header, footer, no nag
- [ ] T3 e2e at 360 and 1280 px, QR scan check, screenshot review (shown in the session, never
  committed) — covers layout criterion
