# Tasks 018: Email-password accounts and 2026 administrative units

Plan: `./plan.md`. Tick a task in the PR that completes it.

- [x] T1 Add migration `0040_admin_units_update.sql` updating Vietnamese administrative units — covers AC 5
- [x] T2 Add `user_credential` table (`0041_user_credential.sql`) and PBKDF2-SHA256 helper (`src/password.ts`) — covers AC 1, 3
- [x] T3 Implement `/dang-ky` and `/dang-nhap` email/password routes in `src/auth.tsx` and header links in `src/layout.tsx` — covers AC 1–4
- [x] T4 Add integration tests in `test/auth.test.ts` — covers AC 1–4
- [ ] T5 PO review of ADR 0008 update & production rate-limiting / password-reset policy before merge
