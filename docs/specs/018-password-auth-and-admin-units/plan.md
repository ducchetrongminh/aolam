# Plan 018: Email-password accounts and 2026 administrative units

Spec: `./spec.md`

## Approach
Add optional email + password authentication alongside the existing Google OAuth flow while keeping the existing session table, cookie attributes, and `unitGuard` isolation unchanged (ADR 0006, ADR 0008). Also update reference administrative unit tables via a Drizzle SQL migration.

- **`src/password.ts`** (Web Crypto API, compatible with Cloudflare Workers and Node):
  - `hashPassword(password)` generates a 16-byte random salt and derives a 32-byte key using PBKDF2-SHA256 (`100,000` iterations), stored as `pbkdf2_sha256$<iterations>$<saltHex>$<hashHex>`.
  - `verifyPassword(password, stored)` performs constant-time comparison.
- **`src/auth.tsx`**:
  - Adds `GET/POST /dang-ky` (validates email format, min password length 8, confirm match, unique lowercase email in `user_credential`, creates session cookie and redirects to `/don-vi-cua-toi`).
  - Extends `GET/POST /dang-nhap` with an email + password form while keeping the Google OAuth button intact.
- **`src/layout.tsx`**:
  - Shows both `Đăng nhập` and `Đăng ký` links in the header when logged out.
- **`drizzle/0040_admin_units_update.sql`**:
  - Updates administrative unit reference rows to the latest Vietnamese administrative structure.

## Data
- New table `user_credential` (`drizzle/0041_user_credential.sql`, `src/db/schema.ts`):
  - `email text primary key` (lowercase normalized — **personal data**, constitution VI)
  - `password_hash text not null` (salted PBKDF2-SHA256 hash — secret credential, never rendered or exported)
  - `display_name text` (optional display name — **personal data**)
  - `created_at timestamptz not null default now()`
  - Grants `SELECT, INSERT, UPDATE` to `aolam_app`.
- Reference table updates in `drizzle/0040_admin_units_update.sql` (non-personal reference data).

## Screens / routes
- `GET /dang-ky` — registration form.
- `POST /dang-ky` — creates `user_credential`, starts session, redirects to `/don-vi-cua-toi`.
- `GET /dang-nhap` — login screen (email/password + Google OAuth).
- `POST /dang-nhap` — verifies PBKDF2 hash, starts session, redirects to `next` (same-origin checked) or `/don-vi-cua-toi`.

## Testing
- Integration tests in `test/auth.test.ts` covering: registration validation, duplicate email rejection, PBKDF2 hash verification, login success/failure, session creation, and open-redirect protection on logout/login.
- Migration tests via `npm run db:migrate` against isolated `aolam_test` database.

## Decisions
- Uses Web Crypto `crypto.subtle` PBKDF2-SHA256 so hashing runs identically on Cloudflare Workers (`nodejs_compat`) and local Node without native bcrypt/argon2 dependencies.
- If approved for production, a follow-up ADR updating ADR 0008 should document password auth and password-reset policy.

## Risks
- Without email-based password reset yet, users who forget their password on production would need manual recovery or Google login on the same email; clarify with PO before enabling on production.
- No rate-limiting middleware on `POST /dang-nhap` yet; add Cloudflare WAF rate-limit rule or Worker throttling before production exposure.
